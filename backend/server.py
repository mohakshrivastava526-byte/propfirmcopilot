from fastapi import FastAPI, APIRouter, HTTPException, Depends, status, UploadFile, File, BackgroundTasks
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import io
import asyncio
import json
import re
import base64
import logging
import uuid
import math
import jwt
import bcrypt
from pathlib import Path
from pydantic import BaseModel, Field, EmailStr, ConfigDict
from typing import List, Optional, Literal
from datetime import datetime, timezone, timedelta
from emergentintegrations.llm.chat import LlmChat, UserMessage, ImageContent
import pdfplumber
import pandas as pd
import httpx
import resend
from groq import AsyncGroq

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

# ---------- Config ----------
MONGO_URL = os.environ["MONGO_URL"]
DB_NAME = os.environ["DB_NAME"]
JWT_SECRET = os.environ["JWT_SECRET"]
JWT_ALGO = "HS256"
EMERGENT_LLM_KEY = os.environ["EMERGENT_LLM_KEY"]
RESEND_API_KEY = os.environ["RESEND_API_KEY"]
SENDER_EMAIL = os.environ["SENDER_EMAIL"]
resend.api_key = RESEND_API_KEY
GROQ_API_KEY = os.environ["GROQ_API_KEY"]
GROQ_MODEL = "llama-3.3-70b-versatile"
groq_client = AsyncGroq(api_key=GROQ_API_KEY)

client = AsyncIOMotorClient(MONGO_URL)
db = client[DB_NAME]

app = FastAPI(title="AI Prop Firm Copilot")
api = APIRouter(prefix="/api")
bearer = HTTPBearer(auto_error=False)

# ---------- Helpers ----------
def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()

def hash_pw(pw: str) -> str:
    return bcrypt.hashpw(pw.encode(), bcrypt.gensalt()).decode()

def verify_pw(pw: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(pw.encode(), hashed.encode())
    except Exception:
        return False

def create_token(user_id: str) -> str:
    payload = {"sub": user_id, "exp": datetime.now(timezone.utc) + timedelta(days=30)}
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGO)

async def get_current_user(creds: Optional[HTTPAuthorizationCredentials] = Depends(bearer)):
    if not creds:
        raise HTTPException(status_code=401, detail="Not authenticated")
    try:
        payload = jwt.decode(creds.credentials, JWT_SECRET, algorithms=[JWT_ALGO])
        user_id = payload["sub"]
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid token")
    user = await db.users.find_one({"id": user_id}, {"_id": 0, "password": 0})
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    return user

# ---------- Models ----------
class SignupIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6)
    name: str = Field(min_length=1, max_length=80)

class LoginIn(BaseModel):
    email: EmailStr
    password: str

class TradeIn(BaseModel):
    model_config = ConfigDict(extra="ignore")
    traded_at: str  # ISO date string
    pair: str
    direction: Literal["long", "short"]
    entry_price: float
    exit_price: float
    lots: float
    session: Literal["London", "New York", "Asia", "Overlap"]
    day: Literal["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
    rr: Optional[float] = None
    notes: Optional[str] = ""
    challenge_id: Optional[str] = None

class TradeOut(TradeIn):
    id: str
    user_id: str
    pnl: float
    created_at: str

class AdvisorIn(BaseModel):
    pair: str
    direction: Literal["long", "short"]
    session: Literal["London", "New York", "Asia", "Overlap"]
    day: Literal["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
    rr: float
    setup_notes: Optional[str] = ""

# ---------- P&L Calculator ----------
# Simplified pip-based P&L. For JPY pairs pip = 0.01, others = 0.0001.
# pnl ($) = pips * pip_value * lots; we use $10 pip-value per standard lot for non-JPY,
# and $9.30 approx for JPY pairs — for MVP we use $10 across the board (clear & predictable).
PIP_VALUE_PER_LOT = 10.0

def compute_pnl(pair: str, direction: str, entry: float, exit_: float, lots: float) -> float:
    pip_size = 0.01 if "JPY" in pair.upper() else 0.0001
    # XAUUSD (gold) — 1 pip = 0.1, $1 per 0.01 per lot ~ tweak: keep simple
    if pair.upper() in ("XAUUSD", "GOLD"):
        pip_size = 0.1
    pips = (exit_ - entry) / pip_size
    if direction == "short":
        pips = -pips
    return round(pips * PIP_VALUE_PER_LOT * lots / 10.0, 2)  # divide by 10 so 0.1 lot returns ~$1/pip-ish

# ---------- Auth Routes ----------
@api.post("/auth/signup")
async def signup(body: SignupIn):
    existing = await db.users.find_one({"email": body.email.lower()})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")
    uid = str(uuid.uuid4())
    doc = {
        "id": uid,
        "email": body.email.lower(),
        "name": body.name,
        "password": hash_pw(body.password),
        "created_at": now_iso(),
    }
    await db.users.insert_one(doc)
    token = create_token(uid)
    return {"token": token, "user": {"id": uid, "email": body.email.lower(), "name": body.name}}

@api.post("/auth/login")
async def login(body: LoginIn):
    user = await db.users.find_one({"email": body.email.lower()})
    if not user or not verify_pw(body.password, user["password"]):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    token = create_token(user["id"])
    return {"token": token, "user": {"id": user["id"], "email": user["email"], "name": user["name"]}}

class ForgotPasswordIn(BaseModel):
    email: EmailStr
    reset_base_url: str

class ResetPasswordIn(BaseModel):
    token: str
    new_password: str = Field(min_length=6, max_length=128)

def _reset_email_html(name: str, link: str) -> str:
    return f"""
    <div style="background:#050505;padding:40px 0;font-family:Arial,Helvetica,sans-serif;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
        <tr><td align="center">
          <table role="presentation" width="440" cellpadding="0" cellspacing="0" style="background:#0a0a0a;border:1px solid #1f1f1f;border-radius:6px;padding:36px;">
            <tr><td style="color:#ffffff;font-size:22px;font-weight:700;padding-bottom:8px;">COPILOT<span style="color:#00E676;">.</span></td></tr>
            <tr><td style="color:#a1a1aa;font-size:14px;line-height:22px;padding-bottom:24px;">
              Hi {name or 'trader'}, we got a request to reset your AI Prop Firm Copilot password. Click the button below to set a new one. This link expires in 30 minutes.
            </td></tr>
            <tr><td style="padding-bottom:24px;">
              <a href="{link}" style="background:#00E676;color:#000000;text-decoration:none;font-size:14px;font-weight:600;padding:12px 24px;border-radius:4px;display:inline-block;">Reset password</a>
            </td></tr>
            <tr><td style="color:#52525b;font-size:12px;line-height:18px;">
              If you didn't request this, you can safely ignore this email — your password won't change.<br/><br/>
              Or paste this link into your browser:<br/><span style="color:#71717a;word-break:break-all;">{link}</span>
            </td></tr>
          </table>
        </td></tr>
      </table>
    </div>
    """

async def send_reset_email(to_email: str, name: str, link: str):
    params = {
        "from": SENDER_EMAIL,
        "to": [to_email],
        "subject": "Reset your Copilot password",
        "html": _reset_email_html(name, link),
    }
    return await asyncio.to_thread(resend.Emails.send, params)

@api.post("/auth/forgot-password")
async def forgot_password(body: ForgotPasswordIn):
    user = await db.users.find_one({"email": body.email.lower()})
    # Always return generic success to avoid leaking which emails are registered
    if user:
        jti = str(uuid.uuid4())
        await db.users.update_one({"id": user["id"]}, {"$set": {"reset_jti": jti}})
        token = jwt.encode(
            {"sub": user["id"], "type": "reset", "jti": jti,
             "exp": datetime.now(timezone.utc) + timedelta(minutes=30)},
            JWT_SECRET, algorithm=JWT_ALGO,
        )
        link = f"{body.reset_base_url.rstrip('/')}/reset-password?token={token}"
        try:
            await send_reset_email(user["email"], user.get("name", ""), link)
        except Exception as e:
            logger.exception("reset email failed")
            raise HTTPException(status_code=500, detail="Could not send reset email. Try again later.")
    return {"ok": True, "message": "If an account exists for that email, a reset link is on its way."}

@api.post("/auth/reset-password")
async def reset_password(body: ResetPasswordIn):
    try:
        payload = jwt.decode(body.token, JWT_SECRET, algorithms=[JWT_ALGO])
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=400, detail="This reset link has expired. Request a new one.")
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid reset link.")
    if payload.get("type") != "reset":
        raise HTTPException(status_code=400, detail="Invalid reset link.")
    user = await db.users.find_one({"id": payload.get("sub")})
    if not user or user.get("reset_jti") != payload.get("jti"):
        raise HTTPException(status_code=400, detail="This reset link has already been used or is invalid.")
    await db.users.update_one(
        {"id": user["id"]},
        {"$set": {"password": hash_pw(body.new_password)}, "$unset": {"reset_jti": ""}},
    )
    return {"ok": True, "message": "Password updated. You can now log in."}

@api.get("/auth/me")
async def me(user=Depends(get_current_user)):
    return user

# ---------- Waitlist (public) ----------
class WaitlistIn(BaseModel):
    email: EmailStr

@api.post("/waitlist")
async def join_waitlist(body: WaitlistIn):
    email = body.email.lower().strip()
    existing = await db.waitlist.find_one({"email": email})
    if not existing:
        await db.waitlist.insert_one({"id": str(uuid.uuid4()), "email": email, "created_at": now_iso()})
    return {"ok": True, "message": "You're on the list. Watch @traderskom for launch updates."}

# ---------- Trades Routes ----------
async def _challenge_trade_query(user_id: str, challenge_id: Optional[str]) -> dict:
    """Scope trades to a challenge: trades tagged to it, plus legacy untagged trades from its start date."""
    if not challenge_id:
        return {"user_id": user_id}
    ch = await db.challenges.find_one({"id": challenge_id, "user_id": user_id}, {"_id": 0})
    if not ch:
        return {"user_id": user_id, "id": "__none__"}
    start = ch["start_date"][:10]
    return {"user_id": user_id, "$or": [
        {"challenge_id": challenge_id},
        {"challenge_id": None, "traded_at": {"$gte": start}},
    ]}

@api.post("/trades", response_model=TradeOut)
async def create_trade(body: TradeIn, bg: BackgroundTasks, user=Depends(get_current_user)):
    pnl = compute_pnl(body.pair, body.direction, body.entry_price, body.exit_price, body.lots)
    doc = body.model_dump()
    doc.update({
        "id": str(uuid.uuid4()),
        "user_id": user["id"],
        "pnl": pnl,
        "created_at": now_iso(),
    })
    await db.trades.insert_one(doc)
    doc.pop("_id", None)
    bg.add_task(rebuild_profile_safe, user["id"])
    return doc

@api.get("/trades", response_model=List[TradeOut])
async def list_trades(challenge_id: Optional[str] = None, user=Depends(get_current_user)):
    q = await _challenge_trade_query(user["id"], challenge_id)
    cur = db.trades.find(q, {"_id": 0}).sort("traded_at", -1)
    return await cur.to_list(1000)

@api.delete("/trades/{trade_id}")
async def delete_trade(trade_id: str, user=Depends(get_current_user)):
    res = await db.trades.delete_one({"id": trade_id, "user_id": user["id"]})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Trade not found")
    return {"ok": True}

# ---------- Stats ----------
def build_stats(trades: List[dict]) -> dict:
    if not trades:
        return {
            "total_trades": 0, "wins": 0, "losses": 0, "win_rate": 0.0,
            "total_pnl": 0.0, "avg_pnl": 0.0, "profit_factor": 0.0, "best_trade": 0.0, "worst_trade": 0.0,
            "by_pair": [], "by_session": [], "by_day": [], "equity_curve": [],
        }
    wins = [t for t in trades if t["pnl"] > 0]
    losses = [t for t in trades if t["pnl"] < 0]
    total_pnl = sum(t["pnl"] for t in trades)
    gross_win = sum(t["pnl"] for t in wins)
    gross_loss = abs(sum(t["pnl"] for t in losses)) or 0.0001
    pf = round(gross_win / gross_loss, 2) if losses else round(gross_win, 2)

    def group(key):
        buckets = {}
        for t in trades:
            k = t[key]
            b = buckets.setdefault(k, {"name": k, "trades": 0, "wins": 0, "pnl": 0.0})
            b["trades"] += 1
            b["pnl"] = round(b["pnl"] + t["pnl"], 2)
            if t["pnl"] > 0:
                b["wins"] += 1
        for v in buckets.values():
            v["win_rate"] = round(100 * v["wins"] / v["trades"], 1) if v["trades"] else 0
        return sorted(buckets.values(), key=lambda x: x["pnl"], reverse=True)

    # equity curve sorted by traded_at ascending
    sorted_trades = sorted(trades, key=lambda t: t["traded_at"])
    eq = []
    running = 0.0
    for t in sorted_trades:
        running += t["pnl"]
        eq.append({"date": t["traded_at"][:10], "equity": round(running, 2), "pnl": t["pnl"]})

    return {
        "total_trades": len(trades),
        "wins": len(wins),
        "losses": len(losses),
        "win_rate": round(100 * len(wins) / len(trades), 1),
        "total_pnl": round(total_pnl, 2),
        "avg_pnl": round(total_pnl / len(trades), 2),
        "profit_factor": pf,
        "best_trade": round(max(t["pnl"] for t in trades), 2),
        "worst_trade": round(min(t["pnl"] for t in trades), 2),
        "by_pair": group("pair"),
        "by_session": group("session"),
        "by_day": group("day"),
        "equity_curve": eq,
    }

@api.get("/stats")
async def get_stats(challenge_id: Optional[str] = None, user=Depends(get_current_user)):
    q = await _challenge_trade_query(user["id"], challenge_id)
    trades = await db.trades.find(q, {"_id": 0}).to_list(5000)
    return build_stats(trades)

# ---------- AI Service ----------
BUDGET_MSG = "AI budget exceeded. Add balance under Profile → Universal Key, then try again."

async def groq_complete(system_prompt: str, user_text: str, json_mode: bool = True, temperature: float = 0.6) -> str:
    """Text completion via the user's own Groq key (llama-3.3-70b-versatile)."""
    try:
        kwargs = {
            "model": GROQ_MODEL,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_text},
            ],
            "temperature": temperature,
        }
        if json_mode:
            kwargs["response_format"] = {"type": "json_object"}
        resp = await groq_client.chat.completions.create(**kwargs)
        return resp.choices[0].message.content or ""
    except Exception as e:
        s = str(e).lower()
        if "rate limit" in s or "rate_limit" in s or "quota" in s or "insufficient" in s or "credit" in s:
            raise HTTPException(status_code=402, detail="Groq limit reached. Check your Groq account quota, then try again.")
        if "invalid api key" in s or "authentication" in s or "401" in s:
            raise HTTPException(status_code=502, detail="Groq API key is invalid. Update it in settings.")
        logger.exception("Groq call failed")
        raise HTTPException(status_code=502, detail="AI service is unavailable right now. Try again in a moment.")

async def ai_send(chat, msg):
    """Send to the LLM, mapping budget/quota errors to a clear, actionable HTTP error."""
    try:
        return await chat.send_message(msg)
    except Exception as e:
        s = str(e).lower()
        if "budget" in s or "quota" in s:
            raise HTTPException(status_code=402, detail=BUDGET_MSG)
        logger.exception("AI call failed")
        raise HTTPException(status_code=502, detail="AI service is unavailable right now. Try again in a moment.")

def make_chat(session_id: str, system_prompt: str) -> LlmChat:
    return LlmChat(
        api_key=EMERGENT_LLM_KEY,
        session_id=session_id,
        system_message=system_prompt,
    ).with_model("anthropic", "claude-sonnet-4-5-20250929")

def trades_summary_text(trades: List[dict], stats: dict) -> str:
    lines = [
        f"Total trades: {stats['total_trades']} | Win rate: {stats['win_rate']}% | Net P&L: ${stats['total_pnl']} | Profit factor: {stats['profit_factor']}",
        f"Best trade: ${stats['best_trade']} | Worst trade: ${stats['worst_trade']}",
        "",
        "By Pair:",
    ]
    for p in stats["by_pair"][:10]:
        lines.append(f"  {p['name']}: {p['trades']} trades, win rate {p['win_rate']}%, P&L ${p['pnl']}")
    lines.append("By Session:")
    for p in stats["by_session"]:
        lines.append(f"  {p['name']}: {p['trades']} trades, win rate {p['win_rate']}%, P&L ${p['pnl']}")
    lines.append("By Day:")
    for p in stats["by_day"]:
        lines.append(f"  {p['name']}: {p['trades']} trades, win rate {p['win_rate']}%, P&L ${p['pnl']}")
    lines.append("")
    lines.append("Last trades (newest first, up to 25):")
    for t in trades[:25]:
        lines.append(f"  {t['traded_at'][:10]} {t['pair']} {t['direction']} {t['session']} {t['day']} lots={t['lots']} P&L=${t['pnl']}")
    return "\n".join(lines)

@api.post("/ai/patterns")
async def ai_patterns(user=Depends(get_current_user)):
    trades = await db.trades.find({"user_id": user["id"]}, {"_id": 0}).sort("traded_at", -1).to_list(500)
    if len(trades) < 3:
        return {"patterns": [], "summary": "Log at least 3 trades to unlock AI pattern analysis."}
    stats = build_stats(trades)
    system = (
        "You are an elite forex trading coach for prop firm challengers. "
        "Given a trader's journal data, identify 4-6 SPECIFIC, ACTIONABLE patterns "
        "(both losing habits and winning edges). Be brutally honest, concise, and use exact numbers. "
        "Return ONLY valid JSON in this exact format: "
        '{"patterns":[{"type":"strength|weakness","title":"...","insight":"...","metric":"..."}],"summary":"one-paragraph honest assessment"}'
    )
    raw = await groq_complete(system, f"Analyze this trader's data:\n\n{trades_summary_text(trades, stats)}\n\nReturn ONLY the JSON. No prose, no markdown.")
    text = raw if isinstance(raw, str) else str(raw)
    # extract JSON block
    m = re.search(r"\{[\s\S]*\}", text)
    if m:
        try:
            return json.loads(m.group(0))
        except Exception:
            pass
    return {"patterns": [], "summary": text[:500]}

@api.post("/ai/advisor")
async def ai_advisor(body: AdvisorIn, user=Depends(get_current_user)):
    trades = await db.trades.find({"user_id": user["id"]}, {"_id": 0}).sort("traded_at", -1).to_list(500)
    stats = build_stats(trades)
    context = trades_summary_text(trades, stats) if trades else "No trade history yet."
    system = (
        "You are an elite AI trading copilot for prop firm challengers. The trader will describe a SETUP they are about to take. "
        "Based on their historical performance (win rate, profit factor, session/day/pair edges), decide if they should TAKE or SKIP the trade. "
        "Be decisive, never wishy-washy. If history is thin (<5 trades) still give a verdict using general prop-firm risk principles but note low confidence. "
        "Return ONLY valid JSON: "
        '{"verdict":"TAKE" or "SKIP","confidence":0-100,"reasoning":"2-4 sentences citing specific stats","key_factors":["factor1","factor2","factor3"],"warning":"optional risk warning or empty string"}'
    )
    setup = (
        f"PROPOSED SETUP:\n"
        f"Pair: {body.pair}\nDirection: {body.direction}\nSession: {body.session}\nDay: {body.day}\nRR target: {body.rr}\nNotes: {body.setup_notes or 'n/a'}\n\n"
        f"TRADER HISTORY:\n{context}\n\nReturn ONLY JSON."
    )
    chat = make_chat(f"advisor-{user['id']}-{uuid.uuid4()}", system)
    raw = await groq_complete(system, setup)
    text = raw if isinstance(raw, str) else str(raw)
    m = re.search(r"\{[\s\S]*\}", text)
    if m:
        try:
            return json.loads(m.group(0))
        except Exception:
            pass
    return {"verdict": "SKIP", "confidence": 0, "reasoning": text[:400], "key_factors": [], "warning": ""}

# ---------- Health ----------
@api.get("/")
async def root():
    return {"app": "AI Prop Firm Copilot", "status": "ok"}

# =========================================================
#         JOURNAL UPLOAD + TRADING DNA + AI DECISION
# =========================================================

class ExtractedTrade(BaseModel):
    model_config = ConfigDict(extra="ignore")
    traded_at: str
    day: Optional[str] = ""
    session: Optional[str] = ""
    pair: str
    direction: Literal["long", "short"]
    entry_price: Optional[float] = 0.0
    exit_price: Optional[float] = 0.0
    lots: Optional[float] = 0.0
    pnl: float
    rr: Optional[float] = None
    notes: Optional[str] = ""

class ConfirmJournalIn(BaseModel):
    trades: List[ExtractedTrade]

class PrecheckIn(BaseModel):
    pair: str
    direction: Literal["long", "short"]
    session: Literal["London", "New York", "Asia", "Overlap"]
    day: Literal["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
    rr: float
    setup_notes: Optional[str] = ""

class OverrideIn(BaseModel):
    verdict: Literal["GREEN", "YELLOW", "RED"]
    pair: str
    session: str
    day: str

# ---------- File extraction helpers ----------
def extract_text_from_pdf(data: bytes) -> str:
    out = []
    with pdfplumber.open(io.BytesIO(data)) as pdf:
        for page in pdf.pages:
            txt = page.extract_text() or ""
            out.append(txt)
            tables = page.extract_tables() or []
            for tb in tables:
                for row in tb:
                    out.append(" | ".join([(c or "") for c in row]))
    return "\n".join(out)[:30000]

def extract_text_from_excel(data: bytes) -> str:
    df = pd.read_excel(io.BytesIO(data), sheet_name=None)
    parts = []
    for name, sheet in df.items():
        parts.append(f"### Sheet: {name}")
        parts.append(sheet.to_csv(index=False))
    return "\n".join(parts)[:30000]

def extract_text_from_csv(data: bytes) -> str:
    try:
        df = pd.read_csv(io.BytesIO(data))
        return df.to_csv(index=False)[:30000]
    except Exception:
        return data.decode("utf-8", errors="ignore")[:30000]

def extract_text_from_html(data: bytes) -> str:
    """Parse MT4/MT5 HTML statement: prefers the 'Closed Transactions' table."""
    try:
        tables = pd.read_html(io.BytesIO(data))
        parts = []
        for i, df in enumerate(tables):
            parts.append(f"### Table {i}")
            parts.append(df.to_csv(index=False))
        return "\n".join(parts)[:30000]
    except Exception:
        try:
            return data.decode("utf-8", errors="ignore")[:30000]
        except Exception:
            return ""

EXTRACT_SYSTEM = (
    "You are a forex trade journal parser. Extract EVERY trade from the provided journal data. "
    "For each trade, return: traded_at (ISO YYYY-MM-DD), day (Monday-Sunday), session (London|New York|Asia|Overlap), "
    "pair (e.g. EURUSD, XAUUSD), direction (long|short), entry_price (float), exit_price (float), lots (float, default 0.1 if missing), "
    "pnl (float, positive=win, negative=loss, 0=BE), rr (float or null), notes (string). "
    "Infer day-of-week from date if missing. Infer session from time/context (London=07-12 UTC, NewYork=12-17, Asia=22-06, Overlap=12-15). "
    "Return ONLY valid JSON: {\"trades\":[...]}. No prose, no markdown fences."
)

async def ai_extract_trades(text_payload: Optional[str] = None, image_b64: Optional[str] = None) -> List[dict]:
    if image_b64:
        # Groq llama-3.3-70b is text-only; use Claude (Emergent key) for screenshot/vision extraction
        chat = make_chat(f"extract-{uuid.uuid4()}", EXTRACT_SYSTEM)
        msg = UserMessage(
            text="Extract all trades from this journal screenshot. Return ONLY the JSON.",
            file_contents=[ImageContent(image_base64=image_b64)],
        )
        raw = await chat.send_message(msg)
        text = raw if isinstance(raw, str) else str(raw)
    else:
        text = await groq_complete(EXTRACT_SYSTEM, f"Extract all trades from this journal data:\n\n{text_payload}\n\nReturn ONLY the JSON.")
    m = re.search(r"\{[\s\S]*\}", text)
    if not m:
        return []
    try:
        data = json.loads(m.group(0))
        return data.get("trades", []) if isinstance(data, dict) else []
    except Exception:
        return []

def _normalize_trades(trades: List[dict]) -> List[dict]:
    cleaned = []
    for t in trades:
        try:
            if not t.get("pair") or "pnl" not in t:
                continue
            cleaned.append({
                "traded_at": str(t.get("traded_at", ""))[:10],
                "day": str(t.get("day", "")).strip(),
                "session": str(t.get("session", "")).strip(),
                "pair": str(t["pair"]).upper().strip(),
                "direction": str(t.get("direction", "long")).lower(),
                "entry_price": float(t.get("entry_price") or 0),
                "exit_price": float(t.get("exit_price") or 0),
                "lots": float(t.get("lots") or 0.1),
                "pnl": float(t.get("pnl") or 0),
                "rr": float(t["rr"]) if t.get("rr") not in (None, "", "null") else None,
                "notes": str(t.get("notes") or ""),
            })
        except Exception:
            continue
    return cleaned

async def _run_extraction_job(job_id: str, name: str, mime: str, data: bytes):
    """Background worker: parse file + run Claude extraction, store result in job doc."""
    try:
        if name.endswith(".pdf") or "pdf" in mime:
            trades = await ai_extract_trades(text_payload=extract_text_from_pdf(data))
        elif name.endswith((".xlsx", ".xls")) or "spreadsheet" in mime or "excel" in mime:
            trades = await ai_extract_trades(text_payload=extract_text_from_excel(data))
        elif name.endswith(".csv") or "csv" in mime:
            trades = await ai_extract_trades(text_payload=extract_text_from_csv(data))
        elif name.endswith((".html", ".htm")) or "html" in mime:
            trades = await ai_extract_trades(text_payload=extract_text_from_html(data))
        elif name.endswith((".png", ".jpg", ".jpeg", ".webp")) or mime.startswith("image/"):
            trades = await ai_extract_trades(image_b64=base64.b64encode(data).decode())
        else:
            await db.journal_jobs.update_one({"id": job_id}, {"$set": {
                "status": "error", "error": "Unsupported file type. Use PDF, Excel, CSV, HTML or image.",
                "updated_at": now_iso()}})
            return
        cleaned = _normalize_trades(trades)
        await db.journal_jobs.update_one({"id": job_id}, {"$set": {
            "status": "done", "count": len(cleaned), "trades": cleaned, "updated_at": now_iso()}})
    except Exception as e:
        logger.exception("extraction job failed")
        msg = str(e)
        if "Budget has been exceeded" in msg or "budget" in msg.lower():
            msg = "AI budget exceeded. Add balance under Profile → Universal Key, then try again."
        else:
            msg = f"Could not extract trades: {msg[:200]}"
        await db.journal_jobs.update_one({"id": job_id}, {"$set": {
            "status": "error", "error": msg, "updated_at": now_iso()}})

@api.post("/journal/upload")
async def journal_upload(file: UploadFile = File(...), user=Depends(get_current_user)):
    data = await file.read()
    if len(data) > 15 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="File too large (max 15MB)")
    name = (file.filename or "").lower()
    mime = (file.content_type or "").lower()
    job_id = str(uuid.uuid4())
    await db.journal_jobs.insert_one({
        "id": job_id,
        "user_id": user["id"],
        "filename": file.filename or "",
        "status": "processing",
        "count": 0,
        "trades": [],
        "error": None,
        "created_at": now_iso(),
        "updated_at": now_iso(),
    })
    asyncio.create_task(_run_extraction_job(job_id, name, mime, data))
    return {"job_id": job_id, "status": "processing"}

@api.get("/journal/status/{job_id}")
async def journal_status(job_id: str, user=Depends(get_current_user)):
    job = await db.journal_jobs.find_one({"id": job_id, "user_id": user["id"]}, {"_id": 0})
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    return {
        "job_id": job["id"],
        "status": job["status"],
        "count": job.get("count", 0),
        "trades": job.get("trades", []),
        "error": job.get("error"),
    }

@api.post("/journal/confirm")
async def journal_confirm(body: ConfirmJournalIn, bg: BackgroundTasks, user=Depends(get_current_user)):
    docs = []
    valid_sessions = {"London", "New York", "Asia", "Overlap"}
    valid_days = {"Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"}
    for t in body.trades:
        session = t.session if t.session in valid_sessions else "London"
        day = t.day if t.day in valid_days else "Monday"
        try:
            iso = datetime.fromisoformat(t.traded_at[:10]).replace(tzinfo=timezone.utc).isoformat()
        except Exception:
            iso = now_iso()
        docs.append({
            "id": str(uuid.uuid4()),
            "user_id": user["id"],
            "traded_at": iso,
            "day": day,
            "session": session,
            "pair": t.pair.upper(),
            "direction": t.direction,
            "entry_price": t.entry_price or 0.0,
            "exit_price": t.exit_price or 0.0,
            "lots": t.lots or 0.1,
            "pnl": float(t.pnl),
            "rr": t.rr,
            "notes": t.notes or "",
            "created_at": now_iso(),
            "imported": True,
        })
    if docs:
        await db.trades.insert_many(docs)
    bg.add_task(rebuild_profile_safe, user["id"])
    return {"inserted": len(docs)}

# ---------- Trading DNA Profile ----------
async def rebuild_profile(user_id: str):
    trades = await db.trades.find({"user_id": user_id}, {"_id": 0}).to_list(5000)
    if len(trades) < 3:
        return
    stats = build_stats(trades)
    system = (
        "You are an elite forex trading psychologist + quant analyst. "
        "Given a trader's complete journal, generate their TRADING DNA profile. "
        "Be specific, use real numbers from the data, be honest. "
        "Return ONLY valid JSON: "
        "{\"personality_type\":\"e.g. Patient Sniper / Emotional Overtrader / Disciplined Scalper\","
        "\"risk_profile\":\"low|medium|high\","
        "\"best_day\":\"...\",\"worst_day\":\"...\",\"best_session\":\"...\",\"worst_session\":\"...\","
        "\"best_pair\":\"...\",\"worst_pair\":\"...\",\"avg_rr\":number,"
        "\"emotional_patterns\":[\"e.g. 67% loss rate on trades within 1 day of a loss\"],"
        "\"losing_habits\":[\"...\"],\"strengths\":[\"...\"],"
        "\"personal_rules\":[\"3 specific actionable rules\"],"
        "\"summary\":\"2-3 sentence personalized report\"}"
    )
    chat = make_chat(f"profile-{user_id}", system)
    raw = await groq_complete(system, f"Build the Trading DNA from this data:\n\n{trades_summary_text(trades, stats)}\n\nReturn ONLY JSON.")
    text = raw if isinstance(raw, str) else str(raw)
    try:
        m = re.search(r"\{[\s\S]*\}", text)
        if not m:
            return
        profile = json.loads(m.group(0))
        profile["user_id"] = user_id
        profile["updated_at"] = now_iso()
        profile["trade_count_at_build"] = len(trades)
        await db.profiles.update_one({"user_id": user_id}, {"$set": profile}, upsert=True)
    except Exception:
        logger.exception("rebuild_profile parse failed")

async def rebuild_profile_safe(user_id: str):
    """Background-safe wrapper: never raises (used in BackgroundTasks)."""
    try:
        await rebuild_profile(user_id)
    except Exception:
        logger.exception("rebuild_profile (bg) failed")

@api.post("/profile/build")
async def profile_build(user=Depends(get_current_user)):
    await rebuild_profile(user["id"])
    prof = await db.profiles.find_one({"user_id": user["id"]}, {"_id": 0})
    if not prof:
        return {"profile": None, "message": "Need at least 3 trades to build profile."}
    return {"profile": prof}

@api.get("/profile")
async def profile_get(user=Depends(get_current_user)):
    prof = await db.profiles.find_one({"user_id": user["id"]}, {"_id": 0})
    return {"profile": prof}

# ---------- AI Pre-trade Decision (Green/Yellow/Red) ----------
@api.post("/ai/precheck")
async def ai_precheck(body: PrecheckIn, user=Depends(get_current_user)):
    trades = await db.trades.find({"user_id": user["id"]}, {"_id": 0}).sort("traded_at", -1).to_list(5000)
    stats = build_stats(trades)
    profile = await db.profiles.find_one({"user_id": user["id"]}, {"_id": 0})

    # Quick deterministic conditional-stat lookup so AI has anchored data
    same_pair = [t for t in trades if t["pair"] == body.pair.upper()]
    same_session = [t for t in trades if t["session"] == body.session]
    same_day = [t for t in trades if t["day"] == body.day]
    same_combo = [t for t in trades if t["pair"] == body.pair.upper() and t["session"] == body.session and t["day"] == body.day]

    def winrate(arr):
        if not arr:
            return None
        w = sum(1 for x in arr if x["pnl"] > 0)
        return round(100 * w / len(arr), 1)

    # Recent losing streak detection
    losing_streak = 0
    for t in trades[:10]:
        if t["pnl"] < 0:
            losing_streak += 1
        else:
            break

    facts = {
        "pair_winrate": winrate(same_pair), "pair_n": len(same_pair),
        "session_winrate": winrate(same_session), "session_n": len(same_session),
        "day_winrate": winrate(same_day), "day_n": len(same_day),
        "combo_winrate": winrate(same_combo), "combo_n": len(same_combo),
        "overall_winrate": stats.get("win_rate", 0),
        "current_losing_streak": losing_streak,
    }

    system = (
        "You are a forex prop firm AI co-pilot. Given a trader's PROPOSED setup, their historical stats, "
        "and conditional win rates, return a traffic-light verdict: GREEN (take), YELLOW (caution), RED (stop). "
        "Rules of thumb: GREEN if pair/session/day winrates are clearly above overall winrate (n>=3). "
        "YELLOW if winrate near overall or sample size thin. RED if winrate clearly below overall, OR losing streak >= 2 AND historically poor recovery, OR pair-session-day combo win rate < 40%. "
        "Cite SPECIFIC numbers from the facts. Be decisive. "
        "Return ONLY valid JSON: "
        "{\"verdict\":\"GREEN|YELLOW|RED\",\"headline\":\"one short sentence\","
        "\"reasoning\":\"2-3 sentences citing exact numbers\","
        "\"historical_winrate\":\"e.g. 42% (n=12)\","
        "\"recommendation\":\"specific action\",\"confidence\":0-100}"
    )
    payload = (
        f"PROPOSED: {body.pair} {body.direction} {body.session} {body.day} RR={body.rr} notes={body.setup_notes or 'n/a'}\n"
        f"FACTS: {json.dumps(facts)}\n"
        f"PROFILE: {json.dumps({k: profile.get(k) for k in ('personality_type','risk_profile','losing_habits','strengths')}) if profile else 'n/a'}\n"
        f"OVERALL STATS: PF={stats.get('profit_factor')} winrate={stats.get('win_rate')}% trades={stats.get('total_trades')}\n"
        "Return ONLY JSON."
    )
    chat = make_chat(f"precheck-{user['id']}-{uuid.uuid4()}", system)
    raw = await groq_complete(system, payload)
    text = raw if isinstance(raw, str) else str(raw)
    m = re.search(r"\{[\s\S]*\}", text)
    if m:
        try:
            out = json.loads(m.group(0))
            out["facts"] = facts
            return out
        except Exception:
            pass
    return {"verdict": "YELLOW", "headline": "Insufficient data", "reasoning": text[:300], "historical_winrate": "n/a", "recommendation": "Trade small.", "confidence": 30, "facts": facts}

@api.post("/overrides")
async def log_override(body: OverrideIn, user=Depends(get_current_user)):
    await db.overrides.insert_one({
        "id": str(uuid.uuid4()),
        "user_id": user["id"],
        "verdict": body.verdict,
        "pair": body.pair,
        "session": body.session,
        "day": body.day,
        "created_at": now_iso(),
        "trade_id": None,
        "outcome": None,  # set after a follow-up trade evaluates this
    })
    return {"ok": True}

@api.get("/overrides/stats")
async def override_stats(user=Depends(get_current_user)):
    overrides = await db.overrides.find({"user_id": user["id"]}, {"_id": 0}).to_list(1000)
    # Compute "AI was right N times" by matching each RED/YELLOW override to the user's
    # next trade on the SAME pair/session/day — if that trade lost, AI was right.
    trades = await db.trades.find({"user_id": user["id"]}, {"_id": 0}).sort("traded_at", 1).to_list(5000)
    ai_correct = 0
    matched = 0
    for ov in overrides:
        if ov["verdict"] == "GREEN":
            continue
        ts = [t for t in trades if t["created_at"] > ov["created_at"]
              and t["pair"] == ov["pair"] and t["session"] == ov["session"] and t["day"] == ov["day"]]
        if not ts:
            continue
        matched += 1
        if ts[0]["pnl"] <= 0:
            ai_correct += 1
    return {
        "total_overrides": len([o for o in overrides if o["verdict"] != "GREEN"]),
        "matched": matched,
        "ai_was_right": ai_correct,
    }

# ---------- Auto-rebuild on trade create ----------

# =========================================================
#               CHALLENGE TRACKER
# =========================================================

class ChallengeIn(BaseModel):
    firm_name: str = Field(min_length=1, max_length=60)
    account_size: float = Field(gt=0)
    daily_loss_limit_pct: float = Field(gt=0, le=100)
    max_drawdown_pct: float = Field(gt=0, le=100)
    profit_target_pct: float = Field(gt=0, le=100)
    min_trading_days: int = Field(ge=0, default=0)
    total_days: int = Field(gt=0, default=30)
    start_date: str  # ISO date

@api.post("/challenges")
async def create_challenge(body: ChallengeIn, user=Depends(get_current_user)):
    doc = body.model_dump()
    doc.update({
        "id": str(uuid.uuid4()),
        "user_id": user["id"],
        "status": "active",
        "active": True,
        "created_at": now_iso(),
    })
    await db.challenges.insert_one(doc)
    doc.pop("_id", None)
    return doc

@api.get("/challenges")
async def list_challenges(user=Depends(get_current_user)):
    return await db.challenges.find({"user_id": user["id"]}, {"_id": 0}).sort("created_at", -1).to_list(50)

@api.delete("/challenges/{cid}")
async def delete_challenge(cid: str, user=Depends(get_current_user)):
    res = await db.challenges.delete_one({"id": cid, "user_id": user["id"]})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Challenge not found")
    return {"ok": True}

@api.get("/challenges/active/progress")
async def challenge_progress(user=Depends(get_current_user)):
    ch = await db.challenges.find_one({"user_id": user["id"], "active": True}, {"_id": 0}, sort=[("created_at", -1)])
    if not ch:
        return {"challenge": None}
    return await _compute_challenge_progress(ch, user["id"])

@api.get("/challenges/{cid}/progress")
async def challenge_progress_by_id(cid: str, user=Depends(get_current_user)):
    ch = await db.challenges.find_one({"id": cid, "user_id": user["id"]}, {"_id": 0})
    if not ch:
        return {"challenge": None}
    return await _compute_challenge_progress(ch, user["id"])

async def _compute_challenge_progress(ch: dict, user_id: str):
    start = ch["start_date"][:10]
    q = await _challenge_trade_query(user_id, ch["id"])
    trades = await db.trades.find(q, {"_id": 0}).sort("traded_at", 1).to_list(5000)
    account = ch["account_size"]
    daily_limit_usd = account * ch["daily_loss_limit_pct"] / 100
    max_dd_usd = account * ch["max_drawdown_pct"] / 100
    target_usd = account * ch["profit_target_pct"] / 100

    # Group P&L by day
    by_day = {}
    days_traded_set = set()
    cumulative = 0.0
    peak = 0.0
    breached_max_dd = False
    breached_daily = False
    worst_day_pnl = 0.0
    for t in trades:
        d = t["traded_at"][:10]
        days_traded_set.add(d)
        by_day[d] = by_day.get(d, 0.0) + t["pnl"]
        cumulative += t["pnl"]
        peak = max(peak, cumulative)
        if peak - cumulative > max_dd_usd:
            breached_max_dd = True
    for d, p in by_day.items():
        if p < worst_day_pnl:
            worst_day_pnl = p
        if -p > daily_limit_usd:
            breached_daily = True

    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    today_pnl = by_day.get(today, 0.0)
    today_used_pct = round(100 * (-today_pnl) / daily_limit_usd, 1) if daily_limit_usd > 0 else 0
    if today_used_pct < 0:
        today_used_pct = 0
    progress_pct = round(100 * cumulative / target_usd, 1) if target_usd > 0 else 0
    dd_used_pct = round(100 * (peak - cumulative) / max_dd_usd, 1) if max_dd_usd > 0 else 0

    # Determine status
    status_v = "active"
    if breached_max_dd or breached_daily:
        status_v = "failed"
    elif cumulative >= target_usd and len(days_traded_set) >= ch.get("min_trading_days", 0):
        status_v = "passed"
    if status_v != ch.get("status"):
        await db.challenges.update_one({"id": ch["id"]}, {"$set": {"status": status_v}})

    # Days remaining
    try:
        start_dt = datetime.fromisoformat(start)
        days_elapsed = (datetime.now(timezone.utc).date() - start_dt.date()).days
    except Exception:
        days_elapsed = 0
    days_remaining = max(0, ch["total_days"] - days_elapsed)

    # Pass probability: blend of progress, dd headroom, daily safety, win rate, days pressure
    headroom = max(0, 100 - dd_used_pct)
    daily_safety = max(0, 100 - today_used_pct)
    progress_score = min(100, max(0, progress_pct))
    wins = sum(1 for t in trades if t["pnl"] > 0)
    win_rate = round(100 * wins / len(trades), 1) if trades else 0
    if status_v == "passed":
        pass_prob = 100
    elif status_v == "failed":
        pass_prob = 0
    else:
        pass_prob = round(0.40 * progress_score + 0.25 * headroom + 0.15 * daily_safety + 0.20 * win_rate, 1)
        pass_prob = max(0, min(100, pass_prob))

    # Pace explanation
    remaining_target = target_usd - cumulative
    if status_v == "passed":
        pace = "Target reached. Hold discipline through your remaining days to lock the pass."
    elif status_v == "failed":
        pace = "Challenge breached. Treat this as a debrief and reset on a fresh account."
    elif len(days_traded_set) == 0:
        pace = "Log a few trades and the AI will project your pace to target."
    else:
        avg_daily = cumulative / len(days_traded_set)
        if avg_daily <= 0:
            pace = "Your daily average is negative right now — tighten risk before chasing the target."
        elif remaining_target <= 0:
            pace = "You've cleared the profit target. Protect it."
        else:
            days_needed = math.ceil(remaining_target / avg_daily)
            if days_needed > days_remaining and days_remaining > 0:
                pace = f"At your current pace you won't reach the target before the deadline — you need bigger green days, not more of the same."
            else:
                pace = f"At your current pace you'll hit the profit target in {days_needed} more trading day{'s' if days_needed != 1 else ''}."

    return {
        "challenge": ch,
        "metrics": {
            "cumulative_pnl": round(cumulative, 2),
            "target_usd": round(target_usd, 2),
            "max_dd_usd": round(max_dd_usd, 2),
            "daily_limit_usd": round(daily_limit_usd, 2),
            "progress_pct": progress_pct,
            "dd_used_pct": dd_used_pct,
            "today_used_pct": today_used_pct,
            "today_pnl": round(today_pnl, 2),
            "worst_day_pnl": round(worst_day_pnl, 2),
            "win_rate": win_rate,
            "days_traded": len(days_traded_set),
            "days_elapsed": days_elapsed,
            "days_remaining": days_remaining,
            "status": status_v,
            "breached_daily": breached_daily,
            "breached_max_dd": breached_max_dd,
            "pass_probability": pass_prob,
            "pace_explanation": pace,
        }
    }

# =========================================================
#               METAAPI MT4/MT5 SYNC
# =========================================================

class MetaApiSyncIn(BaseModel):
    token: str = Field(min_length=10)
    account_id: str = Field(min_length=1)
    region: str = Field(default="new-york")  # new-york | london | singapore
    days: int = Field(default=180, ge=1, le=730)

@api.post("/metaapi/sync")
async def metaapi_sync(body: MetaApiSyncIn, bg: BackgroundTasks, user=Depends(get_current_user)):
    base = f"https://mt-client-api-v1.{body.region}.agiliumtrade.ai"
    end = datetime.now(timezone.utc)
    start = end - timedelta(days=body.days)
    url = f"{base}/users/current/accounts/{body.account_id}/history-deals/time/{start.isoformat()}/{end.isoformat()}"
    try:
        async with httpx.AsyncClient(timeout=30) as cli:
            r = await cli.get(url, headers={"auth-token": body.token})
        if r.status_code != 200:
            raise HTTPException(status_code=400, detail=f"MetaApi error {r.status_code}: {r.text[:200]}")
        deals = r.json()
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"MetaApi unreachable: {str(e)[:200]}")

    # Pair deals into trades: match position id with opening + closing deal
    by_position = {}
    for d in deals:
        pid = d.get("positionId") or d.get("orderId") or d.get("id")
        by_position.setdefault(pid, []).append(d)

    docs = []
    days_en = ["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"]

    def session_from_hour(h: int) -> str:
        if 7 <= h < 12:
            return "London"
        if 12 <= h < 17:
            return "Overlap"
        if 17 <= h < 22:
            return "New York"
        return "Asia"

    for pid, ds in by_position.items():
        ds = sorted(ds, key=lambda x: x.get("time", ""))
        opens = [x for x in ds if x.get("entryType") == "DEAL_ENTRY_IN"]
        closes = [x for x in ds if x.get("entryType") in ("DEAL_ENTRY_OUT", "DEAL_ENTRY_OUT_BY")]
        if not opens or not closes:
            continue
        o, c = opens[0], closes[-1]
        try:
            opened_at = datetime.fromisoformat(o["time"].replace("Z","+00:00"))
        except Exception:
            opened_at = datetime.now(timezone.utc)
        symbol = (o.get("symbol") or c.get("symbol") or "").upper().replace("/", "")
        if not symbol:
            continue
        direction = "long" if (o.get("type") == "DEAL_TYPE_BUY") else "short"
        pnl = sum(float(x.get("profit", 0) or 0) + float(x.get("swap", 0) or 0) + float(x.get("commission", 0) or 0) for x in ds)
        docs.append({
            "id": str(uuid.uuid4()),
            "user_id": user["id"],
            "traded_at": opened_at.isoformat(),
            "day": days_en[opened_at.weekday()],
            "session": session_from_hour(opened_at.hour),
            "pair": symbol,
            "direction": direction,
            "entry_price": float(o.get("price", 0) or 0),
            "exit_price": float(c.get("price", 0) or 0),
            "lots": float(o.get("volume", 0) or 0),
            "pnl": round(pnl, 2),
            "rr": None,
            "notes": f"MetaApi import · position {pid}",
            "created_at": now_iso(),
            "imported": True,
            "metaapi_position_id": str(pid),
        })

    # Dedupe against existing imports
    if docs:
        existing = await db.trades.find(
            {"user_id": user["id"], "metaapi_position_id": {"$in": [d["metaapi_position_id"] for d in docs]}},
            {"metaapi_position_id": 1}
        ).to_list(10000)
        seen = {e.get("metaapi_position_id") for e in existing}
        docs = [d for d in docs if d["metaapi_position_id"] not in seen]
        if docs:
            await db.trades.insert_many(docs)
            bg.add_task(rebuild_profile_safe, user["id"])

    return {"imported": len(docs), "total_deals": len(deals)}

class RecapIn(BaseModel):
    start_date: Optional[str] = None  # ISO YYYY-MM-DD; defaults to today
    end_date: Optional[str] = None
    platform: Literal["twitter", "instagram", "telegram"] = "twitter"
    tone: Literal["honest", "hype", "educational"] = "honest"

@api.post("/ai/recap")
async def ai_recap(body: RecapIn, user=Depends(get_current_user)):
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    start = (body.start_date or today)[:10]
    end = (body.end_date or today)[:10]
    trades = await db.trades.find(
        {"user_id": user["id"], "traded_at": {"$gte": start, "$lte": end + "T23:59:59"}},
        {"_id": 0},
    ).sort("traded_at", 1).to_list(500)
    if not trades:
        return {"text": "", "stats": None, "message": "No trades in that range."}

    wins = [t for t in trades if t["pnl"] > 0]
    pnl = round(sum(t["pnl"] for t in trades), 2)
    stats = {
        "trades": len(trades),
        "wins": len(wins),
        "losses": len(trades) - len(wins),
        "win_rate": round(100 * len(wins) / len(trades), 1),
        "pnl": pnl,
        "pairs": list({t["pair"] for t in trades}),
    }

    platform_rules = {
        "twitter": "MAX 280 chars. Punchy. Use line breaks. End with @traderskom. 0-2 emojis allowed.",
        "instagram": "150-220 words. Story-style. 3-5 line breaks. Hashtags at the end (#forex #propfirm #trading #ftmo).",
        "telegram": "Concise broadcast. Markdown allowed. 6-10 lines. Use bullet points.",
    }
    tone_rules = {
        "honest": "Brutally honest. Mention losses without sugar-coating.",
        "hype": "Energetic, confident — but never lie about results.",
        "educational": "Frame each trade as a learning point. What worked, what didn't.",
    }
    system = (
        "You are a forex trader's social media ghostwriter for @traderskom. "
        "Write a session recap from real journal data. NEVER invent numbers. "
        f"Platform: {body.platform.upper()} — {platform_rules[body.platform]} "
        f"Tone: {body.tone.upper()} — {tone_rules[body.tone]} "
        "Return ONLY the post text. No preamble, no JSON, no quotes."
    )
    detail = "\n".join([f"{t['traded_at'][:10]} {t['pair']} {t['direction']} {t['session']} pnl=${t['pnl']}" for t in trades])
    chat = make_chat(f"recap-{user['id']}-{uuid.uuid4()}", system)
    raw = await groq_complete(
        system,
        f"STATS: {json.dumps(stats)}\nTRADES:\n{detail}\n\nWrite the {body.platform} recap now.",
        json_mode=False, temperature=0.8,
    )
    text = raw if isinstance(raw, str) else str(raw)
    return {"text": text.strip().strip('"'), "stats": stats, "range": {"start": start, "end": end}}

app.include_router(api)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get("CORS_ORIGINS", "*").split(","),
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s")
logger = logging.getLogger(__name__)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
