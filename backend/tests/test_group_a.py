"""Backend tests for Group A: waitlist, multi-challenge, per-challenge scoping, pass probability."""
import os
import pytest
import requests
import uuid
from datetime import datetime, timezone, timedelta

def _load_backend_url():
    v = os.environ.get("REACT_APP_BACKEND_URL")
    if v:
        return v.rstrip("/")
    # fallback: read /app/frontend/.env
    try:
        with open("/app/frontend/.env") as f:
            for ln in f:
                if ln.startswith("REACT_APP_BACKEND_URL"):
                    return ln.split("=", 1)[1].strip().rstrip("/")
    except Exception:
        pass
    raise RuntimeError("REACT_APP_BACKEND_URL not set")

BASE_URL = _load_backend_url()
EMAIL = "test@copilot.dev"
PASSWORD = "test1234"


@pytest.fixture(scope="module")
def token():
    r = requests.post(f"{BASE_URL}/api/auth/login", json={"email": EMAIL, "password": PASSWORD})
    assert r.status_code == 200, r.text
    return r.json()["token"]


@pytest.fixture(scope="module")
def auth(token):
    return {"Authorization": f"Bearer {token}"}


# ---------- Waitlist ----------
class TestWaitlist:
    def test_valid_email(self):
        e = f"test_{uuid.uuid4().hex[:8]}@example.com"
        r = requests.post(f"{BASE_URL}/api/waitlist", json={"email": e})
        assert r.status_code == 200, r.text
        b = r.json()
        assert b["ok"] is True
        assert "@traderskom" in b["message"] or "list" in b["message"].lower()

    def test_dedupe_same_email(self):
        e = f"dedupe_{uuid.uuid4().hex[:6]}@example.com"
        r1 = requests.post(f"{BASE_URL}/api/waitlist", json={"email": e})
        r2 = requests.post(f"{BASE_URL}/api/waitlist", json={"email": e})
        assert r1.status_code == 200 and r2.status_code == 200

    def test_invalid_email_422(self):
        r = requests.post(f"{BASE_URL}/api/waitlist", json={"email": "not-an-email"})
        assert r.status_code == 422

    def test_no_auth_required(self):
        # explicitly no auth header
        r = requests.post(f"{BASE_URL}/api/waitlist", json={"email": f"noauth_{uuid.uuid4().hex[:5]}@x.com"})
        assert r.status_code == 200


# ---------- Multi-challenge ----------
class TestMultiChallenge:
    created_ids = []

    def _payload(self, firm="TEST_FTMO"):
        start = (datetime.now(timezone.utc) - timedelta(days=2)).strftime("%Y-%m-%d")
        return {
            "firm_name": firm,
            "account_size": 100000,
            "daily_loss_limit_pct": 5,
            "max_drawdown_pct": 10,
            "profit_target_pct": 10,
            "min_trading_days": 0,
            "total_days": 30,
            "start_date": start,
        }

    def test_create_two_active_challenges(self, auth):
        r1 = requests.post(f"{BASE_URL}/api/challenges", json=self._payload("TEST_FTMO_A"), headers=auth)
        assert r1.status_code == 200, r1.text
        c1 = r1.json()
        assert c1["active"] is True
        TestMultiChallenge.created_ids.append(c1["id"])

        r2 = requests.post(f"{BASE_URL}/api/challenges", json=self._payload("TEST_FTMO_B"), headers=auth)
        assert r2.status_code == 200
        c2 = r2.json()
        assert c2["active"] is True
        TestMultiChallenge.created_ids.append(c2["id"])

        # Verify both still active via GET
        rl = requests.get(f"{BASE_URL}/api/challenges", headers=auth)
        assert rl.status_code == 200
        all_ch = rl.json()
        actives = [c for c in all_ch if c.get("active") and c["id"] in TestMultiChallenge.created_ids]
        assert len(actives) == 2, "Creating 2nd challenge should NOT deactivate 1st"

    def test_progress_by_id_has_pass_probability(self, auth):
        cid = TestMultiChallenge.created_ids[0]
        r = requests.get(f"{BASE_URL}/api/challenges/{cid}/progress", headers=auth)
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["challenge"]["id"] == cid
        m = d["metrics"]
        assert "pass_probability" in m
        assert "win_rate" in m
        assert "pace_explanation" in m
        assert isinstance(m["pace_explanation"], str) and len(m["pace_explanation"]) > 5
        assert 0 <= m["pass_probability"] <= 100

    def test_active_progress_returns_most_recent(self, auth):
        r = requests.get(f"{BASE_URL}/api/challenges/active/progress", headers=auth)
        assert r.status_code == 200
        d = r.json()
        assert d.get("challenge") is not None
        # most recent created should be FTMO_B (last appended)
        assert d["challenge"]["id"] == TestMultiChallenge.created_ids[-1]

    def test_trades_scoped_by_challenge(self, auth):
        cid = TestMultiChallenge.created_ids[0]
        # Log a trade tagged to challenge
        trade = {
            "traded_at": datetime.now(timezone.utc).strftime("%Y-%m-%d"),
            "pair": "EURUSD",
            "direction": "long",
            "entry_price": 1.1000,
            "exit_price": 1.1020,
            "lots": 0.1,
            "session": "London",
            "day": "Monday",
            "rr": 2.0,
            "notes": "TEST scoped",
            "challenge_id": cid,
        }
        rc = requests.post(f"{BASE_URL}/api/trades", json=trade, headers=auth)
        assert rc.status_code == 200, rc.text
        trade_id = rc.json()["id"]

        # GET /trades?challenge_id=cid -> trade should appear
        rt = requests.get(f"{BASE_URL}/api/trades?challenge_id={cid}", headers=auth)
        assert rt.status_code == 200
        ids = [t["id"] for t in rt.json()]
        assert trade_id in ids

        # GET /stats?challenge_id=cid -> totals reflect at least this trade
        rs = requests.get(f"{BASE_URL}/api/stats?challenge_id={cid}", headers=auth)
        assert rs.status_code == 200
        s = rs.json()
        assert s["total_trades"] >= 1

        # cleanup
        requests.delete(f"{BASE_URL}/api/trades/{trade_id}", headers=auth)

    def test_cleanup_challenges(self, auth):
        for cid in TestMultiChallenge.created_ids:
            requests.delete(f"{BASE_URL}/api/challenges/{cid}", headers=auth)
