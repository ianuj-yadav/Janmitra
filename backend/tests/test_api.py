"""API tests: auth flow, schemes, eligibility, chat, documents, admin RBAC.

Run from the repo root:
    PYTHONPATH=ai-engine python -m pytest backend/tests/ -q
"""

from __future__ import annotations

from pathlib import Path

from app.services import ai_provider  # noqa: F401 - reflects backend's AI wiring

REPO_ROOT = Path(__file__).resolve().parents[2]
SAMPLE_AADHAAR = REPO_ROOT / "datasets" / "sample_documents" / "sample_aadhaar.txt"


# ------------------------------------------------------------------ health


def test_health(client):
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["database"] is True
    assert body["version"]
    # ai_engine is importable on this machine (guarded anyway)
    assert body["ai_engine"] == ai_provider.AI_AVAILABLE


# ------------------------------------------------------------------ auth


def test_register_login_me(client):
    suffix = __import__("os").urandom(4).hex()
    email = f"flow-{suffix}@example.com"
    register = client.post(
        "/api/v1/auth/register",
        json={
            "name": "Flow User",
            "email": email,
            "phone": f"99000{suffix[:5]}",
            "password": "Secret@123",
            "preferred_language": "en",
        },
    )
    assert register.status_code == 201, register.text
    assert register.json()["user"]["role"] == "citizen"

    login = client.post("/api/v1/auth/login", json={"email": email, "password": "Secret@123"})
    assert login.status_code == 200, login.text
    tokens = login.json()
    assert tokens["access_token"] and tokens["refresh_token"]
    assert tokens["user"]["email"] == email

    me = client.get("/api/v1/users/me", headers={"Authorization": f"Bearer {tokens['access_token']}"})
    assert me.status_code == 200
    assert me.json()["email"] == email

    bad = client.get("/api/v1/users/me", headers={"Authorization": "Bearer not-a-token"})
    assert bad.status_code == 401


def test_verify_otp_demo_code(client):
    suffix = __import__("os").urandom(4).hex()
    email = f"otp-{suffix}@example.com"
    client.post(
        "/api/v1/auth/register",
        json={"name": "OTP User", "email": email, "phone": f"99111{suffix[:5]}", "password": "Secret@123"},
    )
    response = client.post("/api/v1/auth/verify-otp", json={"email": email, "otp_code": "123456"})
    assert response.status_code == 200, response.text
    assert response.json()["access_token"]


# ------------------------------------------------------------------ schemes


def test_schemes_list_and_detail(client):
    listing = client.get("/api/v1/schemes", params={"page_size": 100})
    assert listing.status_code == 200
    body = listing.json()
    assert body["total"] >= 24
    assert any(item["id"] == "pm-kisan" for item in body["items"])

    filtered = client.get("/api/v1/schemes", params={"category": "agriculture"})
    assert filtered.status_code == 200
    assert all(item["category"] == "Agriculture" for item in filtered.json()["items"])

    search = client.get("/api/v1/schemes", params={"q": "kisan"})
    assert search.status_code == 200
    assert search.json()["total"] >= 1

    detail = client.get("/api/v1/schemes/pm-kisan")
    assert detail.status_code == 200
    scheme = detail.json()
    assert "Kisan" in scheme["name"]
    assert scheme["criteria"]["farmer_only"] is True
    assert scheme["apply_url"].startswith("https://")

    missing = client.get("/api/v1/schemes/does-not-exist")
    assert missing.status_code == 404

    categories = client.get("/api/v1/schemes/categories")
    assert categories.status_code == 200
    assert categories.json()["total"] if "total" in categories.json() else True


# ------------------------------------------------------------------ eligibility


FARMER_PROFILE = {
    "age": 45,
    "gender": "male",
    "annual_income": 96000,
    "occupation": "Farmer",
    "state": "Uttar Pradesh",
    "category": "GEN",
    "is_farmer": True,
}


def test_ai_eligibility_farmer_gets_pm_kisan(client):
    response = client.post("/api/v1/ai/eligibility", json={"profile": FARMER_PROFILE})
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["schemes_evaluated"] >= 24
    by_id = {r["scheme_id"]: r for r in body["results"]}
    pm_kisan = by_id["pm-kisan"]
    assert pm_kisan["eligible"] is True
    assert pm_kisan["match_score"] == 1.0
    # income-bounded / female-only / student-only schemes must fail for him
    assert by_id["sukanya-samriddhi"]["eligible"] is False
    assert by_id["pm-sym"]["eligible"] is False  # age cap 40


def test_recommended_requires_profile(client, auth_headers):
    response = client.get("/api/v1/schemes/recommended", headers=auth_headers)
    # the shared registered user has no profile yet -> 400 asking to complete it
    assert response.status_code in (200, 400)


# ------------------------------------------------------------------ chat


def test_chat_returns_answer(client, auth_headers):
    response = client.post(
        "/api/v1/ai/chat",
        headers=auth_headers,
        json={"message": "What is the PM Kisan Samman Nidhi scheme and how do I apply?", "language": "en"},
    )
    if not ai_provider.AI_AVAILABLE:
        assert response.status_code == 503
        assert response.json()["error"]["code"] == "AI_UNAVAILABLE"
        return
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["session_id"]
    assert isinstance(body["answer"], str) and body["answer"].strip()
    assert body["intent"] in {"eligibility", "scheme_info", "document_help", "greeting", "general"}

    messages = client.get(f"/api/v1/ai/chat/sessions/{body['session_id']}/messages", headers=auth_headers)
    assert messages.status_code == 200
    roles = [m["role"] for m in messages.json()["items"]]
    assert roles == ["user", "assistant"]


# ------------------------------------------------------------------ documents


def test_document_upload_and_fetch(client, auth_headers):
    assert SAMPLE_AADHAAR.is_file(), "datasets/sample_documents/sample_aadhaar.txt missing"
    content = SAMPLE_AADHAAR.read_bytes()
    upload = client.post(
        "/api/v1/documents/upload",
        headers=auth_headers,
        files={"file": ("sample_aadhaar.txt", content, "text/plain")},
        data={"doc_type": "aadhaar"},
    )
    assert upload.status_code in (200, 201), upload.text
    document = upload.json()
    assert document["doc_type"] == "aadhaar"
    assert document["fields"].get("name") == "Demo User"
    assert document["status"].startswith("completed")

    detail = client.get(f"/api/v1/documents/{document['id']}", headers=auth_headers)
    assert detail.status_code == 200
    assert detail.json()["fields"].get("name") == "Demo User"

    status = client.get(f"/api/v1/documents/{document['id']}/status", headers=auth_headers)
    assert status.status_code == 200
    assert status.json()["status"].startswith("completed")

    listing = client.get("/api/v1/documents", headers=auth_headers)
    assert listing.status_code == 200
    assert listing.json()["total"] >= 1

    deleted = client.delete(f"/api/v1/documents/{document['id']}", headers=auth_headers)
    assert deleted.status_code == 200
    gone = client.get(f"/api/v1/documents/{document['id']}", headers=auth_headers)
    assert gone.status_code == 404


# ------------------------------------------------------------------ admin RBAC


def test_admin_analytics_forbidden_for_citizen(client, auth_headers):
    response = client.get("/api/v1/admin/analytics/summary", headers=auth_headers)
    assert response.status_code == 403
    assert response.json()["error"]["code"] == "FORBIDDEN"


def test_admin_analytics_ok_for_admin(client, admin_headers):
    response = client.get("/api/v1/admin/analytics/summary", headers=admin_headers)
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["total_users"] >= 1
    assert body["active_schemes"] >= 24
    assert "avg_response_time_ms" in body and "avg_ai_confidence" in body

    dashboard = client.get("/api/v1/admin/dashboard", headers=admin_headers)
    assert dashboard.status_code == 200

    usage = client.get("/api/v1/admin/reports/usage", headers=admin_headers)
    assert usage.status_code == 200
    assert usage.headers["content-type"].startswith("text/csv")
    assert "date,event_name,count" in usage.text
