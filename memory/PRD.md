# AI Prop Firm Copilot — PRD

## Original Problem Statement
Build a trade journal SaaS for forex prop firm challengers (brand: @traderskom / Mohak). User journals trades and AI tells them when to take a setup and when to skip. Real-time copilot.

## Architecture
- Backend: FastAPI + MongoDB (motor) at port 8001 with /api prefix
- Frontend: React 19 + React Router 7 + Recharts + Tailwind + shadcn/ui
- AI: Claude Sonnet 4.5 via `emergentintegrations` (Emergent Universal Key)
- Auth: Email/password JWT (HS256, 30-day tokens, bcrypt hashing)

## User Personas
- Forex prop firm challenger (FTMO, FXIFY, etc.) attempting $10k–$200k challenges
- Serious global English-speaking trader, $29/mo willingness-to-pay
- Often emotional, needs guard-rails to avoid revenge trading

## Core Requirements (Static)
1. Auth: signup / login / me
2. Trade Logger: pair, direction, entry, exit, lots, session, day, RR, notes, auto-P&L
3. Trades table: list / filter / delete
4. Dashboard stats: net P&L, win rate, profit factor, win/loss counts, best/worst, equity curve, breakdown by pair/session/day
5. AI Pattern Detector: Claude analyzes full journal -> 4-6 specific strengths/weaknesses with metrics
6. AI Trade Advisor: pre-trade setup form -> TAKE/SKIP verdict + confidence + reasoning + key factors + warning

## Implemented (v1 — 2026-02)
- Backend /api routes: /auth/{signup,login,me}, /trades (POST/GET/DELETE), /stats, /ai/patterns, /ai/advisor
- Frontend pages: Landing, Login, Signup, Dashboard (tabs: Overview, Log Trade, Trades, AI Insights, Trade Advisor)
- Recharts equity curve + breakdown bar charts
- Dark terminal aesthetic, Clash Display + Inter + JetBrains Mono fonts, no purple gradients

## Backlog (Future Phases)
- P1: Challenge tracker (account size, daily DD, max DD, profit target, days)
- P1: Emergent Google OAuth as second auth path
- P1: AI Recap Generator (Twitter/X / Instagram post draft)
- P2: MT4/MT5 read-only API integration (auto-import trades)
- P2: Pre-trade checklist (3-question filter before logging)
- P2: Subscription billing (Stripe — Free / Pro $29 / Funded $49)
- P3: B2B white-label portal for prop firms
- P3: Mobile responsive polish + PWA

## Implemented (v2 — 2026-02 — Journal Upload + AI Decision Engine)
- Backend: /api/journal/{upload,confirm}, /api/profile, /api/profile/build, /api/ai/precheck, /api/overrides, /api/overrides/stats
- File extraction: PDF (pdfplumber), Excel (pandas + openpyxl), CSV (pandas), Image (Claude vision via ImageContent)
- Trading DNA profile: personality_type, risk_profile, best/worst day/session/pair, avg_rr, emotional_patterns, losing_habits, strengths, personal_rules, summary — auto-rebuilt in background on every trade insert
- Frontend: Upload Journal tab with drag-drop + editable preview table, Trading DNA card on Overview, Pre-Trade GREEN/YELLOW/RED modal in Log Trade flow, Override Scorecard on Overview ("You ignored the AI N times. It was right K of those.")
- Continuous learning: BackgroundTasks rebuilds the DNA profile after each new trade

## Implemented (v3 — 2026-02 — Challenge Tracker + MT4/MT5 Integration)
- Backend: /api/challenges (POST/GET/DELETE), /api/challenges/active/progress, /api/metaapi/sync
- Challenge progress math: cumulative P&L, profit-target %, max-DD used %, today vs daily-limit %, days traded/elapsed/remaining, worst day, breach detection, pass-probability formula (50% progress + 30% DD headroom + 20% daily safety)
- MT4/MT5 import paths: (a) HTML statement upload via pandas.read_html through existing /journal/upload, (b) MetaApi.cloud REST sync via /metaapi/sync (user provides token + account_id + region, server fetches history-deals and pairs entry/exit into trade records, dedupes via metaapi_position_id)
- Frontend: Challenge tab with empty state + create form + live progress panel (4 stat cards with progress bars, 4 day-metric cards, history list); MetaApi sync card on Upload Journal page; HTML/HTM added to accepted formats

## Implemented (v3.1 — 2026-02 — Breach Prevention Alerts)
- Frontend hook `useBreachAlert` polls `/api/challenges/active/progress` every 60s; fires browser Notification + sonner toast at 60/80/95% of daily-loss or max-DD usage. Per-day debounced via localStorage to prevent spam.
- `NotificationBanner` on dashboard prompts permission grant; dismissible.
- Critical (95%) notifications use `requireInteraction:true` so they stay on-screen until acknowledged.

## Implemented (v3.2 — 2026-02 — AI Recap Generator)
- Backend POST /api/ai/recap takes start/end date range + platform (twitter/instagram/telegram) + tone (honest/hype/educational) and returns Claude-written caption with real stats. NEVER fabricates numbers.
- Frontend new "Recap" tab with date pickers, platform/tone pills, generate button, copy-to-clipboard, footer stats (trades, win rate, P&L).

## Implemented (v3.3 — 2026-06 — Async Journal Upload [P0 fix])
- Fixed Cloudflare 524 timeout on Journal Upload. Synchronous Claude extraction (>100s) exceeded the 100s proxy limit for real PDFs/CSVs.
- Backend: POST /api/journal/upload now creates a `journal_jobs` doc, returns {job_id, status:'processing'} instantly, and runs extraction via asyncio.create_task in `_run_extraction_job`. New GET /api/journal/status/{job_id} returns processing|done|error + trades.
- Frontend (JournalUpload.jsx): handleFile posts upload, then pollJob() polls /journal/status every 2.5s (5min cap) showing the loading state until done/error.
- Verified end-to-end (testing iteration_5): real ~2MB PDF -> 50 trades in ~100s, no 524, import + DNA rebuild OK. Same async path fixes the CSV case.
- Known TODOs (non-blocking): single-worker assumption for in-flight jobs; status endpoint returns full trades on every poll (egress); server.py >700 lines (split into routers).

## Implemented (v3.4 — 2026-06 — Forgot Password [Resend])
- "Forgot?" link on /login → /forgot-password (email entry) → secure JWT reset token (type=reset, jti single-use, 30-min expiry) emailed via Resend → /reset-password?token=... sets new password.
- Endpoints: POST /api/auth/forgot-password {email, reset_base_url} (generic success, no email enumeration), POST /api/auth/reset-password {token, new_password}. reset_jti stored on user doc, cleared on use (single-use enforced).
- Email via Resend SDK (asyncio.to_thread), HTML template, sender onboarding@resend.dev. Env: RESEND_API_KEY, SENDER_EMAIL.
- LIMITATION: Resend test mode only delivers to the account owner email (mohakshrivastava526@gmail.com) until a sending DOMAIN is verified at resend.com/domains and SENDER_EMAIL is switched to that domain. Token+reset logic verified end-to-end via curl; real delivery confirmed to owner address.
