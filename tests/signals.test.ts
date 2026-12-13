import test from "node:test";
import assert from "node:assert/strict";
import { extractSignals } from "../lib/signals.ts";

test("extractSignals detects UPI IDs, Telegram handles, emails, URLs, and INR amounts", () => {
  const sample = `Pay ₹1,499 via UPI (hr-onboarding@ybl) or contact careers@razorpay.com.
Join @boost_tasks_vip or https://t.me/boost_tasks_vip and visit https://boards.greenhouse.io/razorpay.`;

  const signals = extractSignals(sample);

  assert.deepEqual(signals.upiIds, ["hr-onboarding@ybl"]);
  assert.deepEqual(signals.emails, ["careers@razorpay.com"]);
  assert.deepEqual(signals.feeMentions, ["₹1,499"]);
  assert.ok(signals.telegramHandles.includes("@boost_tasks_vip"));
  assert.ok(signals.urls.includes("https://boards.greenhouse.io/razorpay"));
});
