/**
 * OfferShield AI - security invariants for /api/analyze.
 *
 * These tests treat the API key as a sentinel and prove it can never reach a
 * client response, that upstream error bodies are not passed through, and that
 * untrusted model output is normalized before it is rendered.
 *
 * Run: node --test tests/
 */
import test from "node:test";
import assert from "node:assert/strict";

import { POST } from "../app/api/analyze/route.ts";
import { resetRateLimit } from "../lib/server/rate-limit.ts";

// Deliberately fake sentinel, asserted never to leak (see ignore marker below).
const API_KEY = "sk-live-SENTINEL0123456789abcdefghij"; // check-secrets-ignore: fake test sentinel
const BASE_URL = "https://adaption.internal.example/api/v1";
const MODEL = "deepseek-v4-flash";
const UPSTREAM_HOST = "adaption.internal.example";

type FetchCall = { url: string; init: RequestInit };

const realFetch = globalThis.fetch;
const calls: FetchCall[] = [];

function stubFetch(handler: (url: string, init: RequestInit) => Promise<Response>) {
  calls.length = 0;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : String(input);
    calls.push({ url, init: init ?? {} });
    return handler(url, init ?? {});
  }) as typeof fetch;
}

function restoreFetch() {
  globalThis.fetch = realFetch;
}

function configure() {
  process.env.ADAPTION_API_KEY = API_KEY;
  process.env.ADAPTION_BASE_URL = BASE_URL;
  process.env.ADAPTION_MODEL = MODEL;
}

function makeRequest(
  body: unknown,
  headers: Record<string, string> = {}
): Request {
  return new Request("http://localhost:3000/api/analyze", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin: "http://localhost:3000",
      ...headers,
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

function upstreamJson(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function assertNoSecretLeak(text: string, label: string) {
  assert.ok(!text.includes(API_KEY), `${label}: response leaked the API key`);
  assert.ok(
    !text.includes("SENTINEL0123456789"),
    `${label}: response leaked a key fragment`
  );
  assert.ok(!text.includes(UPSTREAM_HOST), `${label}: response leaked the upstream host`);
  assert.ok(!/ADAPTION_API_KEY|ADAPTION_BASE_URL|ADAPTION_MODEL/.test(text), `${label}: response leaked internal env var names`);
}

test.afterEach(() => {
  restoreFetch();
  resetRateLimit();
});

test("upstream auth error echoing the key never reaches the client", async () => {
  configure();
  resetRateLimit();
  stubFetch(async () =>
    upstreamJson(
      {
        error: {
          message: `Incorrect API key provided: ${API_KEY}. See ${BASE_URL}/keys`,
        },
      },
      401
    )
  );

  const response = await POST(makeRequest({ text: "Pay Rs 1499 fee now", channel: "WhatsApp / Telegram" }));
  const body = await response.text();

  assert.equal(response.status, 502, "upstream 401 must not surface as a client 401");
  assertNoSecretLeak(body, "upstream 401");
  const parsed = JSON.parse(body) as { error?: string };
  assert.equal(typeof parsed.error, "string");
  assert.ok((parsed.error ?? "").length > 0);
});

test("unparseable model output is not echoed back to the client", async () => {
  configure();
  resetRateLimit();
  stubFetch(async () =>
    upstreamJson({
      output_text: `RAW-MODEL-TEXT ${API_KEY} not json at all`,
    })
  );

  const response = await POST(makeRequest({ text: "Telegram task scam", channel: "WhatsApp / Telegram" }));
  const body = await response.text();

  assert.equal(response.status, 502);
  assertNoSecretLeak(body, "unparseable output");
  assert.ok(!body.includes("RAW-MODEL-TEXT"), "raw model output must not be echoed");
  assert.ok(!("rawOutput" in (JSON.parse(body) as object)), "rawOutput must be gone");
});

test("missing server configuration returns a generic error", async () => {
  delete process.env.ADAPTION_API_KEY;
  delete process.env.ADAPTION_BASE_URL;
  delete process.env.ADAPTION_MODEL;
  resetRateLimit();
  stubFetch(async () => upstreamJson({ output_text: "{}" }));

  const response = await POST(makeRequest({ text: "hello" }));
  const body = await response.text();

  assert.equal(response.status, 500);
  assertNoSecretLeak(body, "missing config");
  assert.equal(calls.length, 0, "must not call upstream without configuration");
});

test("success response hides internal config and normalizes model output", async () => {
  configure();
  resetRateLimit();
  stubFetch(async () =>
    upstreamJson({
      output_text: JSON.stringify({
        riskScore: "180",
        verdict: "  Fake internship fee scam  ",
        summary: "Asks for a UPI fee.",
        redFlags: [
          { title: "Upfront fee", severity: "high", detail: "Rs 1499 registration fee." },
          { title: "bad-severity", severity: "critical", detail: "clamped to medium" },
          "not-an-object",
        ],
        greenFlags: "not-an-array",
        nextSteps: ["Do not pay", 42, ""],
        verificationEmail: "",
      }),
    })
  );

  const response = await POST(makeRequest({ text: "Pay Rs 1499 fee", channel: "Email Offer" }));
  const body = await response.text();
  const parsed = JSON.parse(body) as {
    result: {
      riskScore: number;
      verdict: string;
      redFlags: { title: string; severity: string; detail: string }[];
      greenFlags: string[];
      nextSteps: string[];
      verificationEmail: string;
    };
    model?: string;
    latencyMs: number;
  };

  assert.equal(response.status, 200);
  assertNoSecretLeak(body, "success");
  assert.equal(parsed.model, undefined, "configured model name must not be disclosed");
  assert.equal(parsed.result.riskScore, 100, "riskScore must be clamped to 0-100");
  assert.equal(parsed.result.verdict, "Fake internship fee scam");
  assert.equal(parsed.result.redFlags.length, 2, "invalid red flags are dropped");
  assert.deepEqual(parsed.result.redFlags[1].severity, "medium", "unknown severity is clamped");
  assert.deepEqual(parsed.result.greenFlags, [], "non-array greenFlags becomes empty array");
  assert.deepEqual(parsed.result.nextSteps, ["Do not pay"], "non-string steps are dropped");
  assert.ok(parsed.result.verificationEmail.length > 0, "fallback email is always provided");
  assert.equal(typeof parsed.latencyMs, "number");

  // Auth still works: the key goes to the upstream in the Authorization header only.
  assert.equal(calls.length, 1);
  const auth = (calls[0].init.headers as Record<string, string>).Authorization;
  assert.equal(auth, `Bearer ${API_KEY}`);
});

test("rate limiting protects the paid upstream key", async () => {
  configure();
  resetRateLimit();
  process.env.RATE_LIMIT_MAX = "2";
  process.env.RATE_LIMIT_WINDOW_MS = "60000";
  stubFetch(async () =>
    upstreamJson({
      output_text: JSON.stringify({
        riskScore: 10,
        verdict: "ok",
        summary: "s",
        redFlags: [],
        greenFlags: [],
        nextSteps: [],
        verificationEmail: "Subject: hi",
      }),
    })
  );

  const first = await POST(makeRequest({ text: "one" }));
  const second = await POST(makeRequest({ text: "two" }));
  const third = await POST(makeRequest({ text: "three" }));
  const body = await third.text();

  assert.equal(first.status, 200);
  assert.equal(second.status, 200);
  assert.equal(third.status, 429, "third call must be rate limited");
  assert.ok(third.headers.get("retry-after"), "429 must advertise Retry-After");
  assert.equal(calls.length, 2, "rate limited call must not reach upstream");
  assertNoSecretLeak(body, "rate limit");

  delete process.env.RATE_LIMIT_MAX;
  delete process.env.RATE_LIMIT_WINDOW_MS;
});

test("oversized input is rejected before it reaches the paid model", async () => {
  configure();
  resetRateLimit();
  stubFetch(async () => upstreamJson({ output_text: "{}" }));

  const response = await POST(makeRequest({ text: "x".repeat(50_000) }));
  assert.equal(response.status, 413);
  assert.equal(calls.length, 0);
});

test("cross-origin browser requests are rejected", async () => {
  configure();
  resetRateLimit();
  stubFetch(async () => upstreamJson({ output_text: "{}" }));

  const response = await POST(
    makeRequest({ text: "hi" }, { origin: "https://evil.example" })
  );
  assert.equal(response.status, 403);
  assert.equal(calls.length, 0);
});

test("upstream timeouts return a generic gateway error", async () => {
  configure();
  resetRateLimit();
  stubFetch(async () => {
    throw new DOMException("The operation was aborted.", "TimeoutError");
  });

  const response = await POST(makeRequest({ text: "hi" }));
  const body = await response.text();

  assert.equal(response.status, 504);
  assertNoSecretLeak(body, "timeout");
});

test("upstream 404 model-not-found automatically discovers a live fallback model", async () => {
  configure();
  resetRateLimit();
  stubFetch(async (url, init) => {
    if (url.endsWith("/models")) {
      return upstreamJson({ data: [{ id: "qwen4-35b-a3b" }] }, 200);
    }
    const req = JSON.parse(String(init.body)) as { model?: string };
    if (req.model === MODEL) {
      return upstreamJson({ error: { message: "Model not found" } }, 404);
    }
    return upstreamJson({
      output_text: JSON.stringify({
        riskScore: 88,
        verdict: "High Risk",
        summary: "Recovered via fallback model.",
        redFlags: [{ title: "Upfront fee", severity: "high", detail: "Fee demand" }],
        greenFlags: [],
        nextSteps: ["Do not pay"],
        verificationEmail: "Subject: Verify\n\nHi",
      }),
    });
  });

  const response = await POST(
    makeRequest({ text: "Pay Rs 999 to verify@ybl", channel: "WhatsApp / Telegram" })
  );
  const body = await response.text();

  assert.equal(response.status, 200);
  assertNoSecretLeak(body, "404 fallback");
  const parsed = JSON.parse(body) as { result: { riskScore: number } };
  assert.equal(parsed.result.riskScore, 88);
});
