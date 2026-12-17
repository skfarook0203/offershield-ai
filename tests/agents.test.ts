import test from "node:test";
import assert from "node:assert/strict";
import {
  observeScan,
  recallObservations,
  recordUserFeedback,
  resetObservationStore,
} from "../lib/server/observation-store.ts";
import { extractSearchTarget } from "../lib/server/web-intel.ts";
import { extractSignals } from "../lib/signals.ts";

test.afterEach(() => {
  resetObservationStore();
});

test("extractSignals does not flag negated fee statements as upfront fee traps", () => {
  const cleanInvite =
    "Hi Aarav, invite from careers@razorpay.com. There is no registration fee or deposit at any stage.";
  const signals = extractSignals(cleanInvite);
  assert.ok(
    !signals.scamTactics.includes("Upfront fee or paid-training internship trap")
  );
});

test("extractSearchTarget resolves corporate domains and ignores free/group hosts", () => {
  const text = "Join WhatsApp https://chat.whatsapp.com/ABC and email careers@razorpay.com";
  const signals = extractSignals(text);
  const target = extractSearchTarget(text, signals);
  assert.equal(target.domain, "razorpay.com");
});

test("observation learning store recalls seeded intelligence and learns from scans & feedback", () => {
  resetObservationStore();
  const seeded = recallObservations("corizo.work", "corizo.work", []);
  assert.ok(seeded.historicalScans >= 5);
  assert.ok((seeded.learnedAvgRisk ?? 0) >= 80);

  observeScan({
    queryTarget: "newscam.example",
    domain: "newscam.example",
    tactics: ["WhatsApp-group onboarding funnel"],
    riskScore: 88,
    webWarningCount: 2,
  });

  const afterScan = recallObservations("newscam.example", "newscam.example", [
    "WhatsApp-group onboarding funnel",
  ]);
  assert.equal(afterScan.historicalScans, 1);
  assert.equal(afterScan.learnedAvgRisk, 88);

  const afterFeedback = recordUserFeedback({
    matchedKey: "newscam.example",
    label: "scam",
    riskScore: 88,
  });
  assert.equal(afterFeedback.scamFeedbackCount, 1);
});

test("observation learning store merges client observation hints across cold starts", () => {
  resetObservationStore();
  const recalled = recallObservations("freshbrand.in", "freshbrand.in", [], [
    { matchedKey: "freshbrand.in", riskScore: 84, feedbackLabel: "scam" },
  ]);
  assert.equal(recalled.historicalScans, 1);
  assert.equal(recalled.learnedAvgRisk, 84);
  assert.equal(recalled.scamFeedbackCount, 1);
});
