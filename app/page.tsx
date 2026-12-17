"use client";

import { useState, useSyncExternalStore } from "react";
import {
  AlertTriangle,
  ArrowLeftRight,
  AtSign,
  Brain,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileText,
  FileWarning,
  Globe,
  IndianRupee,
  Link2,
  Loader2,
  Mail,
  Phone,
  PhoneCall,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  Wallet,
  Zap,
} from "lucide-react";
import type { ExtractedSignals } from "../lib/signals";
import type {
  FeedbackLabel,
  LearningContext,
} from "../lib/server/observation-store";
import type { WebIntelReport } from "../lib/server/web-intel";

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
  signals?: ExtractedSignals;
  webIntel?: WebIntelReport;
  learningContext?: LearningContext;
  latencyMs: number;
}

interface ScanHistoryItem {
  id: string;
  createdAt: string;
  channel: Channel;
  snippet: string;
  fullText: string;
  feedbackLabel?: FeedbackLabel;
  response: AnalyzeResponse;
}

interface DemoPreset {
  id: string;
  label: string;
  channel: Channel;
  text: string;
}

const MAX_MESSAGE_CHARS = 20_000;
const HISTORY_STORAGE_KEY = "offershield_recent_scans_v1";
const MAX_HISTORY_ITEMS = 5;
const EMPTY_HISTORY: ScanHistoryItem[] = [];

const historyListeners = new Set<() => void>();
let cachedHistoryRaw: string | null = null;
let cachedHistoryParsed: ScanHistoryItem[] = EMPTY_HISTORY;

function notifyHistoryChange() {
  for (const listener of historyListeners) listener();
}

function subscribeHistory(listener: () => void) {
  historyListeners.add(listener);
  if (typeof window === "undefined") {
    return () => {
      historyListeners.delete(listener);
    };
  }
  const onStorage = (event: StorageEvent) => {
    if (event.key === HISTORY_STORAGE_KEY) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    historyListeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

function getHistorySnapshot(): ScanHistoryItem[] {
  if (typeof window === "undefined") return EMPTY_HISTORY;
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    if (raw === cachedHistoryRaw) return cachedHistoryParsed;
    cachedHistoryRaw = raw;
    if (!raw) {
      cachedHistoryParsed = EMPTY_HISTORY;
      return cachedHistoryParsed;
    }
    const parsed = JSON.parse(raw) as unknown;
    cachedHistoryParsed = Array.isArray(parsed)
      ? (parsed.slice(0, MAX_HISTORY_ITEMS) as ScanHistoryItem[])
      : EMPTY_HISTORY;
    return cachedHistoryParsed;
  } catch {
    return EMPTY_HISTORY;
  }
}

function getServerHistorySnapshot(): ScanHistoryItem[] {
  return EMPTY_HISTORY;
}

function buildHistoryItem(
  channel: Channel,
  targetText: string,
  data: AnalyzeResponse
): ScanHistoryItem {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: new Date().toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    }),
    channel,
    snippet: targetText.trim().slice(0, 90),
    fullText: targetText,
    response: data,
  };
}

function updateHistoryFeedback(matchedKey: string, label: FeedbackLabel) {
  if (typeof window === "undefined") return;
  const current = getHistorySnapshot();
  let changed = false;
  const next = current.map((item) => {
    if (item.response.learningContext?.matchedKey === matchedKey) {
      changed = true;
      return { ...item, feedbackLabel: label };
    }
    return item;
  });
  if (!changed) return;
  try {
    const serialized = JSON.stringify(next);
    window.localStorage.setItem(HISTORY_STORAGE_KEY, serialized);
    cachedHistoryRaw = serialized;
    cachedHistoryParsed = next;
    notifyHistoryChange();
  } catch {
    // Ignore storage quota issues.
  }
}

function saveHistoryEntry(entry: ScanHistoryItem) {
  const current = getHistorySnapshot();
  const next = [
    entry,
    ...current.filter((item) => item.fullText !== entry.fullText),
  ].slice(0, MAX_HISTORY_ITEMS);
  try {
    const serialized = JSON.stringify(next);
    window.localStorage.setItem(HISTORY_STORAGE_KEY, serialized);
    cachedHistoryRaw = serialized;
    cachedHistoryParsed = next;
    notifyHistoryChange();
  } catch {
    // Ignore storage quota issues
  }
}

function clearStoredHistory() {
  try {
    window.localStorage.removeItem(HISTORY_STORAGE_KEY);
    cachedHistoryRaw = null;
    cachedHistoryParsed = EMPTY_HISTORY;
    notifyHistoryChange();
  } catch {
    // Ignore storage errors
  }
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
  {
    id: "demo-4",
    label: "Demo 4: Brand Spoof & KYC Trap",
    channel: "WhatsApp / Telegram",
    text: `Dear Candidate,

Congratulations! You are shortlisted for the Infosys Springboard Cloud Internship (Remote, Stipend ₹22,000/month).

Only 4 slots left! To unlock your onboarding portal and ISO certificate, pay a refundable verification charge of ₹799 via UPI to hr.infosys.desk@ybl or fill https://bit.ly/infosys-onboard-kyc and send your Aadhaar + PAN photo on WhatsApp (+91 9876543210) before 6 PM today.`,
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

function formatSafetyReport(
  analysis: AnalyzeResponse,
  channel: Channel
): string {
  const { result, latencyMs } = analysis;
  const redFlagsText = result.redFlags.length
    ? result.redFlags
        .map((f) => `- [${f.severity.toUpperCase()}] ${f.title}: ${f.detail}`)
        .join("\n")
    : "- None detected";
  const greenFlagsText = result.greenFlags.length
    ? result.greenFlags.map((g) => `- ${g}`).join("\n")
    : "- None identified";
  const nextStepsText = result.nextSteps.length
    ? result.nextSteps.map((s) => `- [ ] ${s}`).join("\n")
    : "- Verify directly via the official company careers page";

  return [
    "OfferShield AI — Offer Safety Report",
    `Channel: ${channel}`,
    `Risk Score: ${result.riskScore}/100`,
    `Verdict: ${result.verdict}`,
    "",
    `Summary: ${result.summary}`,
    "",
    "Detected Red Flags:",
    redFlagsText,
    "",
    "Legitimacy Signals:",
    greenFlagsText,
    "",
    "Recommended Next Steps:",
    nextStepsText,
    "",
    `Analyzed via Adaption in ${latencyMs}ms`,
  ].join("\n");
}

function hasAnySignals(signals?: ExtractedSignals): boolean {
  if (!signals) return false;
  return (
    signals.upiIds.length > 0 ||
    signals.emails.length > 0 ||
    signals.telegramHandles.length > 0 ||
    (signals.whatsappGroups?.length ?? 0) > 0 ||
    (signals.formLinks?.length ?? 0) > 0 ||
    (signals.shortLinks?.length ?? 0) > 0 ||
    (signals.phoneNumbers?.length ?? 0) > 0 ||
    (signals.spoofedBrands?.length ?? 0) > 0 ||
    signals.urls.length > 0 ||
    signals.feeMentions.length > 0 ||
    (signals.scamTactics?.length ?? 0) > 0
  );
}

export default function Home() {
  const [channel, setChannel] = useState<Channel>("WhatsApp / Telegram");
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorRef, setErrorRef] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<AnalyzeResponse | null>(null);
  const [checkedSteps, setCheckedSteps] = useState<Record<number, boolean>>({});
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [copiedReport, setCopiedReport] = useState(false);
  const [feedbackSent, setFeedbackSent] = useState<string | null>(null);
  const [feedbackLoading, setFeedbackLoading] = useState(false);
  const [compareMode, setCompareMode] = useState(false);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const history = useSyncExternalStore(
    subscribeHistory,
    getHistorySnapshot,
    getServerHistorySnapshot
  );

  async function runAnalysis(targetText: string, targetChannel: Channel) {
    if (!targetText.trim() || loading) return;

    setLoading(true);
    setError(null);
    setErrorRef(null);
    setCopiedEmail(false);
    setCopiedReport(false);
    setFeedbackSent(null);
    setCheckedSteps({});

    const priorObservations = getHistorySnapshot()
      .filter((item) => item.response.learningContext?.matchedKey)
      .slice(0, 10)
      .map((item) => ({
        matchedKey: item.response.learningContext!.matchedKey,
        riskScore: item.response.result.riskScore,
        ...(item.feedbackLabel ? { feedbackLabel: item.feedbackLabel } : {}),
      }));

    try {
      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: targetText,
          channel: targetChannel,
          priorObservations,
        }),
      });

      // A proxy or platform error page may not be JSON: never render raw HTML.
      const payload: unknown = await response.json().catch(() => null);

      if (!response.ok) {
        const errBody = payload as {
          error?: unknown;
          requestId?: unknown;
        } | null;
        setErrorRef(
          typeof errBody?.requestId === "string" ? errBody.requestId : null
        );
        throw new Error(
          typeof errBody?.error === "string" && errBody.error
            ? errBody.error
            : "Failed to analyze the message."
        );
      }

      const data = payload as AnalyzeResponse;
      setAnalysis(data);
      saveHistoryEntry(buildHistoryItem(targetChannel, targetText, data));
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

  function handleClearInput() {
    setText("");
    setError(null);
    setErrorRef(null);
    setAnalysis(null);
    setCheckedSteps({});
    setCopiedEmail(false);
    setCopiedReport(false);
    setFeedbackSent(null);
  }

  function handleRestoreScan(item: ScanHistoryItem) {
    setChannel(item.channel);
    setText(item.fullText);
    setError(null);
    setErrorRef(null);
    setCheckedSteps({});
    setCopiedEmail(false);
    setCopiedReport(false);
    setFeedbackSent(null);
    setAnalysis(item.response);
  }

  async function handleSubmitFeedback(label: "scam" | "legitimate" | "accurate") {
    if (!analysis?.learningContext || feedbackLoading) return;
    setFeedbackLoading(true);
    try {
      const response = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          matchedKey: analysis.learningContext.matchedKey,
          label,
          riskScore: analysis.result.riskScore,
        }),
      });
      if (!response.ok) return;
      const data = (await response.json()) as {
        learningContext?: LearningContext;
      };
      if (data.learningContext) {
        updateHistoryFeedback(analysis.learningContext.matchedKey, label);
        setAnalysis((prev) =>
          prev ? { ...prev, learningContext: data.learningContext } : prev
        );
        setFeedbackSent(label);
      }
    } catch {
      // Non-fatal feedback error
    } finally {
      setFeedbackLoading(false);
    }
  }

  async function handleCopyEmail() {
    const email = analysis?.result.verificationEmail;
    if (!email) return;

    try {
      await navigator.clipboard.writeText(email);
      setCopiedEmail(true);
      setTimeout(() => setCopiedEmail(false), 2000);
    } catch {
      setCopiedEmail(false);
    }
  }

  async function handleCopyReport() {
    if (!analysis) return;

    try {
      await navigator.clipboard.writeText(
        formatSafetyReport(analysis, channel)
      );
      setCopiedReport(true);
      setTimeout(() => setCopiedReport(false), 2000);
    } catch {
      setCopiedReport(false);
    }
  }

  function handleDownloadReport() {
    if (!analysis) return;
    const content = formatSafetyReport(analysis, channel);
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `offershield-report-${Math.round(analysis.result.riskScore)}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  function toggleCompareSelection(id: string) {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 2) return [prev[1], id];
      return [...prev, id];
    });
  }

  function toggleStep(index: number) {
    setCheckedSteps((prev) => ({ ...prev, [index]: !prev[index] }));
  }

  const clampedScore = analysis
    ? Math.max(0, Math.min(100, Math.round(analysis.result.riskScore ?? 0)))
    : 0;
  const riskTheme = getRiskTheme(clampedScore);
  const overLimit = text.length > MAX_MESSAGE_CHARS;

  return (
    <div className="min-h-screen overflow-x-hidden bg-slate-950 text-slate-100 selection:bg-emerald-500/30 selection:text-emerald-200">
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
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
            <span>Powered by Adaption AI • Built with OxCode</span>
          </div>
        </header>

        {/* Input Card */}
        <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 shadow-xl shadow-black/30 sm:p-6">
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
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                e.preventDefault();
                if (!overLimit) void runAnalysis(text, channel);
              }
            }}
            placeholder="Paste the WhatsApp/Telegram message, LinkedIn DM, or internship offer letter here..."
            className="w-full resize-y rounded-xl border border-slate-800 bg-slate-950/90 p-4 text-sm leading-relaxed text-slate-100 placeholder:text-slate-500 focus:border-emerald-500/60 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
          />

          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span>Tip: Press Ctrl+Enter (or ⌘+Enter) to scan</span>
            <div className="flex items-center gap-3">
              <span className={overLimit ? "font-semibold text-rose-400" : ""}>
                {text.length.toLocaleString()} /{" "}
                {MAX_MESSAGE_CHARS.toLocaleString()} chars
              </span>
              {(text || analysis) && (
                <button
                  type="button"
                  onClick={handleClearInput}
                  disabled={loading}
                  className="inline-flex items-center gap-1 text-slate-400 transition hover:text-slate-200 disabled:opacity-50"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Clear</span>
                </button>
              )}
            </div>
          </div>

          {/* Demo Buttons & Scan CTA */}
          <div className="mt-4 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap gap-2">
              {DEMO_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  disabled={loading}
                  onClick={() => handleDemoClick(preset)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-800/70 px-3 py-1.5 text-left text-xs font-medium text-slate-200 transition hover:border-slate-600 hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Zap className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                  <span>{preset.label}</span>
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={loading || !text.trim() || overLimit}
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

        {/* Recent Scans (Client-side only) */}
        {history.length > 0 && (
          <section className="mt-5 rounded-2xl border border-slate-800/80 bg-slate-900/40 p-4">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                <Clock className="h-3.5 w-3.5 text-slate-400" />
                <span>Recent Local Scans</span>
              </div>
              <div className="flex items-center gap-3">
                {history.length >= 2 && (
                  <button
                    type="button"
                    onClick={() => {
                      setCompareMode((prev) => {
                        const next = !prev;
                        if (next && compareIds.length === 0) {
                          setCompareIds(history.slice(0, 2).map((h) => h.id));
                        }
                        return next;
                      });
                    }}
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium transition ${
                      compareMode
                        ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300"
                        : "border-slate-700 bg-slate-950/60 text-slate-300 hover:border-slate-600"
                    }`}
                  >
                    <ArrowLeftRight className="h-3 w-3" />
                    <span>{compareMode ? "Close Compare" : "Compare Offers"}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    clearStoredHistory();
                    setCompareMode(false);
                    setCompareIds([]);
                  }}
                  className="inline-flex items-center gap-1 text-xs text-slate-500 transition hover:text-slate-300"
                >
                  <Trash2 className="h-3 w-3" />
                  <span>Clear</span>
                </button>
              </div>
            </div>
            {compareMode && (
              <p className="mb-2 text-[11px] text-slate-400">
                Select any 2 scanned offers below to compare risk scores, red flags, and safety signals side-by-side.
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              {history.map((item) => {
                const score = item.response.result.riskScore;
                const selectedForCompare =
                  compareMode && compareIds.includes(item.id);
                const badgeClass =
                  score >= 70
                    ? "border-rose-500/30 bg-rose-500/10 text-rose-300"
                    : score >= 35
                      ? "border-amber-500/30 bg-amber-500/10 text-amber-300"
                      : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300";
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() =>
                      compareMode
                        ? toggleCompareSelection(item.id)
                        : handleRestoreScan(item)
                    }
                    className={`inline-flex max-w-full items-center gap-2 rounded-lg border px-3 py-1.5 text-xs transition ${
                      selectedForCompare
                        ? "border-emerald-500 bg-emerald-500/10 text-white"
                        : "border-slate-800 bg-slate-950/70 text-slate-300 hover:border-slate-700 hover:bg-slate-900"
                    }`}
                  >
                    <span
                      className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${badgeClass}`}
                    >
                      {score}
                    </span>
                    <span className="truncate max-w-[200px] sm:max-w-[260px]">
                      {item.snippet}
                    </span>
                    <span className="shrink-0 text-[10px] text-slate-500">
                      {item.createdAt}
                    </span>
                  </button>
                );
              })}
            </div>

            {compareMode && compareIds.length === 2 && (() => {
              const first = history.find((h) => h.id === compareIds[0]);
              const second = history.find((h) => h.id === compareIds[1]);
              if (!first || !second) return null;
              const safer =
                first.response.result.riskScore <=
                second.response.result.riskScore
                  ? first
                  : second;
              return (
                <div className="mt-4 rounded-xl border border-slate-800 bg-slate-950/80 p-4">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                      Side-by-Side Offer Comparison
                    </span>
                    <span className="text-[11px] text-slate-400">
                      Lower risk score:{" "}
                      <strong className="text-emerald-300">
                        {safer.response.result.verdict} (
                        {safer.response.result.riskScore}/100)
                      </strong>
                    </span>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {[first, second].map((entry) => {
                      const theme = getRiskTheme(
                        entry.response.result.riskScore
                      );
                      return (
                        <div
                          key={`cmp-${entry.id}`}
                          className="rounded-xl border border-slate-800 bg-slate-900/70 p-3 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate font-semibold text-white">
                              {entry.response.result.verdict}
                            </span>
                            <span
                              className={`shrink-0 font-bold tabular-nums ${theme.scoreText}`}
                            >
                              {entry.response.result.riskScore}/100
                            </span>
                          </div>
                          <p className="mt-1 line-clamp-2 text-[11px] text-slate-400">
                            {entry.snippet}
                          </p>
                          <div className="mt-2.5 flex flex-wrap gap-2 text-[11px]">
                            <span className="rounded bg-rose-500/10 px-2 py-0.5 text-rose-300">
                              {entry.response.result.redFlags.length} Red Flags
                            </span>
                            <span className="rounded bg-emerald-500/10 px-2 py-0.5 text-emerald-300">
                              {entry.response.result.greenFlags.length} Green Signals
                            </span>
                            <span className="rounded bg-slate-800 px-2 py-0.5 text-slate-300">
                              {entry.channel}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}
          </section>
        )}

        {/* Error Alert */}
        {error && (
          <div className="mt-6 flex items-start gap-3 rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
            <div className="min-w-0">
              <p className="font-semibold text-rose-300">Scan Failed</p>
              <p className="mt-0.5 break-words text-rose-200/90">{error}</p>
              {errorRef && (
                <p className="mt-1 font-mono text-[11px] text-rose-300/70 break-all">
                  Reference: {errorRef}
                </p>
              )}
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
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${riskTheme.badge}`}
                    >
                      <ShieldAlert className="h-3.5 w-3.5" />
                      {riskTheme.label}
                    </span>
                    <h2 className="break-words text-xl font-bold text-white">
                      {analysis.result.verdict}
                    </h2>
                  </div>
                  <p className="break-words text-sm leading-relaxed text-slate-300">
                    {analysis.result.summary}
                  </p>
                </div>

                <div className="flex shrink-0 items-center justify-between gap-4 sm:block sm:text-right">
                  <div>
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
                  <div className="flex flex-wrap items-center gap-2 sm:mt-2">
                    <button
                      type="button"
                      onClick={() => void handleCopyReport()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/90 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-slate-600 hover:bg-slate-800"
                    >
                      {copiedReport ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                          <span className="text-emerald-300">Report Copied!</span>
                        </>
                      ) : (
                        <>
                          <FileText className="h-3.5 w-3.5" />
                          <span>Copy Report</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadReport}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/90 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-emerald-500/50 hover:bg-slate-800"
                    >
                      <Download className="h-3.5 w-3.5 text-emerald-400" />
                      <span>Download .txt</span>
                    </button>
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

            {/* Extracted Identifiers & Payment Cues */}
            {hasAnySignals(analysis.signals) && analysis.signals && (
              <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
                <h3 className="mb-3 text-sm font-semibold uppercase tracking-wider text-slate-400">
                  Extracted Identifiers &amp; Cues
                </h3>
                <div className="flex flex-wrap gap-2">
                  {analysis.signals.scamTactics?.map((tactic) => (
                    <span
                      key={`tactic-${tactic}`}
                      className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-xs font-medium text-rose-200 break-words"
                    >
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-rose-400" />
                      <span>{tactic}</span>
                    </span>
                  ))}
                  {analysis.signals.spoofedBrands?.map((spoof) => (
                    <span
                      key={`spoof-${spoof}`}
                      className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/15 px-2.5 py-1 text-xs font-medium text-rose-200 break-words"
                    >
                      <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-rose-400" />
                      <span>Domain Mismatch: {spoof}</span>
                    </span>
                  ))}
                  {analysis.signals.shortLinks?.map((shortUrl) => (
                    <span
                      key={`short-${shortUrl}`}
                      className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-xs text-amber-200 break-all"
                    >
                      <Link2 className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                      <span>Shortened URL: {shortUrl}</span>
                    </span>
                  ))}
                  {analysis.signals.phoneNumbers?.map((phone) => (
                    <span
                      key={`phone-${phone}`}
                      className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-xs text-amber-200 break-all"
                    >
                      <Phone className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                      <span>Phone: {phone}</span>
                    </span>
                  ))}
                  {analysis.signals.upiIds.map((upi) => (
                    <span
                      key={`upi-${upi}`}
                      className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-xs text-rose-200 break-all"
                    >
                      <Wallet className="h-3.5 w-3.5 shrink-0 text-rose-400" />
                      <span>UPI: {upi}</span>
                    </span>
                  ))}
                  {analysis.signals.whatsappGroups?.map((wa) => (
                    <span
                      key={`wa-${wa}`}
                      className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-xs text-amber-200 break-all"
                    >
                      <Link2 className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                      <span>WhatsApp Group: {wa}</span>
                    </span>
                  ))}
                  {analysis.signals.formLinks?.map((formUrl) => (
                    <span
                      key={`form-${formUrl}`}
                      className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-xs text-amber-200 break-all"
                    >
                      <Link2 className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                      <span>Form: {formUrl}</span>
                    </span>
                  ))}
                  {analysis.signals.feeMentions.map((fee) => (
                    <span
                      key={`fee-${fee}`}
                      className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-xs text-amber-200 break-words"
                    >
                      <IndianRupee className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                      <span>Amount: {fee}</span>
                    </span>
                  ))}
                  {analysis.signals.telegramHandles.map((handle) => (
                    <span
                      key={`tg-${handle}`}
                      className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-xs text-amber-200 break-all"
                    >
                      <AtSign className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                      <span>Telegram: {handle}</span>
                    </span>
                  ))}
                  {analysis.signals.emails.map((email) => (
                    <span
                      key={`email-${email}`}
                      className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950/80 px-2.5 py-1 text-xs text-slate-200 break-all"
                    >
                      <Mail className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                      <span>Email: {email}</span>
                    </span>
                  ))}
                  {analysis.signals.urls.map((url) => (
                    <span
                      key={`url-${url}`}
                      className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950/80 px-2.5 py-1 text-xs text-slate-300 break-all"
                    >
                      <Link2 className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span>{url}</span>
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Background Web Intelligence & Observation Learning Agents */}
            {(analysis.webIntel || analysis.learningContext) && (
              <div className="grid gap-6 md:grid-cols-2">
                {/* Web Search & Public Feedback Agent */}
                {analysis.webIntel && (
                  <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Globe className="h-5 w-5 text-emerald-400" />
                        <h3 className="text-base font-semibold text-white">
                          Public Web &amp; Feedback Intel
                        </h3>
                      </div>
                      {analysis.webIntel.domainHasMx !== null && (
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                            analysis.webIntel.domainHasMx
                              ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                              : "border-rose-500/40 bg-rose-500/10 text-rose-300"
                          }`}
                        >
                          {analysis.webIntel.domainHasMx
                            ? "DNS MX Verified"
                            : "No DNS MX"}
                        </span>
                      )}
                    </div>

                    <p className="mb-3 break-words text-xs leading-relaxed text-slate-300">
                      {analysis.webIntel.publicFeedbackSummary}
                    </p>

                    {analysis.webIntel.findings.length > 0 ? (
                      <ul className="space-y-2">
                        {analysis.webIntel.findings.map((finding, idx) => {
                          const sentimentBorder =
                            finding.sentiment === "warning"
                              ? "border-rose-500/30 bg-rose-500/5"
                              : finding.sentiment === "positive"
                                ? "border-emerald-500/30 bg-emerald-500/5"
                                : "border-slate-800 bg-slate-950/60";
                          return (
                            <li
                              key={`${finding.url}-${idx}`}
                              className={`rounded-xl border p-3 text-xs ${sentimentBorder}`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <span className="break-words font-semibold text-slate-200">
                                  {finding.title}
                                </span>
                                <span className="shrink-0 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] uppercase text-slate-400">
                                  {finding.source}
                                </span>
                              </div>
                              <p className="mt-1 break-words text-slate-400">
                                {finding.snippet}
                              </p>
                              {finding.url.startsWith("https://") && (
                                <a
                                  href={finding.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="mt-1.5 inline-flex items-center gap-1 text-[11px] text-emerald-400 hover:underline"
                                >
                                  <span>View public source</span>
                                  <ExternalLink className="h-3 w-3" />
                                </a>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    ) : (
                      <p className="rounded-xl border border-slate-800/80 bg-slate-950/50 p-3 text-xs text-slate-400">
                        No external scam threads returned for this target; rely on the domain &amp; red-flag checks.
                      </p>
                    )}

                    {analysis.webIntel.verificationLinks && (
                      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-800/80 pt-3">
                        <span className="flex items-center gap-1 text-[11px] font-medium text-slate-400">
                          <Search className="h-3 w-3 text-emerald-400" />
                          Verify manually:
                        </span>
                        <a
                          href={analysis.webIntel.verificationLinks.redditSearchUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950/80 px-2 py-1 text-[11px] text-slate-200 transition hover:border-emerald-500/40 hover:text-emerald-300"
                        >
                          <span>Reddit Threads</span>
                          <ExternalLink className="h-2.5 w-2.5" />
                        </a>
                        <a
                          href={analysis.webIntel.verificationLinks.googleScamSearchUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950/80 px-2 py-1 text-[11px] text-slate-200 transition hover:border-emerald-500/40 hover:text-emerald-300"
                        >
                          <span>Google Scam Check</span>
                          <ExternalLink className="h-2.5 w-2.5" />
                        </a>
                        {analysis.webIntel.verificationLinks.officialDomainUrl && (
                          <a
                            href={analysis.webIntel.verificationLinks.officialDomainUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950/80 px-2 py-1 text-[11px] text-slate-200 transition hover:border-emerald-500/40 hover:text-emerald-300"
                          >
                            <span>Domain Site</span>
                            <ExternalLink className="h-2.5 w-2.5" />
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Observation-Based Learning Agent */}
                {analysis.learningContext && (
                  <div className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
                    <div>
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Brain className="h-5 w-5 text-amber-400" />
                          <h3 className="text-base font-semibold text-white">
                            Observation Learning Agent
                          </h3>
                        </div>
                        <span className="rounded-full border border-slate-700 bg-slate-950 px-2.5 py-0.5 text-[11px] text-slate-300">
                          {analysis.learningContext.totalCorpusPatterns} learned patterns
                        </span>
                      </div>

                      <p className="mb-3 break-words text-xs leading-relaxed text-slate-300">
                        {analysis.learningContext.summary}
                      </p>

                      <div className="grid grid-cols-2 gap-2.5 text-xs">
                        <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
                          <div className="text-[11px] text-slate-400">
                            Historical Scans
                          </div>
                          <div className="mt-0.5 text-lg font-bold text-white tabular-nums">
                            {analysis.learningContext.historicalScans}
                          </div>
                        </div>
                        <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
                          <div className="text-[11px] text-slate-400">
                            Tactic Matches
                          </div>
                          <div className="mt-0.5 text-lg font-bold text-white tabular-nums">
                            {analysis.learningContext.matchingTacticMatches}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 border-t border-slate-800/80 pt-3">
                      <p className="mb-2 text-xs font-medium text-slate-400">
                        Teach the Learning Agent — was this assessment accurate?
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={feedbackLoading}
                          onClick={() => void handleSubmitFeedback("accurate")}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                            feedbackSent === "accurate"
                              ? "border-emerald-500/50 bg-emerald-500/20 text-emerald-300"
                              : "border-slate-700 bg-slate-800 text-slate-200 hover:border-slate-600"
                          }`}
                        >
                          <ThumbsUp className="h-3.5 w-3.5" />
                          <span>
                            {feedbackSent === "accurate"
                              ? "Learned!"
                              : "Accurate"}
                          </span>
                        </button>
                        <button
                          type="button"
                          disabled={feedbackLoading}
                          onClick={() => void handleSubmitFeedback("scam")}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                            feedbackSent === "scam"
                              ? "border-rose-500/50 bg-rose-500/20 text-rose-300"
                              : "border-slate-700 bg-slate-800 text-slate-200 hover:border-rose-500/40"
                          }`}
                        >
                          <ThumbsDown className="h-3.5 w-3.5 text-rose-400" />
                          <span>
                            {feedbackSent === "scam"
                              ? "Marked Scam!"
                              : "Report Scam"}
                          </span>
                        </button>
                        <button
                          type="button"
                          disabled={feedbackLoading}
                          onClick={() =>
                            void handleSubmitFeedback("legitimate")
                          }
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                            feedbackSent === "legitimate"
                              ? "border-emerald-500/50 bg-emerald-500/20 text-emerald-300"
                              : "border-slate-700 bg-slate-800 text-slate-200 hover:border-emerald-500/40"
                          }`}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                          <span>
                            {feedbackSent === "legitimate"
                              ? "Marked Legit!"
                              : "Confirm Legitimate"}
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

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
                            <span className="break-words text-sm font-semibold text-slate-100">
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
                          <p className="mt-1.5 break-words text-xs leading-relaxed text-slate-400">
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
                        <span className="break-words">{signal}</span>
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
                          className={`break-words ${
                            isChecked
                              ? "text-slate-500 line-through"
                              : "text-slate-200"
                          }`}
                        >
                          {step}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>

            {/* Official India Scam Reporting Resources (shown for medium/high risk) */}
            {clampedScore >= 50 && (
              <div className="rounded-2xl border border-rose-500/30 bg-rose-500/5 p-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-2.5">
                    <PhoneCall className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
                    <div>
                      <h3 className="text-sm font-semibold text-white">
                        Report This Scam in India
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-400">
                        Already paid money or shared Aadhaar/PAN? Call{" "}
                        <strong className="text-rose-300">1930</strong>{" "}
                        immediately and report on official portals:
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <a
                      href="https://cybercrime.gov.in"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 text-xs font-medium text-rose-200 transition hover:bg-rose-500/25"
                    >
                      <span>cybercrime.gov.in</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                    <a
                      href="https://sancharsaathi.gov.in/sfc/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-slate-600"
                    >
                      <span>Chakshu (Sanchar Saathi)</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>
              </div>
            )}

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
                  {copiedEmail ? (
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

              <pre className="whitespace-pre-wrap break-words rounded-xl border border-slate-800 bg-slate-950/90 p-4 font-sans text-sm leading-relaxed text-slate-300">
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
