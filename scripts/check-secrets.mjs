#!/usr/bin/env node
/**
 * OfferShield AI - secret exposure guard.
 *
 * Scans the working tree (and the git index) for credentials that must never
 * reach source, logs, or client bundles. Findings are always MASKED: this
 * script never prints a full secret, so its own output is safe to paste into a
 * CI log.
 *
 * Usage:
 *   node scripts/check-secrets.mjs          # scan, exit 1 on findings
 *   node scripts/check-secrets.mjs --list   # also list scanned file count
 */
import { readdirSync, readFileSync, statSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { extname, join, relative, resolve, sep } from "node:path";

const ROOT = resolve(process.cwd());
const SKIP_DIRS = new Set([
  "node_modules",
  ".git",
  ".next",
  "out",
  "build",
  "coverage",
  ".vercel",
  ".turbo",
  ".oxcode-memory",
]);
const SCAN_EXTS = new Set([
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
  ".json",
  ".md",
  ".mdx",
  ".css",
  ".yml",
  ".yaml",
  ".env",
  ".local",
  ".txt",
  ".html",
  ".sh",
  ".ps1",
]);
const MAX_BYTES = 2 * 1024 * 1024;

/** Mask a matched secret so the report itself never leaks it. */
function mask(value) {
  const v = value.trim();
  if (v.length <= 8) return "*".repeat(v.length);
  return `${v.slice(0, 3)}${"*".repeat(Math.min(12, v.length - 6))}${v.slice(-3)} (len=${v.length})`;
}

// ---------------------------------------------------------------------------
// Rules. Each returns the offending literal (masked before printing).
// ---------------------------------------------------------------------------
const RULES = [
  {
    id: "provider-key-prefix",
    why: "Looks like a live provider credential.",
    re: /\b(sk-(?:proj-|live-|test-)?[A-Za-z0-9_-]{16,}|sk_live_[A-Za-z0-9]{10,}|rk_live_[A-Za-z0-9]{10,}|AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|xox[baprs]-[A-Za-z0-9-]{10,}|AIza[0-9A-Za-z_-]{30,}|glpat-[A-Za-z0-9_-]{16,}|npm_[A-Za-z0-9]{30,})\b/g,
  },
  {
    id: "jwt",
    why: "Hardcoded JWT.",
    re: /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g,
  },
  {
    id: "bearer-literal",
    why: "Bearer token inlined instead of read from the environment.",
    re: /Bearer\s+(?!\$\{|\$)[A-Za-z0-9._~+/=-]{20,}/g,
  },
  {
    id: "hardcoded-assignment",
    why: "Secret-named variable assigned a literal string.",
    // process.env.X, "your-key-here", "", ${...} and placeholders are allowed.
    re: /\b(?:api[_-]?key|apikey|secret|client[_-]?secret|access[_-]?token|auth[_-]?token|refresh[_-]?token|password|passwd|private[_-]?key|service[_-]?role[_-]?key)\b\s*[:=]\s*(["'`])([^"'`\n]{12,})\1/gi,
    extract: (m) => m[2],
    allow: (value) =>
      /^(?:<.*>|\[.*\]|\$\{.*\}|your[_-]|my[_-]|xxx+|placeholder|changeme|example|dummy|redacted|todo)/i.test(
        value
      ) || /^[A-Z0-9_]+$/.test(value),
  },
  {
    id: "env-literal-in-dotenv",
    why: "A real-looking value in a .env file is fine locally, but must never be committed.",
    re: /^[A-Z0-9_]*(?:KEY|SECRET|TOKEN|PASSWORD)[A-Z0-9_]*\s*=\s*(\S{16,})\s*$/gm,
    extract: (m) => m[1],
    allow: (value) =>
      /^(?:<.*>|\$\{.*\}|your[_-]|xxx+|placeholder|changeme|example|dummy|redacted)/i.test(
        value
      ),
    envFileOnly: true,
  },
  {
    id: "client-exposed-secret",
    why: "NEXT_PUBLIC_* is inlined into the browser bundle - a secret here is public.",
    re: /\bNEXT_PUBLIC_[A-Z0-9_]*(?:KEY|SECRET|TOKEN|PASSWORD|PRIVATE)[A-Z0-9_]*\b/g,
  },
];

function walk(dir, out) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isSymbolicLink()) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      walk(full, out);
      continue;
    }
    const ext = extname(entry.name).toLowerCase();
    const isEnv = entry.name.startsWith(".env");
    if (!SCAN_EXTS.has(ext) && !isEnv) continue;
    try {
      if (statSync(full).size > MAX_BYTES) continue;
    } catch {
      continue;
    }
    out.push(full);
  }
  return out;
}

function lineOf(text, index) {
  let line = 1;
  for (let i = 0; i < index && i < text.length; i += 1) {
    if (text[i] === "\n") line += 1;
  }
  return line;
}

function lineTextAt(text, index) {
  const start = text.lastIndexOf("\n", index) + 1;
  const end = text.indexOf("\n", index);
  return text.slice(start, end === -1 ? text.length : end);
}

/**
 * A finding may be suppressed only by an explicit, visible annotation on the
 * same line. Used for deliberately fake credentials in tests.
 */
const IGNORE_MARKER = "check-secrets-ignore";

// Git index first: an ignored .env that was force-added still ships in a commit.
let tracked = [];
try {
  tracked = execFileSync("git", ["ls-files"], { cwd: ROOT, encoding: "utf8" })
    .split("\n")
    .filter(Boolean);
} catch {
  tracked = [];
}
const trackedSet = new Set(tracked.map((p) => p.split("\\").join("/")));

const files = walk(ROOT, []);
const findings = [];

for (const file of files) {
  const rel = relative(ROOT, file).split(sep).join("/");
  const isEnvFile = /(^|\/)\.env/.test(rel);
  // A local, untracked .env file is the correct place for a key: not a finding.
  if (isEnvFile && !trackedSet.has(rel)) continue;
  let text;
  try {
    text = readFileSync(file, "utf8");
  } catch {
    continue;
  }
  // This scanner's own rule table contains example patterns; skip it.
  if (rel === "scripts/check-secrets.mjs") continue;

  for (const rule of RULES) {
    if (rule.envFileOnly && !isEnvFile) continue;
    rule.re.lastIndex = 0;
    let match;
    while ((match = rule.re.exec(text)) !== null) {
      if (lineTextAt(text, match.index).includes(IGNORE_MARKER)) continue;
      const literal = rule.extract ? rule.extract(match) : match[0];
      if (rule.allow && rule.allow(literal)) continue;
      findings.push({
        rule: rule.id,
        why: rule.why,
        file: rel,
        line: lineOf(text, match.index),
        masked: mask(literal),
        envFile: isEnvFile,
      });
    }
  }
}

/**
 * Template env files (.env.example, .env.sample, ...) are meant to be tracked
 * and must only hold placeholders. They are still scanned for literal secrets,
 * they just are not reported as a tracked environment file.
 */
const TEMPLATE_ENV_RE = /(^|\/)\.env\.(?:example|sample|template|dist|defaults?)$/i;

const trackedSecrets = tracked.filter(
  (p) => /(^|\/)\.env/.test(p) && !TEMPLATE_ENV_RE.test(p)
);
for (const p of trackedSecrets) {
  findings.push({
    rule: "env-file-tracked",
    why: "An environment file is tracked by git. Untrack it and rotate the key.",
    file: p,
    line: 0,
    masked: "(file)",
    envFile: true,
  });
}

const inGitignore = existsSync(join(ROOT, ".gitignore"))
  ? readFileSync(join(ROOT, ".gitignore"), "utf8")
  : "";
if (!/^\.env\*?\s*$/m.test(inGitignore)) {
  findings.push({
    rule: "env-not-ignored",
    why: ".gitignore does not ignore .env files.",
    file: ".gitignore",
    line: 0,
    masked: "(file)",
    envFile: true,
  });
}

// ---------------------------------------------------------------------------
// Report (masked only).
// ---------------------------------------------------------------------------
if (process.argv.includes("--list")) {
  console.log(`Scanned ${files.length} files, ${tracked.length} git-tracked paths.`);
}

if (findings.length === 0) {
  console.log("No secret exposure found. Scan is clean.");
  process.exit(0);
}

console.error(`Secret exposure check FAILED: ${findings.length} finding(s).`);
for (const f of findings) {
  const where = f.line > 0 ? `${f.file}:${f.line}` : f.file;
  console.error(`  [${f.rule}] ${where}`);
  console.error(`      value: ${f.masked}`);
  console.error(`      why:   ${f.why}`);
}
process.exit(1);
