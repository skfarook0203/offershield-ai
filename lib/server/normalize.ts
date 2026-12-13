/**
 * Normalization of untrusted model output.
 *
 * The model returns free-form JSON. Nothing from it is trusted directly: every
 * field is type-checked, length-clamped, and given a safe fallback before it
 * reaches the browser. This keeps a malformed or manipulated response from
 * crashing the UI, bloating the payload, or injecting markup.
 */

export interface RedFlag {
  title: string;
  severity: "high" | "medium";
  detail: string;
}

export interface AnalysisResult {
  riskScore: number;
  verdict: string;
  summary: string;
  redFlags: RedFlag[];
  greenFlags: string[];
  nextSteps: string[];
  verificationEmail: string;
}

const MAX_VERDICT_CHARS = 120;
const MAX_SUMMARY_CHARS = 600;
const MAX_FLAG_TITLE_CHARS = 120;
const MAX_FLAG_DETAIL_CHARS = 400;
const MAX_LIST_ITEMS = 8;
const MAX_LIST_ITEM_CHARS = 240;
const MAX_EMAIL_CHARS = 2_000;

export const FALLBACK_VERIFICATION_EMAIL =
  "Subject: Verification of Job/Internship Offer\n\nDear HR Team,\n\nI received an offer/outreach message claiming to be from your organization. Before proceeding, could you please confirm via your official domain whether this opportunity and sender are legitimate?\n\nThank you,\n[Your Name]";

/** Strip control characters, trim, and clamp to `maxLength` characters. */
function cleanText(value: unknown, maxLength: number): string {
  if (typeof value !== "string") return "";
  const stripped = value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .trim();
  if (stripped.length <= maxLength) return stripped;
  return `${stripped.slice(0, maxLength).trimEnd()}…`;
}

function cleanList(value: unknown, maxItems = MAX_LIST_ITEMS): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of value) {
    const text = cleanText(item, MAX_LIST_ITEM_CHARS);
    if (!text || seen.has(text)) continue;
    seen.add(text);
    out.push(text);
    if (out.length >= maxItems) break;
  }
  return out;
}

function cleanScore(value: unknown): number {
  const numeric =
    typeof value === "number"
      ? value
      : typeof value === "string" && value.trim() !== ""
        ? Number(value)
        : Number.NaN;
  if (!Number.isFinite(numeric)) return 0;
  return Math.max(0, Math.min(100, Math.round(numeric)));
}

function cleanSeverity(value: unknown): "high" | "medium" {
  return typeof value === "string" && value.trim().toLowerCase() === "high"
    ? "high"
    : "medium";
}

function cleanRedFlags(value: unknown): RedFlag[] {
  if (!Array.isArray(value)) return [];
  const out: RedFlag[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const flag = item as Record<string, unknown>;
    const title = cleanText(flag.title, MAX_FLAG_TITLE_CHARS);
    if (!title) continue;
    out.push({
      title,
      severity: cleanSeverity(flag.severity),
      detail: cleanText(flag.detail, MAX_FLAG_DETAIL_CHARS),
    });
    if (out.length >= MAX_LIST_ITEMS) break;
  }
  return out;
}

function defaultVerdict(score: number): string {
  if (score >= 70) return "High Risk Offer";
  if (score >= 35) return "Proceed With Caution";
  return "Low Risk Offer";
}

/**
 * Turn arbitrary model output into the exact shape the UI renders.
 * Always returns a complete, valid result.
 */
export function normalizeAnalysisResult(raw: unknown): AnalysisResult {
  const source =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};

  const riskScore = cleanScore(source.riskScore);
  const verdict = cleanText(source.verdict, MAX_VERDICT_CHARS);
  const summary = cleanText(source.summary, MAX_SUMMARY_CHARS);
  const verificationEmail = cleanText(source.verificationEmail, MAX_EMAIL_CHARS);

  return {
    riskScore,
    verdict: verdict || defaultVerdict(riskScore),
    summary: summary || "No summary was returned. Review the flags and next steps below.",
    redFlags: cleanRedFlags(source.redFlags),
    greenFlags: cleanList(source.greenFlags),
    nextSteps: cleanList(source.nextSteps),
    verificationEmail: verificationEmail || FALLBACK_VERIFICATION_EMAIL,
  };
}
