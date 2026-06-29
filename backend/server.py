from fastapi import FastAPI, APIRouter, HTTPException, Depends, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
import uuid
import jwt
import bcrypt
from pathlib import Path
from pydantic import BaseModel, Field, EmailStr, ConfigDict
from typing import List, Optional, Literal
from datetime import datetime, timezone, timedelta
from emergentintegrations.llm.chat import LlmChat, UserMessage

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

# ---------- Config ----------
MONGO_URL = os.environ["MONGO_URL"]
DB_NAME = os.environ["DB_NAME"]
JWT_SECRET = os.environ["JWT_SECRET"]
JWT_ALGO = "HS256"
EMERGENT_LLM_KEY = os.environ["EMERGENT_LLM_KEY"]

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

@api.get("/auth/me")
async def me(user=Depends(get_current_user)):
    return user

# ---------- Trades Routes ----------
@api.post("/trades", response_model=TradeOut)
async def create_trade(body: TradeIn, user=Depends(get_current_user)):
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
    return doc

@api.get("/trades", response_model=List[TradeOut])
async def list_trades(user=Depends(get_current_user)):
    cur = db.trades.find({"user_id": user["id"]}, {"_id": 0}).sort("traded_at", -1)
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
async def get_stats(user=Depends(get_current_user)):
    trades = await db.trades.find({"user_id": user["id"]}, {"_id": 0}).to_list(5000)
    return build_stats(trades)

# ---------- AI Service ----------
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
    chat = make_chat(f"patterns-{user['id']}", system)
    msg = UserMessage(text=f"Analyze this trader's data:\n\n{trades_summary_text(trades, stats)}\n\nReturn ONLY the JSON. No prose, no markdown.")
    raw = await chat.send_message(msg)
    import json
    import re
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
    raw = await chat.send_message(UserMessage(text=setup))
    import json
    import re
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
