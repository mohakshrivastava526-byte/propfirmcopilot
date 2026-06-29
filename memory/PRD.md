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
