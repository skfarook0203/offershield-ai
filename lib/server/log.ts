/**
 * Structured server-side logging.
 *
 * Rules enforced here:
 *  - every line is redacted before it is written;
 *  - only metadata is logged (status, latency, request id, sizes) - never the
 *    offer text, never request headers, never the API key;
 *  - logging can never throw and break a request.
 */
import { redactSecrets } from "./redact.ts";

export type LogLevel = "info" | "warn" | "error";

export interface LogFields {
  [key: string]: string | number | boolean | null | undefined;
}

export function logEvent(level: LogLevel, event: string, fields: LogFields = {}): void {
  try {
    const line = JSON.stringify({
      ts: new Date().toISOString(),
      level,
      event,
      ...fields,
    });
    const safe = redactSecrets(line);
    if (level === "error") console.error(safe);
    else if (level === "warn") console.warn(safe);
    else console.log(safe);
  } catch {
    // Logging must never take down a request.
  }
}
