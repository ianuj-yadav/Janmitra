"""Shared test fixtures: isolated temp DB + uploads dir, TestClient, tokens."""

from __future__ import annotations

import os
import sys
import tempfile
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
BACKEND_ROOT = REPO_ROOT / "backend"
AI_ENGINE_ROOT = REPO_ROOT / "ai-engine"
for _p in (str(REPO_ROOT), str(BACKEND_ROOT), str(AI_ENGINE_ROOT)):
    if _p not in sys.path:
        sys.path.insert(0, _p)

_TMP = tempfile.mkdtemp(prefix="janmitra-backend-test-")
os.environ["DATABASE_URL"] = "sqlite:///" + (_TMP + "/test.db").replace("\\", "/")
os.environ["UPLOAD_DIR"] = _TMP
os.environ.setdefault("RAG_EMBEDDER", "hashing")

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.database import SessionLocal  # noqa: E402
from app.models import User  # noqa: E402
from backend.app.main import app  # noqa: E402


@pytest.fixture(scope="session")
def client():
    with TestClient(app) as test_client:  # context manager triggers startup/seed
        yield test_client


@pytest.fixture(scope="session")
def registered_user(client):
    """Register a fresh citizen and return (user_dict, access_token)."""
    suffix = os.urandom(4).hex()
    payload = {
        "name": "Test Citizen",
        "email": f"citizen-{suffix}@example.com",
        "phone": f"98765{suffix[:5]}",
        "password": "Secret@123",
        "preferred_language": "en",
    }
    response = client.post("/api/v1/auth/register", json=payload)
    assert response.status_code == 201, response.text
    login = client.post(
        "/api/v1/auth/login", json={"email": payload["email"], "password": payload["password"]}
    )
    assert login.status_code == 200, login.text
    body = login.json()
    return body["user"], body["access_token"]


@pytest.fixture(scope="session")
def auth_headers(registered_user):
    _, token = registered_user
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture(scope="session")
def admin_headers(client):
    """Promote a fresh user to admin directly in the DB, then log in."""
    suffix = os.urandom(4).hex()
    payload = {
        "name": "Test Admin",
        "email": f"admin-{suffix}@example.com",
        "phone": f"98111{suffix[:5]}",
        "password": "Admin@123",
    }
    response = client.post("/api/v1/auth/register", json=payload)
    assert response.status_code == 201, response.text
    db = SessionLocal()
    try:
        user = db.query(User).filter(User.email == payload["email"]).first()
        user.role = "admin"
        db.commit()
    finally:
        db.close()
    login = client.post(
        "/api/v1/auth/login", json={"email": payload["email"], "password": payload["password"]}
    )
    assert login.status_code == 200, login.text
    return {"Authorization": f"Bearer {login.json()['access_token']}"}
