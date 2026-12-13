import { logEvent } from "../../../lib/server/log.ts";
import {
  recordUserFeedback,
  type FeedbackLabel,
} from "../../../lib/server/observation-store.ts";
import { getRateLimitConfig, rateLimit } from "../../../lib/server/rate-limit.ts";

interface FeedbackBody {
  matchedKey?: unknown;
  label?: unknown;
  riskScore?: unknown;
}

function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  if (origin === "null") return false;
  try {
    const originHost = new URL(origin).host;
    const forwardedHost = request.headers
      .get("x-forwarded-host")
      ?.split(",")[0]
      ?.trim();
    const requestHost =
      forwardedHost || request.headers.get("host") || new URL(request.url).host;
    return originHost === requestHost;
  } catch {
    return false;
  }
}

function clientKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  const first = forwarded?.split(",")[0]?.trim();
  if (first) return first;
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

export async function POST(request: Request) {
  const requestId = crypto.randomUUID();

  if (!isSameOrigin(request)) {
    return Response.json(
      { error: "This endpoint only accepts requests from the OfferShield app.", requestId },
      { status: 403 }
    );
  }

  const limit = rateLimit(`fb:${clientKey(request)}`, getRateLimitConfig());
  if (!limit.allowed) {
    return Response.json(
      { error: "Too many feedback submissions. Please wait and try again.", requestId },
      { status: 429 }
    );
  }

  let body: FeedbackBody;
  try {
    body = (await request.json()) as FeedbackBody;
  } catch {
    return Response.json(
      { error: "Invalid JSON request body.", requestId },
      { status: 400 }
    );
  }

  const matchedKey =
    typeof body.matchedKey === "string" ? body.matchedKey.trim().slice(0, 80) : "";
  const label =
    body.label === "scam" || body.label === "legitimate" || body.label === "accurate"
      ? (body.label as FeedbackLabel)
      : null;
  const riskScore =
    typeof body.riskScore === "number" && Number.isFinite(body.riskScore)
      ? body.riskScore
      : 50;

  if (!matchedKey || !label) {
    return Response.json(
      { error: "Valid matchedKey and feedback label are required.", requestId },
      { status: 400 }
    );
  }

  const updatedLearning = recordUserFeedback({ matchedKey, label, riskScore });

  logEvent("info", "feedback.recorded", {
    requestId,
    label,
    historicalScans: updatedLearning.historicalScans,
  });

  return Response.json(
    { learningContext: updatedLearning, requestId },
    {
      status: 200,
      headers: {
        "cache-control": "no-store, max-age=0",
        "x-content-type-options": "nosniff",
        "x-request-id": requestId,
      },
    }
  );
}
