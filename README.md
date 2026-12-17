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
   - Extracts UPI IDs (`@ybl`, `@okicici`, `@paytm`, etc.), emails, Telegram handles, `chat.whatsapp.com` / `wa.me` invites, `forms.gle` links, shortened URLs (`bit.ly`, `tinyurl.com`, `cutt.ly`), Indian phone numbers, URLs, and INR fee mentions—with negation awareness so *"no registration fee"* is never falsely flagged.
   - Detects brand domain spoofing (matching claimed companies like Razorpay, TCS, Infosys, Wipro, Google against sender/URL domains), premature Aadhaar/PAN KYC traps, paid-training pitches, artificial seat scarcity, generic salutations, and pseudo-government circulars.
2. **Background Web Intelligence Agent (`lib/server/web-intel.ts`)**
   - Resolves the claimed corporate domain (skipping free webmail and group hosts), verifies DNS `MX` records under a hard `2.8s` latency budget so upstream AI calls never time out, and queries public Reddit & DuckDuckGo sources plus 1-click Reddit/Google/domain verification links.
3. **Observation-Based Learning Agent (`lib/server/observation-store.ts` & `/api/feedback`)**
   - Seeded with anonymized real-world Indian internship patterns, persisted across serverless cold starts via anonymized `localStorage` observation hints (`priorObservations`), and refined by explicit user feedback (**Accurate**, **Report Scam**, **Confirm Legitimate**).
4. **Side-by-Side Offer Comparison & Export (`app/page.tsx`)**
   - Includes 4 instant demo presets (adding Brand Spoof & KYC Trap), **Compare Offers** mode to evaluate two scanned offers side-by-side, and 1-click **Download .txt** / **Copy Report** safety briefs.
5. **Adaption AI Final Synthesizer (`app/api/analyze/route.ts`)**
   - Calls `${ADAPTION_BASE_URL}/responses` (`ADAPTION_MODEL=qwen4-35b-a3b`, with automatic `/models` fallback recovery on model-rotation 404s) with all extracted signals, public web intel, and observation-learning memory to produce the calibrated `riskScore` (`85–100` High Risk, `40–70` Caution, `0–20` Low Risk), structured flags, safety steps, and HR verification email, plus live inference latency (`Analyzed via Adaption in [latencyMs]ms`).

---

## What Changed Since the Hack (Semi-Finals Refinement)

- **Brand Spoof, Short-Link & KYC Trap Detection:** `lib/signals.ts` now cross-checks 15+ major Indian/tech employers against sender domains and flags shortened URLs (`bit.ly`, `tinyurl.com`), `+91` WhatsApp desk numbers, and premature Aadhaar/PAN KYC demands.
- **Cold-Start Persistent Observation Memory:** Client scans forward anonymized `priorObservations` and user feedback labels (`scam` / `legitimate` / `accurate`) to `/api/analyze`, preserving learned memory across stateless serverless cold starts.
- **Bounded Web Intel Latency + 1-Click Manual Checks:** `lib/server/web-intel.ts` enforces a `2.8s` timeout budget across DNS MX, Reddit, and DuckDuckGo lookups and exposes direct verification buttons in the UI.
- **Side-by-Side Offer Comparison & Report Export:** Users can compare any two local scans side-by-side and download clean `.txt` safety reports.
- **Automatic Adaption Model-Fallback Bug Fix:** Added live `/models` discovery and fallback retry on `404 Model not found` and switched default `ADAPTION_MODEL` from retired `deepseek-v4-flash` to active `qwen4-35b-a3b`.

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
   ADAPTION_MODEL=qwen4-35b-a3b
   ```

3. **Run the development server:**
   ```bash
   npm run dev
   ```

4. Open [http://localhost:3000](http://localhost:3000) and test with the 3 one-click demo presets or paste any offer message.
