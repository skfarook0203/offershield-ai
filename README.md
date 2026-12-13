# OfferShield AI

**Verify internship & job offers before paying fees or sharing IDs.**

OfferShield AI is a scam-detection web app built for Indian students, fresh graduates, and job seekers who receive internship or job offers over WhatsApp, Telegram, LinkedIn DMs, or email. Paste any suspicious message and get an instant risk assessment, red-flag breakdown, legitimacy signals, actionable next steps, and a ready-to-send HR verification email.

---

## Who It Is For

- **College students & freshers** targeted by fake IT internship "shortlist" messages demanding refundable registration, portal, or ISO certificate fees via UPI.
- **Job seekers** approached with Telegram "prepaid task" scams promising ₹3,500+/day for rating hotels or liking YouTube videos.
- **Placement cells & mentors** who want a fast sanity check before students share Aadhaar/PAN copies or pay deposits.

---

## How It Uses Adaption + OxCode

### Adaption AI (`ADAPTION_BASE_URL` / `/responses`)
- The backend route [`app/api/analyze/route.ts`](app/api/analyze/route.ts) calls Adaption's `/responses` endpoint using `ADAPTION_BASE_URL`, `ADAPTION_API_KEY`, and `ADAPTION_MODEL` (`deepseek-v4-flash` configured in `.env.local`).
- A specialized **Indian Student & Job Scam Investigator** prompt instructs the model to return structured JSON with:
  - `riskScore` (0–100) and `verdict`
  - `summary` (concise 2-sentence assessment)
  - `redFlags` (titled, categorized as `high` or `medium` severity, with explanations)
  - `greenFlags` (verifiable legitimacy signals)
  - `nextSteps` (actionable safety checklist)
  - `verificationEmail` (a ready-to-copy email template to verify the offer with official HR)
- Deterministic artifact extraction (`lib/signals.ts`) flags UPI IDs, email addresses, Telegram handles, WhatsApp groups, Google Forms, URLs, and fee amounts directly in the UI alongside a copyable safety report, local scan history, and official India cybercrime reporting links (`1930` / `cybercrime.gov.in`).
- **Background Web Intelligence Agent (`lib/server/web-intel.ts`)** verifies corporate domain DNS MX records and searches public web/Reddit feedback for scam complaints or corroborating reviews.
- **Observation-Based Learning Agent (`lib/server/observation-store.ts` + `/api/feedback`)** recalls historical scan averages and tactic signatures from past queries and learns from interactive user feedback (`Accurate`, `Report Scam`, `Confirm Legitimate`).
- The UI displays live end-to-end inference latency (`Analyzed via Adaption in [latencyMs]ms`).

### OxCode (`oxcode-ai`)
- **OxCode** (`oxcode-ai@0.12.0`) is configured in this workspace as the AI coding CLI assistant alongside Adaption, supporting rapid development, code verification, and iterative refinement across the Next.js App Router codebase.

---

## Tech Stack

- **Framework:** Next.js 16 (App Router, TypeScript)
- **Styling:** Tailwind CSS v4 (dark-mode `slate-950` UI with `emerald` / `amber` / `rose` status accents)
- **Icons:** `lucide-react`
- **AI Inference:** Adaption AI (`/responses` API)

---

## Security

OfferShield AI handles a paid inference credential, so the boundary is enforced in code and re-checked on every build:

- **Secrets stay server-side.** `ADAPTION_API_KEY` is read only inside `app/api/analyze/route.ts` (Node runtime). No secret uses a `NEXT_PUBLIC_` prefix, so nothing is inlined into the browser bundle. Real values belong in `.env.local` (git-ignored) or the host's environment store; `.env.example` holds placeholders only.
- **Client responses carry no internals.** Errors are fixed, generic strings plus a random `requestId`. Upstream error bodies, the upstream host, env var names, and the configured model name are never returned.
- **Logs are redacted.** `lib/server/log.ts` routes every line through `lib/server/redact.ts`, which strips known env values, `Bearer` tokens, and provider key patterns. Only metadata is logged (status, latency, score, sizes) - never the pasted offer text.
- **Untrusted output is normalized.** `lib/server/normalize.ts` type-checks, length-clamps, and defaults every model field before it reaches the UI; raw model text is never echoed.
- **Abuse controls.** Per-IP fixed-window rate limit (`RATE_LIMIT_MAX`, default 10 per `RATE_LIMIT_WINDOW_MS`, default 60s), 64 KB request cap, 20,000-character message cap, same-origin check, and a 25s upstream timeout.
- **Guards you can run:**
  ```bash
  npm run check:secrets   # masked scan for committed credentials (also runs in `npm run build`)
  npm test                # asserts the API key never reaches a response or a log
  ```

If a credential is ever exposed, rotate it in the Adaption dashboard first, then update the deployment environment - removing it from git history alone does not revoke it.

> Deployment note: the rate limiter is per server instance. Behind multiple instances or a CDN, also configure rate limiting at the edge.

---

## Getting Started

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables** in `.env.local`:
   ```env
   ADAPTION_API_KEY=your_adaption_api_key
   ADAPTION_BASE_URL=https://api.prod.adaptionlabs.ai/api/v1
   ADAPTION_MODEL=deepseek-v4-flash
   ```

3. **Run the development server:**
   ```bash
   npm run dev
   ```

4. Open [http://localhost:3000](http://localhost:3000) and test with the 3 one-click demo presets or paste your own offer message.
