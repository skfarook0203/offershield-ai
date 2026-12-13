"use client";

import { useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  FileWarning,
  Loader2,
  Mail,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Zap,
} from "lucide-react";

type Channel = "WhatsApp / Telegram" | "LinkedIn DM" | "Email Offer";

interface RedFlag {
  title: string;
  severity: "high" | "medium";
  detail: string;
}

interface AnalysisResult {
  riskScore: number;
  verdict: string;
  summary: string;
  redFlags: RedFlag[];
  greenFlags: string[];
  nextSteps: string[];
  verificationEmail: string;
}

interface AnalyzeResponse {
  result: AnalysisResult;
  latencyMs: number;
  model?: string;
}

interface DemoPreset {
  id: string;
  label: string;
  channel: Channel;
  text: string;
}

const CHANNELS: Channel[] = [
  "WhatsApp / Telegram",
  "LinkedIn DM",
  "Email Offer",
];

const DEMO_PRESETS: DemoPreset[] = [
  {
    id: "demo-1",
    label: "Demo 1: ₹1,499 Internship Fee Scam",
    channel: "WhatsApp / Telegram",
    text: `🎉 CONGRATULATIONS! You have been shortlisted & SELECTED for the Software Development Internship (Remote, Stipend ₹25,000/month) at TCS-Digital-Careers India!

Your resume scored 94% in our HR screening. To confirm your seat and generate your Offer Letter & ISO Internship Certificate, please pay a one-time refundable security & portal registration fee of ₹1,499 via UPI (hr-onboarding@ybl) within the next 2 hours.

Send the payment screenshot + Aadhaar & PAN copy on WhatsApp immediately so we don't allot your slot to the next candidate!`,
  },
  {
    id: "demo-2",
    label: "Demo 2: Telegram Task Scam",
    channel: "WhatsApp / Telegram",
    text: `Hi! I am Priya from DigitalBoost Media HR. We are hiring part-time online reviewers. Earn ₹3,500 to ₹5,000 per day from home just by rating hotels on Google Maps and liking YouTube videos!

No experience needed. First 3 trial tasks are paid ₹150 each instantly to your UPI. Join our Telegram VIP Merchant Task Group (@boost_tasks_vip) to unlock daily prepaid tasks with 30% guaranteed commission returns.`,
  },
  {
    id: "demo-3",
    label: "Demo 3: Legitimate Startup Offer",
    channel: "Email Offer",
    text: `Hi Aarav,

Thanks for applying to the Frontend Engineering Intern role at Razorpay (careers@razorpay.com). Our engineering team reviewed your GitHub portfolio and especially liked your React TypeScript project.

We would like to invite you for a 45-minute technical interview with our Staff Engineer this Thursday at 4:00 PM IST via Google Meet. There is no registration fee or deposit at any stage of our hiring process. Please reply to this email or pick a slot on our official Greenhouse calendar link: https://boards.greenhouse.io/razorpay.

Best regards,
Ananya Sharma
University Recruiting, Razorpay`,
  },
];

function getRiskTheme(score: number) {
  if (score >= 70) {
    return {
      bannerBg: "bg-rose-500/10 border-rose-500/30",
      badge: "bg-rose-500/20 text-rose-300 border-rose-500/40",
      bar: "bg-rose-500",
      scoreText: "text-rose-400",
      label: "High Risk",
    };
  }
  if (score >= 35) {
    return {
      bannerBg: "bg-amber-500/10 border-amber-500/30",
      badge: "bg-amber-500/20 text-amber-300 border-amber-500/40",
      bar: "bg-amber-500",
      scoreText: "text-amber-400",
      label: "Caution",
    };
  }
  return {
    bannerBg: "bg-emerald-500/10 border-emerald-500/30",
    badge: "bg-emerald-500/20 text-emerald-300 border-emerald-500/40",
    bar: "bg-emerald-500",
    scoreText: "text-emerald-400",
    label: "Low Risk",
  };
}

export default function Home() {
  const [channel, setChannel] = useState<Channel>("WhatsApp / Telegram");
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<AnalyzeResponse | null>(null);
  const [checkedSteps, setCheckedSteps] = useState<Record<number, boolean>>({});
  const [copied, setCopied] = useState(false);

  async function runAnalysis(targetText: string, targetChannel: Channel) {
    if (!targetText.trim() || loading) return;

    setLoading(true);
    setError(null);
    setCopied(false);
    setCheckedSteps({});

    try {
      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: targetText, channel: targetChannel }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Failed to analyze the message.");
      }

      setAnalysis(data as AnalyzeResponse);
    } catch (err) {
      setAnalysis(null);
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong while scanning the offer."
      );
    } finally {
      setLoading(false);
    }
  }

  function handleDemoClick(preset: DemoPreset) {
    setChannel(preset.channel);
    setText(preset.text);
    void runAnalysis(preset.text, preset.channel);
  }

  async function handleCopyEmail() {
    const email = analysis?.result.verificationEmail;
    if (!email) return;

    try {
      await navigator.clipboard.writeText(email);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  function toggleStep(index: number) {
    setCheckedSteps((prev) => ({ ...prev, [index]: !prev[index] }));
  }

  const clampedScore = analysis
    ? Math.max(0, Math.min(100, Math.round(analysis.result.riskScore ?? 0)))
    : 0;
  const riskTheme = getRiskTheme(clampedScore);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 selection:bg-emerald-500/30 selection:text-emerald-200">
      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Header */}
        <header className="mb-8 flex flex-col gap-4 border-b border-slate-800/80 pb-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
                OfferShield AI
              </h1>
              <p className="mt-1 text-sm text-slate-400">
                Verify internship &amp; job offers before paying fees or sharing
                IDs
              </p>
            </div>
          </div>

          <div className="inline-flex w-fit items-center gap-2 rounded-full border border-slate-800 bg-slate-900/90 px-3.5 py-1.5 text-xs font-medium text-slate-300">
            <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
            <span>Powered by Adaption AI • Built with OxCode</span>
          </div>
        </header>

        {/* Input Card */}
        <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 shadow-xl shadow-black/30 sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Source Channel
            </span>
            <div className="flex flex-wrap gap-2">
              {CHANNELS.map((item) => {
                const active = channel === item;
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setChannel(item)}
                    className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
                      active
                        ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300"
                        : "border-slate-700/80 bg-slate-950/60 text-slate-400 hover:border-slate-600 hover:text-slate-200"
                    }`}
                  >
                    {item}
                  </button>
                );
              })}
            </div>
          </div>

          <label htmlFor="offer-message" className="sr-only">
            Paste job message or offer letter
          </label>
          <textarea
            id="offer-message"
            rows={6}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Paste the WhatsApp/Telegram message, LinkedIn DM, or internship offer letter here..."
            className="w-full resize-y rounded-xl border border-slate-800 bg-slate-950/90 p-4 text-sm leading-relaxed text-slate-100 placeholder:text-slate-500 focus:border-emerald-500/60 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
          />

          {/* Demo Buttons & Scan CTA */}
          <div className="mt-4 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap gap-2">
              {DEMO_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  disabled={loading}
                  onClick={() => handleDemoClick(preset)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-800/70 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-slate-600 hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Zap className="h-3.5 w-3.5 text-amber-400" />
                  <span>{preset.label}</span>
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={loading || !text.trim()}
              onClick={() => void runAnalysis(text, channel)}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Scanning Offer...</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="h-4 w-4" />
                  <span>Scan Offer</span>
                </>
              )}
            </button>
          </div>
        </section>

        {/* Error Alert */}
        {error && (
          <div className="mt-6 flex items-start gap-3 rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
            <div>
              <p className="font-semibold text-rose-300">Scan Failed</p>
              <p className="mt-0.5 text-rose-200/90">{error}</p>
            </div>
          </div>
        )}

        {/* Results Dashboard */}
        {analysis && (
          <section className="mt-8 space-y-6">
            {/* Risk Score + Verdict Banner */}
            <div
              className={`rounded-2xl border p-5 sm:p-6 ${riskTheme.bannerBg}`}
            >
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${riskTheme.badge}`}
                    >
                      <ShieldAlert className="h-3.5 w-3.5" />
                      {riskTheme.label}
                    </span>
                    <h2 className="text-xl font-bold text-white">
                      {analysis.result.verdict}
                    </h2>
                  </div>
                  <p className="text-sm leading-relaxed text-slate-300">
                    {analysis.result.summary}
                  </p>
                </div>

                <div className="shrink-0 text-left sm:text-right">
                  <div className="text-xs font-medium uppercase tracking-wider text-slate-400">
                    Risk Score
                  </div>
                  <div
                    className={`text-3xl font-extrabold tabular-nums ${riskTheme.scoreText}`}
                  >
                    {clampedScore}
                    <span className="text-base font-medium text-slate-500">
                      /100
                    </span>
                  </div>
                </div>
              </div>

              {/* Progress Bar */}
              <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-slate-900/90">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${riskTheme.bar}`}
                  style={{ width: `${clampedScore}%` }}
                />
              </div>
            </div>

            {/* Two-column Grid: Red Flags & Legitimacy Signals */}
            <div className="grid gap-6 md:grid-cols-2">
              {/* Detected Red Flags */}
              <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
                <div className="mb-4 flex items-center gap-2">
                  <FileWarning className="h-5 w-5 text-rose-400" />
                  <h3 className="text-base font-semibold text-white">
                    Detected Red Flags
                  </h3>
                </div>

                {analysis.result.redFlags?.length ? (
                  <ul className="space-y-3">
                    {analysis.result.redFlags.map((flag, idx) => {
                      const isHigh = flag.severity === "high";
                      return (
                        <li
                          key={`${flag.title}-${idx}`}
                          className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-sm font-semibold text-slate-100">
                              {flag.title}
                            </span>
                            <span
                              className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold uppercase ${
                                isHigh
                                  ? "border-rose-500/40 bg-rose-500/15 text-rose-300"
                                  : "border-amber-500/40 bg-amber-500/15 text-amber-300"
                              }`}
                            >
                              {flag.severity}
                            </span>
                          </div>
                          <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                            {flag.detail}
                          </p>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="rounded-xl border border-slate-800/80 bg-slate-950/50 p-4 text-sm text-slate-400">
                    No major scam red flags detected in this message.
                  </p>
                )}
              </div>

              {/* Legitimacy Signals */}
              <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
                <div className="mb-4 flex items-center gap-2">
                  <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                  <h3 className="text-base font-semibold text-white">
                    Legitimacy Signals
                  </h3>
                </div>

                {analysis.result.greenFlags?.length ? (
                  <ul className="space-y-2.5">
                    {analysis.result.greenFlags.map((signal, idx) => (
                      <li
                        key={idx}
                        className="flex items-start gap-2.5 rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3 text-sm text-slate-200"
                      >
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                        <span>{signal}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="rounded-xl border border-slate-800/80 bg-slate-950/50 p-4 text-sm text-slate-400">
                    No verifiable legitimacy signals found in this message.
                  </p>
                )}
              </div>
            </div>

            {/* Recommended Next Steps Checklist */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
              <h3 className="mb-3 text-base font-semibold text-white">
                Recommended Next Steps
              </h3>
              <ul className="space-y-2">
                {analysis.result.nextSteps?.map((step, idx) => {
                  const isChecked = Boolean(checkedSteps[idx]);
                  return (
                    <li key={idx}>
                      <button
                        type="button"
                        onClick={() => toggleStep(idx)}
                        className="flex w-full items-start gap-3 rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-left text-sm transition hover:border-slate-700"
                      >
                        <span
                          className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                            isChecked
                              ? "border-emerald-500 bg-emerald-500 text-slate-950"
                              : "border-slate-600 bg-slate-900"
                          }`}
                        >
                          {isChecked && <Check className="h-3 w-3 stroke-[3]" />}
                        </span>
                        <span
                          className={
                            isChecked
                              ? "text-slate-500 line-through"
                              : "text-slate-200"
                          }
                        >
                          {step}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>

            {/* HR Verification Email Card */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Mail className="h-5 w-5 text-amber-400" />
                  <h3 className="text-base font-semibold text-white">
                    HR Verification Email
                  </h3>
                </div>

                <button
                  type="button"
                  onClick={() => void handleCopyEmail()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-slate-600 hover:bg-slate-700"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      <span className="text-emerald-300">Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copy Email</span>
                    </>
                  )}
                </button>
              </div>

              <pre className="whitespace-pre-wrap rounded-xl border border-slate-800 bg-slate-950/90 p-4 font-sans text-sm leading-relaxed text-slate-300">
                {analysis.result.verificationEmail}
              </pre>
            </div>

            {/* Footer Telemetry Badge */}
            <footer className="flex justify-center pt-2">
              <div className="inline-flex items-center gap-2 rounded-full border border-slate-800 bg-slate-900/80 px-4 py-1.5 text-xs text-slate-400">
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
                <span>Analyzed via Adaption in {analysis.latencyMs}ms</span>
              </div>
            </footer>
          </section>
        )}
      </div>
    </div>
  );
}
