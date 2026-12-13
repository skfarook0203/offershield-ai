/**
 * Server-side secret redaction.
 *
 * Every server log line goes through here first, so an upstream error that
 * echoes an API key, or an exception message that embeds one, can never end up
 * in a log sink, a crash reporter, or a terminal scrollback.
 */

/** Env var names whose values must never be printed. */
const SECRET_ENV_NAMES = [
  "ADAPTION_API_KEY",
  "OPENAI_API_KEY",
  "ANTHROPIC_API_KEY",
  "API_KEY",
  "SECRET",
  "TOKEN",
];

/** Any env var whose *name* looks secret is redacted too. */
const SECRET_NAME_PATTERN = /(api[_-]?key|secret|token|password|passwd|credential)/i;

/** Credential-shaped literals, regardless of where they came from. */
const SECRET_VALUE_PATTERNS: RegExp[] = [
  /\b(sk-(?:proj-|live-|test-)?[A-Za-z0-9_-]{8,})/g,
  /\b(sk_live_[A-Za-z0-9]{8,})/g,
  /\b(AKIA[0-9A-Z]{12,})/g,
  /\b(ghp_[A-Za-z0-9]{10,})/g,
  /\b(Bearer)\s+([A-Za-z0-9._~+/=-]{8,})/g,
  /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g,
  /\b((?:api[_-]?key|access[_-]?token|secret|password)\s*[=:]\s*)([^\s,;"']{8,})/gi,
];

const REDACTED = "[redacted]";

function secretValues(): string[] {
  const values: string[] = [];
  for (const [name, value] of Object.entries(process.env)) {
    if (!value || value.length < 8) continue;
    const isListed = SECRET_ENV_NAMES.some(
      (n) => name === n || name.endsWith(`_${n}`)
    );
    if (isListed || SECRET_NAME_PATTERN.test(name)) values.push(value);
  }
  // Longest first so a key that contains another secret is fully replaced.
  return values.sort((a, b) => b.length - a.length);
}

/**
 * Replace every known secret and credential-shaped literal in `input`.
 * Safe on non-strings (returns a best-effort string) and never throws.
 */
export function redactSecrets(input: unknown): string {
  let text: string;
  try {
    text = typeof input === "string" ? input : JSON.stringify(input) ?? String(input);
  } catch {
    text = String(input);
  }

  for (const value of secretValues()) {
    text = text.split(value).join(REDACTED);
  }

  for (const pattern of SECRET_VALUE_PATTERNS) {
    text = text.replace(pattern, (match, ...groups) => {
      // "Bearer <token>" and "api_key=<value>" keep their label, lose the value.
      const label = typeof groups[0] === "string" && /^(?:Bearer|api|access|secret|password)/i.test(groups[0])
        ? `${groups[0]} `
        : "";
      if (label) return `${label}${REDACTED}`;
      return `${REDACTED}${match.slice(0, 0)}`;
    });
  }

  return text;
}

/** Redact an Error (message + stack) into a single safe line. */
export function redactError(error: unknown): string {
  if (error instanceof Error) {
    return redactSecrets(`${error.name}: ${error.message}`);
  }
  return redactSecrets(error);
}
