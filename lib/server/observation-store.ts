import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export type FeedbackLabel = "scam" | "legitimate" | "accurate";

export interface ObservationRecord {
  key: string;
  domain: string | null;
  tactics: string[];
  scanCount: number;
  avgRiskScore: number;
  webWarningCount: number;
  scamFeedbackCount: number;
  legitFeedbackCount: number;
  lastUpdated: string;
}

export interface ClientObservationHint {
  matchedKey: string;
  riskScore: number;
  feedbackLabel?: FeedbackLabel;
}

export interface LearningContext {
  matchedKey: string;
  totalCorpusPatterns: number;
  historicalScans: number;
  learnedAvgRisk: number | null;
  scamFeedbackCount: number;
  legitFeedbackCount: number;
  matchingTacticMatches: number;
  summary: string;
}

const STORE_PATH = path.join(os.tmpdir(), "offershield-observations-v1.json");
const MAX_RECORDS = 500;

const SEED_OBSERVATIONS: ObservationRecord[] = [
  {
    key: "pantech.ai",
    domain: "pantech.ai",
    tactics: [
      "Upfront fee or paid-training internship trap",
      "Artificial seat scarcity or countdown urgency",
      "WhatsApp-group onboarding funnel",
    ],
    scanCount: 5,
    avgRiskScore: 94,
    webWarningCount: 2,
    scamFeedbackCount: 4,
    legitFeedbackCount: 0,
    lastUpdated: "2026-12-13T00:00:00.000Z",
  },
  {
    key: "corizo",
    domain: "corizo.work",
    tactics: [
      "Upfront fee or paid-training internship trap",
      "Artificial seat scarcity or countdown urgency",
      "Unverified accreditation or MNC name-dropping",
    ],
    scanCount: 6,
    avgRiskScore: 91,
    webWarningCount: 3,
    scamFeedbackCount: 5,
    legitFeedbackCount: 0,
    lastUpdated: "2026-12-13T00:00:00.000Z",
  },
  {
    key: "neoskillz.in",
    domain: "neoskillz.in",
    tactics: [
      "Generic mass-blast salutation",
      "WhatsApp-group onboarding funnel",
      "Conditional or performance-based stipend claim",
    ],
    scanCount: 4,
    avgRiskScore: 68,
    webWarningCount: 1,
    scamFeedbackCount: 2,
    legitFeedbackCount: 0,
    lastUpdated: "2026-12-13T00:00:00.000Z",
  },
  {
    key: "zaalima.in",
    domain: "zaalima.in",
    tactics: ["WhatsApp-group onboarding funnel"],
    scanCount: 3,
    avgRiskScore: 62,
    webWarningCount: 1,
    scamFeedbackCount: 1,
    legitFeedbackCount: 0,
    lastUpdated: "2026-12-13T00:00:00.000Z",
  },
  {
    key: "oasisinfobyte.com",
    domain: "oasisinfobyte.com",
    tactics: ["Unmonitored inbox / spam-folder disclaimer"],
    scanCount: 4,
    avgRiskScore: 64,
    webWarningCount: 2,
    scamFeedbackCount: 2,
    legitFeedbackCount: 1,
    lastUpdated: "2026-12-13T00:00:00.000Z",
  },
  {
    key: "ncieindia.org",
    domain: "ncieindia.org",
    tactics: ["Pseudo-government directive without .gov.in domain"],
    scanCount: 1,
    avgRiskScore: 65,
    webWarningCount: 1,
    scamFeedbackCount: 0,
    legitFeedbackCount: 0,
    lastUpdated: "2026-12-13T00:00:00.000Z",
  },
  {
    key: "razorpay.com",
    domain: "razorpay.com",
    tactics: [],
    scanCount: 4,
    avgRiskScore: 8,
    webWarningCount: 0,
    scamFeedbackCount: 0,
    legitFeedbackCount: 4,
    lastUpdated: "2026-12-13T00:00:00.000Z",
  },
  {
    key: "scaler.com",
    domain: "scaler.com",
    tactics: [],
    scanCount: 3,
    avgRiskScore: 10,
    webWarningCount: 0,
    scamFeedbackCount: 0,
    legitFeedbackCount: 3,
    lastUpdated: "2026-12-13T00:00:00.000Z",
  },
  {
    key: "hack2skill.com",
    domain: "hack2skill.com",
    tactics: [],
    scanCount: 3,
    avgRiskScore: 12,
    webWarningCount: 0,
    scamFeedbackCount: 0,
    legitFeedbackCount: 3,
    lastUpdated: "2026-12-13T00:00:00.000Z",
  },
];

let memoryStore: Map<string, ObservationRecord> | null = null;
let bypassDiskForTests = false;

function normalizeKey(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^www\./, "")
    .slice(0, 80);
}

function loadStore(): Map<string, ObservationRecord> {
  if (memoryStore) return memoryStore;
  const map = new Map<string, ObservationRecord>();
  for (const seed of SEED_OBSERVATIONS) {
    map.set(seed.key, { ...seed, tactics: [...seed.tactics] });
  }

  if (process.env.NODE_ENV !== "test" && !bypassDiskForTests) {
    try {
      if (fs.existsSync(STORE_PATH)) {
        const parsed = JSON.parse(fs.readFileSync(STORE_PATH, "utf8")) as unknown;
        if (Array.isArray(parsed)) {
          for (const rec of parsed) {
            if (rec && typeof rec === "object" && typeof (rec as ObservationRecord).key === "string") {
              const r = rec as ObservationRecord;
              map.set(r.key, r);
            }
          }
        }
      }
    } catch {
      // Ignore corrupt tmp cache and keep seeded memory
    }
  }

  memoryStore = map;
  return map;
}

function persistStore(map: Map<string, ObservationRecord>): void {
  if (process.env.NODE_ENV === "test" || bypassDiskForTests) return;
  try {
    const entries = [...map.values()].slice(-MAX_RECORDS);
    fs.writeFileSync(STORE_PATH, JSON.stringify(entries), "utf8");
  } catch {
    // Read-only or transient FS errors are non-fatal
  }
}

function findMatchingRecord(
  store: Map<string, ObservationRecord>,
  queryTarget: string,
  domain: string | null
): ObservationRecord | null {
  const candidates = [domain, queryTarget]
    .filter((v): v is string => Boolean(v && v.trim()))
    .map(normalizeKey);

  for (const key of candidates) {
    if (store.has(key)) return store.get(key) ?? null;
    const root = key.split(".")[0];
    if (root && store.has(root)) return store.get(root) ?? null;
    for (const [k, rec] of store.entries()) {
      if (root && root.length >= 4 && (k.includes(root) || (rec.domain?.includes(root) ?? false))) {
        return rec;
      }
    }
  }
  return null;
}

/**
 * Recall historical observations, tactic correlations, and user feedback
 * for the current query before final Adaption synthesis.
 */
export function recallObservations(
  queryTarget: string,
  domain: string | null,
  tactics: string[],
  clientHints: ClientObservationHint[] = []
): LearningContext {
  const store = loadStore();

  for (const hint of clientHints.slice(0, 10)) {
    const key = normalizeKey(hint.matchedKey);
    if (!key) continue;
    const existing = store.get(key);
    if (!existing) {
      store.set(key, {
        key,
        domain: key.includes(".") ? key : null,
        tactics: [],
        scanCount: 1,
        avgRiskScore: Math.max(0, Math.min(100, Math.round(hint.riskScore))),
        webWarningCount: 0,
        scamFeedbackCount: hint.feedbackLabel === "scam" ? 1 : 0,
        legitFeedbackCount: hint.feedbackLabel === "legitimate" ? 1 : 0,
        lastUpdated: new Date().toISOString(),
      });
    }
  }

  const matched = findMatchingRecord(store, queryTarget, domain);

  let matchingTacticMatches = 0;
  if (tactics.length > 0) {
    const tacticSet = new Set(tactics);
    for (const rec of store.values()) {
      if (rec.tactics.some((t) => tacticSet.has(t))) {
        matchingTacticMatches += rec.scanCount;
      }
    }
  }

  const totalCorpusPatterns = store.size;

  if (!matched) {
    const summary =
      matchingTacticMatches > 0
        ? `No prior record for "${queryTarget}", but ${matchingTacticMatches} past scan(s) matched the same scam tactic signature.`
        : `New entity "${queryTarget}" (${totalCorpusPatterns} learned patterns in memory).`;

    return {
      matchedKey: normalizeKey(domain || queryTarget || "unknown"),
      totalCorpusPatterns,
      historicalScans: 0,
      learnedAvgRisk: null,
      scamFeedbackCount: 0,
      legitFeedbackCount: 0,
      matchingTacticMatches,
      summary,
    };
  }

  const summary = `Matched ${matched.scanCount} past scan(s) for "${matched.key}" (avg risk ${matched.avgRiskScore}/100, user feedback: ${matched.scamFeedbackCount} scam / ${matched.legitFeedbackCount} legit).`;

  return {
    matchedKey: matched.key,
    totalCorpusPatterns,
    historicalScans: matched.scanCount,
    learnedAvgRisk: matched.avgRiskScore,
    scamFeedbackCount: matched.scamFeedbackCount,
    legitFeedbackCount: matched.legitFeedbackCount,
    matchingTacticMatches,
    summary,
  };
}

/**
 * Update the observation store from a completed scan (anonymized metadata only).
 */
export function observeScan(input: {
  queryTarget: string;
  domain: string | null;
  tactics: string[];
  riskScore: number;
  webWarningCount: number;
}): void {
  const store = loadStore();
  const key = normalizeKey(input.domain || input.queryTarget || "generic");
  if (!key || key === "indian internship offer") return;

  const existing = findMatchingRecord(store, input.queryTarget, input.domain);
  if (existing) {
    const nextCount = existing.scanCount + 1;
    existing.avgRiskScore = Math.round(
      (existing.avgRiskScore * existing.scanCount + input.riskScore) / nextCount
    );
    existing.scanCount = nextCount;
    existing.webWarningCount = Math.max(
      existing.webWarningCount,
      input.webWarningCount
    );
    const mergedTactics = new Set([...existing.tactics, ...input.tactics]);
    existing.tactics = [...mergedTactics].slice(0, 8);
    existing.lastUpdated = new Date().toISOString();
  } else {
    store.set(key, {
      key,
      domain: input.domain,
      tactics: input.tactics.slice(0, 8),
      scanCount: 1,
      avgRiskScore: Math.round(input.riskScore),
      webWarningCount: input.webWarningCount,
      scamFeedbackCount: 0,
      legitFeedbackCount: 0,
      lastUpdated: new Date().toISOString(),
    });
  }

  persistStore(store);
}

/**
 * Learn directly from explicit user feedback on a scan verdict.
 */
export function recordUserFeedback(input: {
  matchedKey: string;
  label: FeedbackLabel;
  riskScore: number;
}): LearningContext {
  const store = loadStore();
  const key = normalizeKey(input.matchedKey || "generic");
  let record = store.get(key) ?? findMatchingRecord(store, key, null);

  if (!record) {
    record = {
      key,
      domain: key.includes(".") ? key : null,
      tactics: [],
      scanCount: 1,
      avgRiskScore: Math.max(0, Math.min(100, Math.round(input.riskScore))),
      webWarningCount: 0,
      scamFeedbackCount: 0,
      legitFeedbackCount: 0,
      lastUpdated: new Date().toISOString(),
    };
    store.set(key, record);
  }

  const isScamVote =
    input.label === "scam" ||
    (input.label === "accurate" && input.riskScore >= 50);
  const isLegitVote =
    input.label === "legitimate" ||
    (input.label === "accurate" && input.riskScore < 50);

  if (isScamVote) {
    record.scamFeedbackCount += 1;
    record.avgRiskScore = Math.min(100, Math.round(record.avgRiskScore * 0.8 + 90 * 0.2));
  } else if (isLegitVote) {
    record.legitFeedbackCount += 1;
    record.avgRiskScore = Math.max(0, Math.round(record.avgRiskScore * 0.8 + 10 * 0.2));
  }
  record.lastUpdated = new Date().toISOString();
  persistStore(store);

  return recallObservations(record.key, record.domain, record.tactics);
}

/** Test helper */
export function resetObservationStore(): void {
  bypassDiskForTests = true;
  memoryStore = null;
}
