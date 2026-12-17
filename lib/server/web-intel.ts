import dns from "node:dns/promises";
import https from "node:https";
import type { ExtractedSignals } from "../signals.ts";

export interface WebIntelFinding {
  title: string;
  snippet: string;
  url: string;
  source: "reddit" | "web" | "dns";
  sentiment: "warning" | "positive" | "neutral";
}

export interface VerificationLinks {
  redditSearchUrl: string;
  googleScamSearchUrl: string;
  officialDomainUrl: string | null;
}

export interface WebIntelReport {
  queryTarget: string;
  domainChecked: string | null;
  domainHasMx: boolean | null;
  findings: WebIntelFinding[];
  verificationLinks: VerificationLinks;
  publicFeedbackSummary: string;
  searchedAt: string;
}

const FREE_MAIL_DOMAINS = new Set([
  "gmail.com",
  "yahoo.com",
  "outlook.com",
  "hotmail.com",
  "proton.me",
  "protonmail.com",
  "icloud.com",
  "rediffmail.com",
]);

const SKIP_SEARCH_DOMAINS = new Set([
  "chat.whatsapp.com",
  "whatsapp.com",
  "t.me",
  "forms.gle",
  "docs.google.com",
  "meet.google.com",
  "calendar.google.com",
  "boards.greenhouse.io",
  "jobs.lever.co",
  "linkedin.com",
  "unstop.com",
  "unstop.email",
]);

const WARNING_WORDS =
  /\bscam\b|\bfraud\b|\bfake\b|\bpaid\b|\bfee\b|\bcharge\b|\bwaste\b|\bavoid\b|\bsuspicious\b|\bmlm\b|\bpyramid\b/i;
const POSITIVE_WORDS =
  /\blegit\b|\blegitimate\b|\bgenuine\b|\bofficial\b|\bhired\b|\bgood\b|\breal\b/i;

function classifySentiment(text: string): "warning" | "positive" | "neutral" {
  if (WARNING_WORDS.test(text)) return "warning";
  if (POSITIVE_WORDS.test(text)) return "positive";
  return "neutral";
}

/**
 * Extract the best organization/domain target from the pasted message and
 * deterministic signals so we never send raw private text to web search.
 */
export function extractSearchTarget(
  text: string,
  signals: ExtractedSignals
): { entity: string; domain: string | null } {
  let domain: string | null = null;

  for (const email of signals.emails) {
    const d = email.split("@")[1]?.toLowerCase();
    if (d && !FREE_MAIL_DOMAINS.has(d) && !SKIP_SEARCH_DOMAINS.has(d)) {
      domain = d;
      break;
    }
  }

  if (!domain) {
    for (const url of signals.urls) {
      try {
        const host = new URL(url).hostname.replace(/^www\./, "").toLowerCase();
        if (host && !SKIP_SEARCH_DOMAINS.has(host)) {
          domain = host;
          break;
        }
      } catch {
        // Ignore malformed URLs
      }
    }
  }

  const companyMatch = text.match(
    /(?:at|from|for|with|@)\s+([A-Z][A-Za-z0-9&.-]{2,30}(?:\s+[A-Z][A-Za-z0-9&.-]{2,20}){0,2})/
  );
  const rawEntity = companyMatch?.[1]?.trim();
  const domainLabel = domain ? domain.split(".")[0] : "";

  const entity =
    rawEntity && !/^(?:India|Student|Candidate|Program|Internship|Offer)$/i.test(rawEntity)
      ? rawEntity
      : domainLabel || "";

  return { entity, domain };
}

function httpsGetJson(url: string, timeoutMs = 3500): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      {
        headers: {
          "User-Agent": "OfferShieldAI/1.0 (+https://offershield-ai-delta.vercel.app)",
          Accept: "application/json",
        },
        timeout: timeoutMs,
      },
      (res) => {
        if (!res.statusCode || res.statusCode < 200 || res.statusCode >= 300) {
          res.resume();
          reject(new Error(`HTTP ${res.statusCode ?? 0}`));
          return;
        }
        const chunks: Buffer[] = [];
        let totalBytes = 0;
        res.on("data", (chunk: Buffer) => {
          totalBytes += chunk.length;
          if (totalBytes <= 256 * 1024) chunks.push(chunk);
        });
        res.on("end", () => {
          try {
            const raw = Buffer.concat(chunks).toString("utf8");
            resolve(JSON.parse(raw));
          } catch (err) {
            reject(err);
          }
        });
      }
    );
    req.on("timeout", () => {
      req.destroy(new Error("Web search timeout"));
    });
    req.on("error", reject);
  });
}

async function checkDomainMx(domain: string | null): Promise<boolean | null> {
  if (!domain) return null;
  try {
    const records = await Promise.race([
      dns.resolveMx(domain),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("DNS timeout")), 1500)
      ),
    ]);
    return Array.isArray(records) && records.length > 0;
  } catch {
    return false;
  }
}

async function searchRedditPublicFeedback(
  query: string
): Promise<WebIntelFinding[]> {
  const encoded = encodeURIComponent(`${query} internship OR scam OR review`);
  const url = `https://www.reddit.com/search.json?q=${encoded}&limit=4&sort=relevance`;

  try {
    const data = (await httpsGetJson(url, 3200)) as {
      data?: {
        children?: Array<{
          data?: {
            title?: string;
            selftext?: string;
            permalink?: string;
            subreddit?: string;
          };
        }>;
      };
    };

    const children = data?.data?.children ?? [];
    const findings: WebIntelFinding[] = [];
    for (const item of children) {
      const post = item?.data;
      if (!post?.title || !post.permalink) continue;
      const snippet = (post.selftext || post.title).replace(/\s+/g, " ").trim().slice(0, 180);
      findings.push({
        title: `r/${post.subreddit ?? "reddit"}: ${post.title.slice(0, 90)}`,
        snippet,
        url: `https://www.reddit.com${post.permalink}`,
        source: "reddit",
        sentiment: classifySentiment(`${post.title} ${snippet}`),
      });
    }
    return findings;
  } catch {
    return [];
  }
}

async function searchDuckDuckGoInstant(
  query: string
): Promise<WebIntelFinding[]> {
  const encoded = encodeURIComponent(query);
  const url = `https://api.duckduckgo.com/?q=${encoded}&format=json&no_html=1&skip_disambig=1`;

  try {
    const data = (await httpsGetJson(url, 2500)) as {
      Heading?: string;
      AbstractText?: string;
      AbstractURL?: string;
      RelatedTopics?: Array<{ Text?: string; FirstURL?: string }>;
    };

    const findings: WebIntelFinding[] = [];
    if (data?.AbstractText && data.AbstractURL?.startsWith("https://")) {
      findings.push({
        title: data.Heading || query,
        snippet: data.AbstractText.slice(0, 180),
        url: data.AbstractURL,
        source: "web",
        sentiment: classifySentiment(data.AbstractText),
      });
    }
    for (const topic of (data?.RelatedTopics ?? []).slice(0, 2)) {
      if (topic?.Text && topic.FirstURL?.startsWith("https://")) {
        findings.push({
          title: topic.Text.split(" - ")[0]?.slice(0, 80) || query,
          snippet: topic.Text.slice(0, 180),
          url: topic.FirstURL,
          source: "web",
          sentiment: classifySentiment(topic.Text),
        });
      }
    }
    return findings;
  } catch {
    return [];
  }
}

/**
 * Background Web Intelligence & Public Feedback Agent.
 * Checks domain DNS MX validity and queries public web/Reddit feedback
 * for the claimed organization without touching globalThis.fetch or leaking PII.
 */
export async function gatherWebIntelligence(
  text: string,
  signals: ExtractedSignals
): Promise<WebIntelReport> {
  const { entity, domain } = extractSearchTarget(text, signals);
  const queryTarget = domain || entity || "Indian internship offer";
  const verificationLinks: VerificationLinks = {
    redditSearchUrl: `https://www.reddit.com/search/?q=${encodeURIComponent(`${queryTarget} internship scam`)}`,
    googleScamSearchUrl: `https://www.google.com/search?q=${encodeURIComponent(`"${queryTarget}" internship scam OR legit`)}`,
    officialDomainUrl: domain ? `https://${domain}` : null,
  };

  // Skip external network calls during unit tests
  if (
    process.env.NODE_ENV === "test" ||
    process.env.DISABLE_WEB_INTEL === "1" ||
    (!entity && !domain)
  ) {
    return {
      queryTarget,
      domainChecked: domain,
      domainHasMx: null,
      findings: [],
      verificationLinks,
      publicFeedbackSummary:
        !entity && !domain
          ? "No specific company name or domain detected to query on the public web."
          : "Background web intelligence skipped in test environment.",
      searchedAt: new Date().toISOString(),
    };
  }

  const searchTerm = entity || domain || "";
  // Overall 2.8s budget so external web lookup never delays Adaption AI inference
  const [domainHasMx, redditFindings, ddgFindings] = await Promise.race([
    Promise.all([
      checkDomainMx(domain),
      searchRedditPublicFeedback(searchTerm),
      searchDuckDuckGoInstant(searchTerm),
    ]),
    new Promise<[boolean | null, WebIntelFinding[], WebIntelFinding[]]>((resolve) =>
      setTimeout(() => resolve([null, [], []]), 2800)
    ),
  ]);

  const findings: WebIntelFinding[] = [];
  if (domain && domainHasMx !== null) {
    findings.push({
      title: `Domain Mail Record (${domain})`,
      snippet: domainHasMx
        ? `${domain} has valid DNS MX mail exchange records.`
        : `${domain} has no active DNS MX mail records (elevated spoofing risk).`,
      url: `https://${domain}`,
      source: "dns",
      sentiment: domainHasMx ? "positive" : "warning",
    });
  }

  for (const item of [...redditFindings, ...ddgFindings].slice(0, 5)) {
    findings.push(item);
  }

  const warningCount = findings.filter((f) => f.sentiment === "warning").length;
  const positiveCount = findings.filter((f) => f.sentiment === "positive").length;

  let publicFeedbackSummary: string;
  if (findings.length === 0) {
    publicFeedbackSummary = `No public web or Reddit feedback found for "${queryTarget}". Verify independently on LinkedIn or official company careers pages.`;
  } else if (warningCount > 0) {
    publicFeedbackSummary = `Public web & DNS check for "${queryTarget}" surfaced ${warningCount} warning signal(s) across ${findings.length} source(s).`;
  } else if (positiveCount > 0) {
    publicFeedbackSummary = `Public web & DNS check for "${queryTarget}" found ${positiveCount} corroborating signal(s) and no scam warnings.`;
  } else {
    publicFeedbackSummary = `Found ${findings.length} public web reference(s) for "${queryTarget}" with neutral sentiment.`;
  }

  return {
    queryTarget,
    domainChecked: domain,
    domainHasMx,
    findings,
    verificationLinks,
    publicFeedbackSummary,
    searchedAt: new Date().toISOString(),
  };
}
