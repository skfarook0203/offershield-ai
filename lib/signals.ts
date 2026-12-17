export interface ExtractedSignals {
  upiIds: string[];
  emails: string[];
  telegramHandles: string[];
  whatsappGroups: string[];
  formLinks: string[];
  shortLinks: string[];
  phoneNumbers: string[];
  spoofedBrands: string[];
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

const SHORTENER_HOSTS = new Set([
  "bit.ly",
  "tinyurl.com",
  "cutt.ly",
  "rb.gy",
  "shorturl.at",
  "t.co",
  "goo.gl",
  "ow.ly",
  "is.gd",
  "rebrand.ly",
]);

const BRAND_OFFICIAL_DOMAINS: Array<{
  brand: string;
  pattern: RegExp;
  officialDomains: string[];
}> = [
  { brand: "TCS", pattern: /\btcs\b|tata\s+consultancy/i, officialDomains: ["tcs.com"] },
  { brand: "Infosys", pattern: /\binfosys\b/i, officialDomains: ["infosys.com"] },
  { brand: "Wipro", pattern: /\bwipro\b/i, officialDomains: ["wipro.com"] },
  { brand: "Accenture", pattern: /\baccenture\b/i, officialDomains: ["accenture.com"] },
  { brand: "Cognizant", pattern: /\bcognizant\b/i, officialDomains: ["cognizant.com"] },
  { brand: "Amazon", pattern: /\bamazon\b/i, officialDomains: ["amazon.com", "amazon.jobs", "amazon.in"] },
  { brand: "Microsoft", pattern: /\bmicrosoft\b/i, officialDomains: ["microsoft.com"] },
  { brand: "Google", pattern: /\bgoogle\b/i, officialDomains: ["google.com"] },
  { brand: "Flipkart", pattern: /\bflipkart\b/i, officialDomains: ["flipkart.com"] },
  { brand: "Razorpay", pattern: /\brazorpay\b/i, officialDomains: ["razorpay.com"] },
  { brand: "Swiggy", pattern: /\bswiggy\b/i, officialDomains: ["swiggy.com", "swiggy.in"] },
  { brand: "Zomato", pattern: /\bzomato\b/i, officialDomains: ["zomato.com"] },
  { brand: "Deloitte", pattern: /\bdeloitte\b/i, officialDomains: ["deloitte.com"] },
  { brand: "IBM", pattern: /\bibm\b/i, officialDomains: ["ibm.com"] },
  { brand: "IIT Bombay", pattern: /\biit\s+bombay\b/i, officialDomains: ["iitb.ac.in"] },
];

const FREE_MAIL_HOSTS = new Set([
  "gmail.com",
  "yahoo.com",
  "outlook.com",
  "hotmail.com",
  "proton.me",
  "protonmail.com",
  "rediffmail.com",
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

function detectSpoofedBrands(
  text: string,
  emails: string[],
  urls: string[],
  hasUpi: boolean,
  hasWhatsApp: boolean
): string[] {
  const observedDomains = new Set<string>();
  for (const email of emails) {
    const d = email.split("@")[1]?.toLowerCase();
    if (d) observedDomains.add(d);
  }
  for (const url of urls) {
    try {
      const host = new URL(url).hostname.replace(/^www\./, "").toLowerCase();
      if (host) observedDomains.add(host);
    } catch {
      // Ignore malformed URLs
    }
  }

  const hasFreeMail = [...observedDomains].some((d) => FREE_MAIL_HOSTS.has(d));
  const alerts: string[] = [];

  for (const entry of BRAND_OFFICIAL_DOMAINS) {
    if (!entry.pattern.test(text)) continue;

    // Ignore legitimate multi-company lists only when official domains match or no spoof context
    const matchesOfficial = [...observedDomains].some((d) =>
      entry.officialDomains.some((od) => d === od || d.endsWith(`.${od}`))
    );
    if (matchesOfficial) continue;

    const hasLookalikeDomain = [...observedDomains].some((d) =>
      d.includes(entry.brand.toLowerCase().replace(/\s+/g, ""))
    );

    if (hasLookalikeDomain) {
      alerts.push(`${entry.brand} lookalike domain mismatch`);
    } else if (hasFreeMail) {
      alerts.push(`${entry.brand} claimed via free webmail`);
    } else if (hasUpi || hasWhatsApp || /tcs-digital|offer\s+letter/i.test(text)) {
      alerts.push(`${entry.brand} claimed without official @${entry.officialDomains[0]} domain`);
    }
  }

  return alerts.slice(0, 6);
}

function detectScamTactics(
  text: string,
  hasWhatsApp: boolean,
  hasUpi: boolean,
  hasShortLinks: boolean,
  hasSpoofedBrand: boolean
): string[] {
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

  if (hasSpoofedBrand) {
    tactics.push("Brand spoofing or domain mismatch");
  }

  if (hasShortLinks) {
    tactics.push("Shortened URL obfuscating destination");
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
    /(?:shared\s+only\s+in|join\s+(?:our|the\s+following)?\s*whatsapp|further\s+(?:instructions|process|updates)|wa\.me)/i.test(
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

  if (/(?:aadhaar|aadhar|pan\s+card|bank\s+passbook|kyc\s+document)/i.test(text)) {
    tactics.push("Premature sensitive KYC / ID document request");
  }

  return tactics;
}

/**
 * Deterministically extract observable identifiers, brand mismatches, and
 * real-world Indian internship scam/funnel cues from pasted offer text.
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
    /\b(https?:\/\/(?:chat\.whatsapp\.com|wa\.me)\/[^\s<>()"']+)/gi
  ).map((u) => u.replace(/[.,;!?]+$/, ""));

  const formLinks = uniqueMatches(
    text,
    /\b(https?:\/\/(?:forms\.gle|docs\.google\.com\/forms|taplink\.cc)\/[^\s<>()"']+)/gi
  ).map((u) => u.replace(/[.,;!?]+$/, ""));

  const urls = uniqueMatches(
    text,
    /\b(https?:\/\/[^\s<>()"']+)/gi
  ).map((u) => u.replace(/[.,;!?]+$/, ""));

  const shortLinks = urls.filter((u) => {
    try {
      const host = new URL(u).hostname.replace(/^www\./, "").toLowerCase();
      return SHORTENER_HOSTS.has(host);
    } catch {
      return false;
    }
  });

  const phoneNumbers = uniqueMatches(
    text,
    /(?:^|[\s(])((?:\+91[\s-]?)?[6-9]\d{4}[\s-]?\d{5})\b/g
  );

  const feeMentions = uniqueMatches(
    text,
    /((?:₹|Rs\.?|INR)\s?\d[\d,]*(?:\.\d{1,2})?(?:\s*(?:\/day|\/month|per\s+day|per\s+month))?)/gi
  );

  const hasWhatsApp =
    whatsappGroups.length > 0 || /whatsapp\s+(?:group|community)/i.test(text);

  const spoofedBrands = detectSpoofedBrands(
    text,
    emails,
    urls,
    upiIds.length > 0,
    hasWhatsApp
  );

  const scamTactics = detectScamTactics(
    text,
    hasWhatsApp,
    upiIds.length > 0,
    shortLinks.length > 0,
    spoofedBrands.length > 0
  );

  return {
    upiIds,
    emails,
    telegramHandles,
    whatsappGroups,
    formLinks,
    shortLinks,
    phoneNumbers,
    spoofedBrands,
    urls,
    feeMentions,
    scamTactics,
  };
}
