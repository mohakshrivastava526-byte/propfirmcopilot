"""Verify AI endpoints surface budget-exceeded as HTTP 402 with the friendly message.

The Emergent LLM key budget is currently exhausted in this environment, so the
error path is reproducible by simply calling each AI endpoint with a valid auth
token. If the budget recovers, the endpoint will return 200 instead — both are
treated as PASS (the contract is "no 5xx, no generic crash, friendly message
when 402").
"""
import os
import pytest
import requests
from datetime import date, timedelta

# Read from frontend/.env (REACT_APP_BACKEND_URL is the public URL the user sees)
def _load_backend_url():
    url = os.environ.get("REACT_APP_BACKEND_URL")
    if url:
        return url.rstrip("/")
    try:
        with open("/app/frontend/.env") as f:
            for line in f:
                if line.startswith("REACT_APP_BACKEND_URL="):
                    return line.split("=", 1)[1].strip().rstrip("/")
    except Exception:
        pass
    raise RuntimeError("REACT_APP_BACKEND_URL not set")

BASE_URL = _load_backend_url()
API = f"{BASE_URL}/api"
EMAIL = "test@copilot.dev"
PASSWORD = "test1234"

BUDGET_MSG = "AI budget exceeded. Add balance under Profile → Universal Key, then try again."


@pytest.fixture(scope="module")
def token():
    r = requests.post(f"{API}/auth/login", json={"email": EMAIL, "password": PASSWORD}, timeout=15)
    assert r.status_code == 200, f"login failed: {r.status_code} {r.text}"
    tok = r.json().get("token") or r.json().get("access_token")
    assert tok, f"no token in login response: {r.json()}"
    return tok


@pytest.fixture(scope="module")
def auth_headers(token):
    return {"Authorization": f"Bearer {token}"}


def _assert_402_or_200(r, label):
    """Either budget is exceeded (402 w/ friendly msg) or AI recovered (2xx)."""
    assert r.status_code != 500, f"{label} returned 500 (should be 402 on budget): {r.text}"
    assert r.status_code != 502 or "AI service" in r.text, f"{label} bad 502 body: {r.text}"
    if r.status_code == 402:
        body = r.json()
        # FastAPI default error body is {"detail": "..."}
        detail = body.get("detail") if isinstance(body, dict) else None
        assert detail == BUDGET_MSG, f"{label} 402 detail mismatch: {detail!r}"
        return "budget_exceeded"
    if 200 <= r.status_code < 300:
        return "ok"
    pytest.fail(f"{label} unexpected status {r.status_code}: {r.text}")


# ---------------- AI endpoints ----------------
def test_ai_patterns_budget(auth_headers):
    r = requests.post(f"{API}/ai/patterns", headers=auth_headers, timeout=60)
    result = _assert_402_or_200(r, "/ai/patterns")
    print(f"/ai/patterns -> {r.status_code} ({result})")


def test_ai_advisor_budget(auth_headers):
    payload = {"pair": "EURUSD", "direction": "long", "session": "London", "day": "Monday", "rr": 2.0}
    r = requests.post(f"{API}/ai/advisor", json=payload, headers=auth_headers, timeout=60)
    result = _assert_402_or_200(r, "/ai/advisor")
    print(f"/ai/advisor -> {r.status_code} ({result})")


def test_ai_precheck_budget(auth_headers):
    payload = {
        "pair": "EURUSD", "direction": "long", "session": "London", "day": "Monday",
        "rr": 2.0, "setup_notes": "breakout retest",
    }
    r = requests.post(f"{API}/ai/precheck", json=payload, headers=auth_headers, timeout=60)
    result = _assert_402_or_200(r, "/ai/precheck")
    print(f"/ai/precheck -> {r.status_code} ({result})")


def test_ai_recap_budget(auth_headers):
    today = date.today()
    payload = {
        "start_date": (today - timedelta(days=30)).isoformat(),
        "end_date": today.isoformat(),
        "platform": "twitter",
        "tone": "honest",
    }
    r = requests.post(f"{API}/ai/recap", json=payload, headers=auth_headers, timeout=60)
    result = _assert_402_or_200(r, "/ai/recap")
    print(f"/ai/recap -> {r.status_code} ({result})")


def test_profile_build_budget(auth_headers):
    r = requests.post(f"{API}/profile/build", headers=auth_headers, timeout=60)
    result = _assert_402_or_200(r, "/profile/build")
    print(f"/profile/build -> {r.status_code} ({result})")


# ---------------- Regression: non-AI flows ----------------
def test_login_works(token):
    assert token  # already validated in fixture


def test_stats_unaffected(auth_headers):
    r = requests.get(f"{API}/stats", headers=auth_headers, timeout=20)
    assert r.status_code == 200, r.text
    assert "total_trades" in r.json()


def test_trades_unaffected(auth_headers):
    r = requests.get(f"{API}/trades", headers=auth_headers, timeout=20)
    assert r.status_code == 200, r.text
    assert isinstance(r.json(), (list, dict))


def test_challenges_unaffected(auth_headers):
    r = requests.get(f"{API}/challenges", headers=auth_headers, timeout=20)
    assert r.status_code == 200, r.text


def test_challenge_progress_unaffected(auth_headers):
    r = requests.get(f"{API}/challenges/active/progress", headers=auth_headers, timeout=20)
    assert r.status_code in (200, 404), r.text  # 404 ok if no active challenge


def test_waitlist_public_unaffected():
    r = requests.post(f"{API}/waitlist", json={"email": "TEST_budget_regress@example.com"}, timeout=15)
    assert r.status_code == 200, r.text
    assert r.json().get("ok") is True


def test_forgot_password_endpoint_unaffected():
    r = requests.post(f"{API}/auth/forgot-password", json={"email": EMAIL}, timeout=20)
    # Endpoint should never 5xx — typically 200 with generic ok
    assert r.status_code < 500, r.text
