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
