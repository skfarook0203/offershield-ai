/**
 * Log redaction invariants: a credential must never reach a log sink, even
 * when an upstream error message or an exception embeds it.
 *
 * Run: npm test
 */
import test from "node:test";
import assert from "node:assert/strict";

import { redactError, redactSecrets } from "../lib/server/redact.ts";

// check-secrets-ignore: fake sentinel, asserted never to be logged.
const API_KEY = "sk-live-LOGSENTINEL0123456789abcdef"; // check-secrets-ignore: fake sentinel
const SENTINEL = "LOGSENTINEL0123456789";

test("redacts the configured key value wherever it appears", () => {
  const previous = process.env.ADAPTION_API_KEY;
  process.env.ADAPTION_API_KEY = API_KEY;
  try {
    const line = `Authorization: Bearer ${API_KEY} failed`;
    const safe = redactSecrets(line);
    assert.ok(!safe.includes(API_KEY), "raw key survived redaction");
    assert.ok(!safe.includes(SENTINEL), "key fragment survived redaction");
    assert.ok(safe.includes("[redacted]"));
  } finally {
    if (previous === undefined) delete process.env.ADAPTION_API_KEY;
    else process.env.ADAPTION_API_KEY = previous;
  }
});

test("redacts credential-shaped values that were never in the environment", () => {
  const cases = [
    "Incorrect API key provided: sk-proj-abcdefghijklmnop1234", // check-secrets-ignore: fake pattern under test
    "token eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abcdefghijklmnop", // check-secrets-ignore: fake pattern under test
    "authorization: Bearer abcdefghijklmnopqrstuvwxyz012345", // check-secrets-ignore: fake pattern under test
    "api_key=supersecretvalue123",
  ];
  for (const input of cases) {
    const safe = redactSecrets(input);
    assert.ok(safe.includes("[redacted]"), `not redacted: ${input}`);
    assert.ok(
      !/abcdefghijklmnop|supersecretvalue|eyJhbGciOiJIUzI1NiJ9/.test(safe),
      `secret survived: ${input}`
    );
  }
});

test("redactError keeps the message useful but credential-free", () => {
  const error = new Error(`upstream rejected key ${API_KEY}`);
  const safe = redactError(error);
  assert.ok(safe.startsWith("Error: upstream rejected key"));
  assert.ok(!safe.includes(API_KEY));
});

test("leaves ordinary analysis text untouched", () => {
  const input =
    "Pay Rs 1499 via UPI to hr-onboarding@ybl and send Aadhaar on WhatsApp.";
  assert.equal(redactSecrets(input), input);
});
