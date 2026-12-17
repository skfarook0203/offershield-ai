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
  assert.ok(
    signals.scamTactics.includes("Upfront fee or paid-training internship trap")
  );
});

test("extractSignals flags paid-training scarcity, WhatsApp funnel, and generic mass greetings", () => {
  const paidTrainingSample = `Dear Student,
Only 18 scholarship slots remain out of 400! Join our paid training and internship aligned with AICTE, ISO & MNCs like Microsoft and TCS all for just Rs. 1499.
Join our WhatsApp group for further updates: https://chat.whatsapp.com/ExampleGroup123
Register here: https://forms.gle/ExampleForm123`;

  const signals = extractSignals(paidTrainingSample);

  assert.deepEqual(signals.whatsappGroups, [
    "https://chat.whatsapp.com/ExampleGroup123",
  ]);
  assert.deepEqual(signals.formLinks, ["https://forms.gle/ExampleForm123"]);
  assert.ok(signals.scamTactics.includes("Generic mass-blast salutation"));
  assert.ok(
    signals.scamTactics.includes("Artificial seat scarcity or countdown urgency")
  );
  assert.ok(signals.scamTactics.includes("WhatsApp-group onboarding funnel"));
  assert.ok(
    signals.scamTactics.includes("Unverified accreditation or MNC name-dropping")
  );
});

test("extractSignals detects spoofed brands, shortened URLs, phone numbers, and KYC traps", () => {
  const spoofSample = `Urgent: Selected at TCS Digital Careers! Contact hr.tcs.onboarding@gmail.com or +91 98765 43210.
Submit Aadhaar & PAN copy and pay fee via https://bit.ly/tcs-offer-pay`;

  const signals = extractSignals(spoofSample);

  assert.deepEqual(signals.shortLinks, ["https://bit.ly/tcs-offer-pay"]);
  assert.deepEqual(signals.phoneNumbers, ["+91 98765 43210"]);
  assert.ok(
    signals.spoofedBrands.some((b) => b.includes("TCS")),
    "must flag TCS claimed via free gmail"
  );
  assert.ok(signals.scamTactics.includes("Brand spoofing or domain mismatch"));
  assert.ok(signals.scamTactics.includes("Shortened URL obfuscating destination"));
  assert.ok(
    signals.scamTactics.includes("Premature sensitive KYC / ID document request")
  );
});
