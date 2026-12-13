# OfferShield AI

**Verify internship & job offers before paying fees or sharing IDs.**

- **Live Deployment:** https://offershield-ai-delta.vercel.app/
- **Repository:** https://github.com/skfarook0203/offershield-ai
- **Event:** Rack It Up 2026 (48-Hour Online Hackathon by Rack'Em / Karma Enterprises)
- **Sponsor Tracks:** **Best Use of Adaption** & **Best Build with OxCode**

OfferShield AI is a multi-agent scam-detection web app built for Indian students, fresh graduates, and job seekers who receive internship or job offers over WhatsApp, Telegram, LinkedIn DMs, or email. Paste any suspicious message and get an instant risk score (0–100), red-flag breakdown, public web & DNS intelligence, observation-based learning memory, actionable next steps, and a ready-to-send HR verification email.

---

## Who It Is For

- **College students & freshers** targeted by fake IT internship "shortlist" messages demanding refundable registration, portal, or ISO certificate fees via UPI, or *"paid training + internship"* pitches with artificial seat scarcity.
- **Job seekers** approached with Telegram "prepaid task" scams promising ₹3,500+/day for rating hotels or liking YouTube videos.
- **Placement cells & mentors** who want a fast sanity check before students share Aadhaar/PAN copies or pay deposits.

---

## Multi-Agent Architecture (Adaption + Web Intel + Observation Learning)

1. **Deterministic Signal Extractor (`lib/signals.ts`)**
   - Extracts UPI IDs (`@ybl`, `@okicici`, `@paytm`, etc.), emails, Telegram handles, `chat.whatsapp.com` invites, `forms.gle` links, URLs, and INR fee mentions—with negation awareness so *"no registration fee"* is never falsely flagged.
   - Detects real-world Indian internship funnel tactics (paid-training traps, artificial seat scarcity, generic mass-blast salutations, WhatsApp-group onboarding, conditional completion stipends, unverified AICTE/ISO/MNC name-dropping, and pseudo-government circulars).
2. **Background Web Intelligence Agent (`lib/server/web-intel.ts`)**
   - Resolves the claimed corporate domain (skipping free webmail and group hosts), verifies DNS `MX` records, and queries public Reddit & DuckDuckGo sources for scam complaints or corroborating reviews.
3. **Observation-Based Learning Agent (`lib/server/observation-store.ts` & `/api/feedback`)**
   - Seeded with anonymized real-world Indian internship patterns and updated continuously from scan observations and explicit user feedback (**Accurate**, **Report Scam**, **Confirm Legitimate**).
4. **Adaption AI Final Synthesizer (`app/api/analyze/route.ts`)**
   - Calls `${ADAPTION_BASE_URL}/responses` (`ADAPTION_MODEL=deepseek-v4-flash`) with all extracted signals, public web intel, and observation-learning memory to produce the calibrated `riskScore` (`80–100` High Risk, `40–70` Caution, `0–24` Low Risk), structured flags, safety steps, and HR verification email, plus live inference latency (`Analyzed via Adaption in [latencyMs]ms`).

---

## How OxCode Was Used

- **OxCode (`oxcode-ai@0.12.0`)** authored the core repository commits inside the hackathon window (`6a2f8de`, `774233e`), audited secret boundaries across the API and client bundle, added `lib/server/redact.ts`, `lib/server/log.ts`, `lib/server/normalize.ts`, `lib/server/rate-limit.ts`, `next.config.ts` CSP/security headers, and `scripts/check-secrets.mjs`.

---

## Tech Stack

- **Framework:** Next.js 16.5.1 (App Router, TypeScript, Turbopack)
- **Styling:** Tailwind CSS v4 (`slate-950` dark mode with `emerald` / `amber` / `rose` accents)
- **Icons:** `lucide-react`
- **AI Inference:** Adaption AI (`/responses` API)

---

## Security & Verification

- `ADAPTION_API_KEY` is read strictly server-side in `app/api/analyze/route.ts` (never exposed via `NEXT_PUBLIC_`, never logged unredacted, and never returned in error bodies).
- Client responses use generic error copy + `requestId`, `Cache-Control: no-store`, same-origin (`x-forwarded-host` / `host`) validation, `64 KB` body / `20,000`-char limits, `25s` upstream timeout (`504`), and per-IP rate limiting.
- Run local verification:
  ```bash
  npm run check:secrets   # masked scan for committed credentials (also runs in `npm run build`)
  npm test                # 17 unit & security invariant tests
  npm run lint            # ESLint checks
  npm run build           # production build
  ```

---

## Getting Started

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables** in `.env.local` (see `.env.example`):
   ```env
   ADAPTION_API_KEY=your_adaption_api_key
   ADAPTION_BASE_URL=https://api.prod.adaptionlabs.ai/api/v1
   ADAPTION_MODEL=deepseek-v4-flash
   ```

3. **Run the development server:**
   ```bash
   npm run dev
   ```

4. Open [http://localhost:3000](http://localhost:3000) and test with the 3 one-click demo presets or paste any offer message.
