"""Backend regression tests for the Claude -> Groq migration (iteration 9).

Verifies all 5 AI endpoints return 200 with valid content via Groq, and
non-AI flows are unaffected by the switch.
"""
import os
import pytest
import requests

BASE_URL = os.environ["REACT_APP_BACKEND_URL"].rstrip("/") if os.environ.get("REACT_APP_BACKEND_URL") else None
if not BASE_URL:
    # Fallback: read from frontend/.env
    with open("/app/frontend/.env") as f:
        for line in f:
            if line.startswith("REACT_APP_BACKEND_URL="):
                BASE_URL = line.split("=", 1)[1].strip().rstrip("/")
                break

EMAIL = "test@copilot.dev"
PASSWORD = "test1234"


@pytest.fixture(scope="module")
def token():
    r = requests.post(f"{BASE_URL}/api/auth/login", json={"email": EMAIL, "password": PASSWORD}, timeout=20)
    assert r.status_code == 200, f"login failed: {r.status_code} {r.text}"
    return r.json()["token"]


@pytest.fixture(scope="module")
def auth(token):
    return {"Authorization": f"Bearer {token}"}


# ---------- AI endpoints (Groq-powered) ----------
class TestAIGroq:
    def test_patterns_returns_200_with_content(self, auth):
        r = requests.post(f"{BASE_URL}/api/ai/patterns", headers=auth, timeout=60)
        assert r.status_code == 200, f"patterns: {r.status_code} {r.text[:300]}"
        data = r.json()
        assert "patterns" in data and "summary" in data
        # If user has trades, expect non-empty patterns
        assert isinstance(data["patterns"], list)
        assert isinstance(data["summary"], str) and len(data["summary"]) > 0

    def test_advisor_returns_verdict(self, auth):
        body = {"pair": "EURUSD", "direction": "long", "session": "London", "day": "Tuesday", "rr": 2.0, "setup_notes": "breakout"}
        r = requests.post(f"{BASE_URL}/api/ai/advisor", headers=auth, json=body, timeout=60)
        assert r.status_code == 200, f"advisor: {r.status_code} {r.text[:300]}"
        data = r.json()
        assert data.get("verdict") in ("TAKE", "SKIP"), f"unexpected verdict: {data}"
        assert "reasoning" in data and isinstance(data["reasoning"], str)

    def test_precheck_returns_trafficlight(self, auth):
        body = {"pair": "EURUSD", "direction": "long", "session": "London", "day": "Tuesday", "rr": 2.0, "setup_notes": "pullback"}
        r = requests.post(f"{BASE_URL}/api/ai/precheck", headers=auth, json=body, timeout=60)
        assert r.status_code == 200, f"precheck: {r.status_code} {r.text[:300]}"
        data = r.json()
        assert data.get("verdict") in ("GREEN", "YELLOW", "RED"), f"unexpected verdict: {data}"
        assert "historical_winrate" in data
        assert "facts" in data  # server-injected deterministic facts

    def test_profile_build_returns_dna(self, auth):
        r = requests.post(f"{BASE_URL}/api/profile/build", headers=auth, timeout=60)
        assert r.status_code == 200, f"profile/build: {r.status_code} {r.text[:300]}"
        data = r.json()
        # Either has a profile, or a friendly message
        if data.get("profile"):
            p = data["profile"]
            assert "personality_type" in p and isinstance(p["personality_type"], str)
            assert "summary" in p
        else:
            assert "message" in data

    def test_recap_returns_caption(self, auth):
        body = {"start_date": "2025-01-01", "end_date": "2026-12-31", "platform": "twitter", "tone": "honest"}
        r = requests.post(f"{BASE_URL}/api/ai/recap", headers=auth, json=body, timeout=60)
        assert r.status_code == 200, f"recap: {r.status_code} {r.text[:300]}"
        data = r.json()
        # API likely returns {"caption": "..."} or similar string content
        assert any(isinstance(v, str) and len(v) > 10 for v in data.values()), f"no caption text in response: {data}"

    def test_no_402_budget_error_on_any_ai_endpoint(self, auth):
        """Explicit assertion that the Emergent budget error is gone."""
        endpoints = [
            ("POST", "/api/ai/patterns", None),
            ("POST", "/api/ai/advisor", {"pair": "EURUSD", "direction": "long", "session": "London", "day": "Tuesday", "rr": 2.0}),
            ("POST", "/api/ai/precheck", {"pair": "EURUSD", "direction": "long", "session": "London", "day": "Tuesday", "rr": 2.0}),
            ("POST", "/api/profile/build", None),
            ("POST", "/api/ai/recap", {"start_date": "2025-01-01", "end_date": "2026-12-31", "platform": "twitter", "tone": "honest"}),
        ]
        failures = []
        for method, ep, body in endpoints:
            r = requests.request(method, f"{BASE_URL}{ep}", headers=auth, json=body, timeout=60)
            if r.status_code == 402 and "budget" in r.text.lower():
                failures.append(f"{ep} -> 402 budget: {r.text[:200]}")
        assert not failures, f"Budget errors found: {failures}"


# ---------- Regression: non-AI endpoints ----------
class TestNonAIRegression:
    def test_stats(self, auth):
        r = requests.get(f"{BASE_URL}/api/stats", headers=auth, timeout=15)
        assert r.status_code == 200
        assert "total_trades" in r.json()

    def test_trades(self, auth):
        r = requests.get(f"{BASE_URL}/api/trades", headers=auth, timeout=15)
        assert r.status_code == 200
        assert isinstance(r.json(), list)

    def test_challenges(self, auth):
        r = requests.get(f"{BASE_URL}/api/challenges", headers=auth, timeout=15)
        assert r.status_code == 200

    def test_challenge_active_progress(self, auth):
        r = requests.get(f"{BASE_URL}/api/challenges/active/progress", headers=auth, timeout=15)
        assert r.status_code in (200, 404)

    def test_waitlist_public(self):
        r = requests.post(f"{BASE_URL}/api/waitlist", json={"email": "TEST_iter9@example.com"}, timeout=15)
        assert r.status_code == 200
        assert r.json().get("ok") is True

    def test_forgot_password_healthy(self):
        r = requests.post(f"{BASE_URL}/api/auth/forgot-password", json={"email": EMAIL}, timeout=15)
        assert r.status_code < 500
