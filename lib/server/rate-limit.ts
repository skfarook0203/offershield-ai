/**
 * In-memory rate limiting.
 *
 * The analysis endpoint spends a paid upstream call per request, so it needs a
 * cheap first line of defence. This is a fixed-window counter keyed by client
 * address: good enough to stop one client burning the quota, and honest about
 * its limit - it is per server instance, so a multi-instance deployment still
 * needs an edge rate limiter (see README).
 */

export interface RateLimitConfig {
  limit: number;
  windowMs: number;
}

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
}

const DEFAULT_LIMIT = 10;
const DEFAULT_WINDOW_MS = 60_000;
const MAX_TRACKED_KEYS = 10_000;

const buckets = new Map<string, { count: number; resetAt: number }>();

function positiveInt(raw: string | undefined, fallback: number): number {
  const parsed = Number.parseInt(raw ?? "", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

/** Read limits from the environment on every call so they stay tunable. */
export function getRateLimitConfig(): RateLimitConfig {
  return {
    limit: positiveInt(process.env.RATE_LIMIT_MAX, DEFAULT_LIMIT),
    windowMs: positiveInt(process.env.RATE_LIMIT_WINDOW_MS, DEFAULT_WINDOW_MS),
  };
}

function prune(now: number): void {
  if (buckets.size < MAX_TRACKED_KEYS) return;
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
  // Still oversized: drop the oldest window rather than grow without bound.
  if (buckets.size >= MAX_TRACKED_KEYS) {
    const oldest = buckets.keys().next();
    if (!oldest.done) buckets.delete(oldest.value);
  }
}

export function rateLimit(
  key: string,
  config: RateLimitConfig = getRateLimitConfig()
): RateLimitResult {
  const now = Date.now();
  prune(now);

  const existing = buckets.get(key);
  if (!existing || existing.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + config.windowMs });
    return {
      allowed: true,
      limit: config.limit,
      remaining: Math.max(0, config.limit - 1),
      retryAfterSeconds: Math.ceil(config.windowMs / 1000),
    };
  }

  existing.count += 1;
  const retryAfterSeconds = Math.max(
    1,
    Math.ceil((existing.resetAt - now) / 1000)
  );

  return {
    allowed: existing.count <= config.limit,
    limit: config.limit,
    remaining: Math.max(0, config.limit - existing.count),
    retryAfterSeconds,
  };
}

/** Test helper: clear all counters. */
export function resetRateLimit(): void {
  buckets.clear();
}
