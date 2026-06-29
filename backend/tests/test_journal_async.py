"""Backend tests for async Journal Upload job flow."""
import os
import time
import pytest
import requests
from dotenv import load_dotenv

load_dotenv("/app/frontend/.env")
BASE_URL = os.environ["REACT_APP_BACKEND_URL"].rstrip("/")
PDF_PATH = "/tmp/upload_test/journal.pdf"
LOGIN_EMAIL = "test@copilot.dev"
LOGIN_PASSWORD = "test1234"


@pytest.fixture(scope="module")
def token():
    r = requests.post(
        f"{BASE_URL}/api/auth/login",
        json={"email": LOGIN_EMAIL, "password": LOGIN_PASSWORD},
        timeout=15,
    )
    assert r.status_code == 200, f"login failed: {r.status_code} {r.text}"
    data = r.json()
    assert "token" in data
    return data["token"]


@pytest.fixture(scope="module")
def auth_headers(token):
    return {"Authorization": f"Bearer {token}"}


def test_upload_returns_job_id_quickly(auth_headers):
    """POST /api/journal/upload must return job_id within ~5s."""
    assert os.path.exists(PDF_PATH), "sample PDF missing"
    with open(PDF_PATH, "rb") as f:
        files = {"file": ("journal.pdf", f, "application/pdf")}
        t0 = time.time()
        r = requests.post(
            f"{BASE_URL}/api/journal/upload",
            files=files,
            headers=auth_headers,
            timeout=20,
        )
        elapsed = time.time() - t0
    assert r.status_code == 200, f"upload failed: {r.status_code} {r.text}"
    body = r.json()
    assert "job_id" in body and body["job_id"]
    assert body.get("status") == "processing"
    assert elapsed < 8, f"upload returned in {elapsed:.1f}s (>8s — not async)"
    # stash for next test
    pytest.JOB_ID = body["job_id"]
    pytest.UPLOAD_ELAPSED = elapsed
    print(f"job_id={body['job_id']} returned in {elapsed:.2f}s")


def test_status_transitions_processing_to_done(auth_headers):
    """GET /api/journal/status/{job_id} transitions processing -> done with trades array."""
    job_id = getattr(pytest, "JOB_ID", None)
    assert job_id, "no job_id from upload test"
    deadline = time.time() + 240  # 4 min max
    seen_processing = False
    final = None
    while time.time() < deadline:
        r = requests.get(
            f"{BASE_URL}/api/journal/status/{job_id}",
            headers=auth_headers,
            timeout=15,
        )
        assert r.status_code == 200, f"status failed: {r.status_code} {r.text}"
        body = r.json()
        assert body["job_id"] == job_id
        if body["status"] == "processing":
            seen_processing = True
            time.sleep(3)
            continue
        final = body
        break
    assert final is not None, "job did not finish in 4 min"
    assert final["status"] == "done", f"final status: {final}"
    assert isinstance(final["trades"], list)
    assert final["count"] == len(final["trades"])
    assert final["count"] >= 20, f"expected ~50 trades, got {final['count']}"
    sample = final["trades"][0]
    for k in ("pair", "direction", "pnl", "traded_at"):
        assert k in sample, f"trade missing {k}: {sample}"
    pytest.EXTRACTED_TRADES = final["trades"]
    print(f"extracted {final['count']} trades; saw_processing={seen_processing}")


def test_status_returns_404_for_unknown_job(auth_headers):
    r = requests.get(
        f"{BASE_URL}/api/journal/status/does-not-exist-uuid",
        headers=auth_headers,
        timeout=10,
    )
    assert r.status_code == 404


def test_upload_requires_auth():
    with open(PDF_PATH, "rb") as f:
        files = {"file": ("journal.pdf", f, "application/pdf")}
        r = requests.post(f"{BASE_URL}/api/journal/upload", files=files, timeout=15)
    assert r.status_code in (401, 403)
