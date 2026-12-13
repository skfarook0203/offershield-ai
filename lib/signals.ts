export interface ExtractedSignals {
  upiIds: string[];
  emails: string[];
  telegramHandles: string[];
  urls: string[];
  feeMentions: string[];
}

const KNOWN_UPI_HANDLES = new Set([
  "ybl",
  "okicici",
  "okhdfcbank",
  "okaxis",
  "oksbi",
  "paytm",
  "upi",
  "ibl",
  "axl",
  "apl",
  "fbl",
  "sbi",
  "icici",
  "hdfcbank",
  "axisbank",
  "kotak",
  "indus",
  "barodampay",
  "pingpay",
  "airtel",
  "jio",
]);

function uniqueMatches(input: string, regex: RegExp, maxItems = 8): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const match of input.matchAll(regex)) {
    const value = (match[1] ?? match[0]).trim();
    if (!value) continue;
    const key = value.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(value);
    if (out.length >= maxItems) break;
  }
  return out;
}

/**
 * Deterministically extract observable identifiers and payment cues from
 * pasted offer text without calling any external service.
 */
export function extractSignals(text: string): ExtractedSignals {
  const upiIds: string[] = [];
  const emails: string[] = [];
  const seenAddresses = new Set<string>();

  for (const match of text.matchAll(
    /\b([a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+)\b/g
  )) {
    const raw = match[1].trim();
    const lower = raw.toLowerCase();
    if (seenAddresses.has(lower)) continue;
    seenAddresses.add(lower);

    const domainPart = lower.split("@")[1] ?? "";
    if (!domainPart.includes(".") && KNOWN_UPI_HANDLES.has(domainPart)) {
      if (upiIds.length < 8) upiIds.push(raw);
    } else if (domainPart.includes(".")) {
      if (emails.length < 8) emails.push(raw);
    }
  }

  const telegramHandles = uniqueMatches(
    text,
    /(?:^|[\s(\["'])(@[a-zA-Z][a-zA-Z0-9_]{3,}|(?:https?:\/\/)?t\.me\/[a-zA-Z0-9_+/]+)/g
  );

  const urls = uniqueMatches(
    text,
    /\b(https?:\/\/[^\s<>()"']+)/gi
  ).map((u) => u.replace(/[.,;!?]+$/, ""));

  const feeMentions = uniqueMatches(
    text,
    /((?:₹|Rs\.?|INR)\s?\d[\d,]*(?:\.\d{1,2})?(?:\s*(?:\/day|\/month|per\s+day|per\s+month))?)/gi
  );

  return {
    upiIds,
    emails,
    telegramHandles,
    urls,
    feeMentions,
  };
}
