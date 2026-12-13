export interface ExtractedSignals {
  upiIds: string[];
  emails: string[];
  telegramHandles: string[];
  whatsappGroups: string[];
  formLinks: string[];
  urls: string[];
  feeMentions: string[];
  scamTactics: string[];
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

function detectScamTactics(text: string, hasWhatsApp: boolean, hasUpi: boolean): string[] {
  const tactics: string[] = [];

  if (
    hasUpi ||
    (/(?:registration|security|portal|certificate|enrollment)\s+fee|all\s+for\s+just\s+(?:rs\.?|₹)|paid\s+training\s+and\s+internship/i.test(
      text
    ) &&
      !/\b(?:no|zero|without|never\s+charge\w*\s+any)\s+(?:registration|security|portal|certificate|enrollment|hidden)?\s*fee\b/i.test(
        text
      ))
  ) {
    tactics.push("Upfront fee or paid-training internship trap");
  }

  if (
    /(?:only\s+\d+\s+(?:\w+\s+){0,2}(?:seats?|slots?)\s+(?:remain|left)|few\s+slots\s+left|\d+\s+are\s+already\s+filled|within\s+\d+\s+hours?|\b1hr\s+to\s+go\b|\b5hrs\s+to\s+go\b|today\s+is\s+the\s+final\s+date|last\s+chance)/i.test(
      text
    )
  ) {
    tactics.push("Artificial seat scarcity or countdown urgency");
  }

  if (/\bdear\s+(?:student|candidate|applicant)\b/i.test(text)) {
    tactics.push("Generic mass-blast salutation");
  }

  if (
    hasWhatsApp &&
    /(?:shared\s+only\s+in|join\s+(?:our|the\s+following)?\s*whatsapp|further\s+(?:instructions|process|updates))/i.test(
      text
    )
  ) {
    tactics.push("WhatsApp-group onboarding funnel");
  }

  if (
    /(?:stipend\s+(?:ranging|up\s+to)|performance[- ]based\s*\(?up\s+to|upon\s+successful\s+completion)/i.test(
      text
    )
  ) {
    tactics.push("Conditional or performance-based stipend claim");
  }

  if (
    /(?:msme|nsdc|aicte|iso)/i.test(text) &&
    /(?:mncs?\s+like|iit\s+bombay|certificate|training|scholarship\s+seats)/i.test(
      text
    )
  ) {
    tactics.push("Unverified accreditation or MNC name-dropping");
  }

  if (
    /(?:official\s+directive|mandatory\s+directive|viksit\s+bharat)/i.test(text) &&
    !/\.gov\.in\b/i.test(text)
  ) {
    tactics.push("Pseudo-government directive without .gov.in domain");
  }

  if (/check\s+(?:your\s+)?spam\s+folder|inbox\s+is\s+not\s+monitored/i.test(text)) {
    tactics.push("Unmonitored inbox / spam-folder disclaimer");
  }

  return tactics;
}

/**
 * Deterministically extract observable identifiers and real-world Indian
 * internship scam/funnel cues from pasted offer text.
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

  const whatsappGroups = uniqueMatches(
    text,
    /\b(https?:\/\/chat\.whatsapp\.com\/[^\s<>()"']+)/gi
  ).map((u) => u.replace(/[.,;!?]+$/, ""));

  const formLinks = uniqueMatches(
    text,
    /\b(https?:\/\/(?:forms\.gle|docs\.google\.com\/forms|taplink\.cc)\/[^\s<>()"']+)/gi
  ).map((u) => u.replace(/[.,;!?]+$/, ""));

  const urls = uniqueMatches(
    text,
    /\b(https?:\/\/[^\s<>()"']+)/gi
  ).map((u) => u.replace(/[.,;!?]+$/, ""));

  const feeMentions = uniqueMatches(
    text,
    /((?:₹|Rs\.?|INR)\s?\d[\d,]*(?:\.\d{1,2})?(?:\s*(?:\/day|\/month|per\s+day|per\s+month))?)/gi
  );

  const scamTactics = detectScamTactics(
    text,
    whatsappGroups.length > 0 || /whatsapp\s+(?:group|community)/i.test(text),
    upiIds.length > 0
  );

  return {
    upiIds,
    emails,
    telegramHandles,
    whatsappGroups,
    formLinks,
    urls,
    feeMentions,
    scamTactics,
  };
}
