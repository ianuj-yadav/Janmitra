# JanMitra AI — Test Plan & Test Cases

| Field | Value |
|---|---|
| Document ID | JM-TST-010 |
| Version | 1.0 |
| Date | 2026-08-21 |
| Related SRS | `02_SRS.md` (JM-SRS-001) |
| Owner | JanMitra AI QA / Team |

## Table of Contents

1. Introduction & Objectives
2. Test Strategy
3. Test Scope
4. Test Environment & Tools
5. Unit Testing (with sample pytest code)
6. Integration Testing
7. API Testing (with sample request/response)
8. UI / E2E Testing
9. Performance Testing (Locust)
10. Security Testing (OWASP ZAP)
11. Test Cases (detailed table)
12. Defect Management & Exit Criteria

---

# 1. Introduction & Objectives

This test plan defines the approach for verifying and validating **JanMitra AI** — an AI-powered assistant for Indian government schemes (chat, eligibility, OCR documents, voice, translation, forms, officer dashboard, notifications, knowledge base).

**Objectives**

- Verify all functional requirements (FR-001 to FR-1103) in the SRS.
- Validate non-functional targets: chat < 3 s, OCR < 10 s, eligibility < 2 s, 500 concurrent users, < 1% error rate.
- Ensure security and privacy: JWT handling, rate limiting, Aadhaar masking, DPDP compliance.
- Provide confidence for the hackathon demo within a 10–14 day delivery window.

# 2. Test Strategy

- **Pyramid:** many fast unit tests (eligibility rules, auth, validators), targeted integration/API tests, a thin layer of E2E UI journeys, plus non-functional (performance, security) suites.
- **Shift-left:** tests run in GitHub Actions on every PR; lint + unit + API tests are merge gates.
- **AI-specific strategy:** because LLM output is non-deterministic, test the *pipeline*, not exact strings — assert structure (fields present), grounding (cited scheme exists in KB), latency bounds, and guardrail behavior. Use seeded, deterministic scheme rules for the eligibility engine (fully unit-testable).
- **Test data:** seeded scheme catalog (PM-Kisan, PMAY, Ayushman Bharat, Mudra, scholarships), sample documents (synthetic Aadhaar/PAN images with fake numbers), multilingual query sets per language.

# 3. Test Scope

**In scope:** Auth & RBAC; scheme catalog; chat/RAG; eligibility engine; document analyzer (OCR/validators); voice pipeline (with mocked STT/TTS in CI, real STT in staging); translation; form fill; officer dashboard; notifications; KB ingestion pipeline; performance; security.

**Out of scope:** Third-party LLM/Whisper provider internals; real government portal integrations (none exist); native mobile apps; penetration testing beyond automated ZAP scans.

**Test items & approach**

| Module | Unit | Integration | API | UI/E2E | Perf | Security |
|---|---|---|---|---|---|---|
| Auth | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ |
| Chat/RAG | partial (intent router) | ✔ (mocked LLM) | ✔ | ✔ | ✔ | ✔ |
| Eligibility | ✔ | ✔ | ✔ | ✔ | ✔ | — |
| Documents/OCR | ✔ (validators) | ✔ | ✔ | ✔ | ✔ | ✔ |
| Voice | — | ✔ (mocked) | ✔ | manual | ✔ | — |
| i18n/Translation | ✔ | ✔ | ✔ | ✔ | — | — |
| Forms | ✔ | ✔ | ✔ | ✔ | — | ✔ |
| Dashboard | — | ✔ | ✔ | ✔ | ✔ | ✔ |
| Notifications | ✔ (trigger logic) | ✔ | ✔ | ✔ | — | — |
| KB Ingestion | ✔ (chunker) | ✔ | ✔ | ✔ | ✔ | ✔ |

# 4. Test Environment & Tools

| Purpose | Tool |
|---|---|
| Unit & integration (backend) | pytest, pytest-asyncio, httpx (ASGI test client), coverage.py |
| Frontend unit | Vitest / React Testing Library |
| API functional | pytest + httpx; Postman/Newman (exploratory) |
| E2E / UI | Playwright (Chromium, WebKit, mobile viewport) |
| Performance / load | Locust |
| Security | OWASP ZAP (baseline + active scan), `bandit` (SAST) |
| CI | GitHub Actions |
| Defect tracking | GitHub Issues |

Environments: `local` (docker-compose: Postgres+pgvector, Redis, Fake LLM mock), `staging` (Render, real Gemini/OpenAI keys), `demo/prod`. CI uses an LLM mock server so tests are deterministic and free.

# 5. Unit Testing

Coverage target: ≥ 80% on `eligibility/` and `auth/` modules; ≥ 60% overall backend.

## 5.1 Sample: Eligibility Engine (`tests/unit/test_eligibility.py`)

```python
import pytest
from app.eligibility.engine import EligibilityEngine, CitizenProfile
from app.eligibility.validators import validate_profile


@pytest.fixture
def engine(scheme_catalog):
    return EligibilityEngine(scheme_catalog)


@pytest.fixture
def farmer_profile():
    return CitizenProfile(
        age=42, gender="male", annual_income=90000, occupation="farmer",
        state="Punjab", category="general", education="primary",
        disability=False, is_farmer=True, is_student=False,
    )


class TestProfileValidation:
    def test_valid_profile_passes(self, farmer_profile):
        assert validate_profile(farmer_profile).ok is True

    def test_negative_income_rejected(self, farmer_profile):
        farmer_profile.annual_income = -1
        result = validate_profile(farmer_profile)
        assert result.ok is False
        assert "annual_income" in result.errors

    def test_age_out_of_range_rejected(self, farmer_profile):
        farmer_profile.age = 130
        assert validate_profile(farmer_profile).ok is False

    def test_invalid_state_rejected(self, farmer_profile):
        farmer_profile.state = "Atlantis"
        result = validate_profile(farmer_profile)
        assert "state" in result.errors


class TestEligibilityMatching:
    def test_farmer_matches_pm_kisan(self, engine, farmer_profile):
        results = engine.evaluate(farmer_profile)
        match = results.get("pm-kisan")
        assert match is not None
        assert match.status == "eligible"
        assert any("farmer" in r.lower() for r in match.reasons)
        assert match.documents  # required docs listed

    def test_income_above_threshold_blocks_pmay(self, engine):
        profile = CitizenProfile(
            age=35, gender="female", annual_income=25_00_000,
            occupation="salaried", state="Delhi", category="general",
            education="graduate", disability=False, is_farmer=False, is_student=False,
        )
        results = engine.evaluate(profile)
        assert results.get("pmay").status == "not_eligible"
        assert any("income" in r.lower() for r in results.get("pmay").reasons)

    def test_student_scholarship_match(self, engine, student_profile):
        results = engine.evaluate(student_profile)
        assert any(s.category == "scholarship" and s.status == "eligible"
                   for s in results.values())

    def test_near_miss_reports_unmet_criterion(self, engine, farmer_profile):
        farmer_profile.age = 16  # below PM-Kisan minimum
        results = engine.evaluate(farmer_profile)
        assert "age" in " ".join(results.get("pm-kisan").reasons).lower()

    def test_no_matches_returns_empty_with_suggestions(self, engine):
        profile = CitizenProfile(
            age=70, gender="male", annual_income=50_00_000,
            occupation="retired", state="Goa", category="general",
            education="postgraduate", disability=False, is_farmer=False, is_student=False,
        )
        results = engine.evaluate(profile)
        assert results.eligible == []
        assert results.suggestions is not None
```

## 5.2 Sample: Auth (`tests/unit/test_auth.py`)

```python
import pytest
from datetime import timedelta
from app.auth.security import (
    hash_password, verify_password, create_access_token,
    create_refresh_token, decode_token, rotate_refresh,
)


class TestPasswords:
    def test_hash_roundtrip(self):
        h = hash_password("JanMitra@123")
        assert h != "JanMitra@123"
        assert verify_password("JanMitra@123", h) is True

    def test_wrong_password_fails(self):
        assert verify_password("wrong", hash_password("JanMitra@123")) is False


class TestTokens:
    def test_access_token_roundtrip(self):
        token = create_access_token({"sub": "user-1", "role": "citizen"})
        payload = decode_token(token)
        assert payload["sub"] == "user-1"
        assert payload["role"] == "citizen"

    def test_expired_token_rejected(self):
        token = create_access_token({"sub": "user-1"},
                                    expires=timedelta(seconds=-1))
        with pytest.raises(Exception):
            decode_token(token)

    def test_tampered_token_rejected(self):
        token = create_access_token({"sub": "user-1"})
        with pytest.raises(Exception):
            decode_token(token[:-2] + "xx" if token[-2:] != "xx" else token[:-2] + "yy")

    def test_refresh_rotation_invalidates_old(self, db_session, user_factory):
        refresh = create_refresh_token(user_factory(id=1))
        new = rotate_refresh(db_session, refresh)
        assert new != refresh
        with pytest.raises(Exception):
            rotate_refresh(db_session, refresh)  # reuse detected


class TestAadhaarMasking:
    def test_mask_shows_last4(self):
        from app.documents.masking import mask_aadhaar
        assert mask_aadhaar("1234 5678 9012") == "XXXX XXXX 9012"

    def test_verhoeff_invalid_flagged(self):
        from app.documents.validators import aadhaar_checksum_ok
        assert aadhaar_checksum_ok("123456789012") is False
```

# 6. Integration Testing

Test real components together (DB, Redis, mocked LLM):

1. **Auth flow:** register → login → access protected endpoint → refresh → logout revocation.
2. **Chat pipeline:** query → intent router → Knowledge agent (real pgvector with seeded chunks, mocked LLM returns templated answer) → response persisted with confidence.
3. **Eligibility + notifications:** save profile → result stored → new-match notification created.
4. **Document pipeline:** upload sample file → OCR (Tesseract fixture image) → extract → mask → completeness report.
5. **KB ingestion:** upload PDF fixture → job runs (OCR → chunk → embed with fake embedder) → chunks retrievable via similarity search.
6. **Voice pipeline (mocked STT/TTS):** audio fixture → transcript stub → pipeline → TTS stub returns audio blob; assertions on orchestration and error paths.

```python
# tests/integration/test_chat_flow.py
async def test_chat_persists_and_cites(client, auth_headers, seeded_kb):
    resp = await client.post("/api/v1/chat", headers=auth_headers,
        json={"message": "PM Kisan ke liye kaun eligible hai?", "language": "hi"})
    assert resp.status_code == 200
    body = resp.json()
    assert body["answer"]
    assert body["sources"], "RAG answers must cite sources"
    assert body["confidence"] >= 0
    # persisted
    history = await client.get("/api/v1/chat/history", headers=auth_headers)
    assert history.json()["total"] >= 1
```

# 7. API Testing

All endpoints under `/api/v1`. Sample: eligibility check.

**Request**

```http
POST /api/v1/eligibility/check HTTP/1.1
Host: api.janmitra.example
Authorization: Bearer <access_token>
Content-Type: application/json

{
  "age": 42,
  "gender": "male",
  "annual_income": 90000,
  "occupation": "farmer",
  "state": "Punjab",
  "category": "general",
  "education": "primary",
  "disability": false,
  "is_farmer": true,
  "is_student": false
}
```

**Response 200**

```json
{
  "result_id": "er_9f21c",
  "eligible": [
    {
      "scheme_id": "pm-kisan",
      "scheme_name": "PM Kisan Samman Nidhi",
      "status": "eligible",
      "reasons": ["Active farmer with landholding", "Age above 18", "Income below exclusion limit"],
      "documents": ["Aadhaar", "Land records", "Bank passbook"],
      "apply_link": "https://pmkisan.gov.in",
      "deadline": null
    }
  ],
  "not_eligible": [
    {
      "scheme_id": "pmay",
      "status": "not_eligible",
      "reasons": ["Already owns a pucca house as per profile"]
    }
  ],
  "suggestions": []
}
```

**Response 422 (invalid input)**

```json
{
  "detail": [
    {"loc": ["body", "age"], "msg": "Input should be between 0 and 120", "type": "value_error"}
  ]
}
```

Other API checks: register/login/refresh (200/401/422), RBAC (`GET /api/v1/admin/analytics` → 403 for citizen), chat streaming (SSE chunks), document upload (multipart, 413/415 paths), notifications list.

# 8. UI / E2E Testing (Playwright)

Journeys (Chromium + mobile viewport):

```typescript
// e2e/eligibility.spec.ts
import { test, expect } from "@playwright/test";

test("citizen checks eligibility and sees PM-Kisan", async ({ page }) => {
  await page.goto("/eligibility");
  await page.getByLabel("Age").fill("42");
  await page.getByLabel("Annual Income (₹)").fill("90000");
  await page.getByLabel("State").selectOption("Punjab");
  await page.getByLabel("Occupation").selectOption("farmer");
  await page.getByRole("button", { name: /check eligibility/i }).click();
  await expect(page.getByText(/PM Kisan/i)).toBeVisible({ timeout: 5000 });
  await expect(page.getByText(/required documents/i)).toBeVisible();
});
```

Also covered: register→login, chat send & streamed answer renders, voice button visible with mic-permission denied prompt, language switcher localizes header, officer dashboard blocked for citizen (403 UI), notification badge increments.

# 9. Performance Testing (Locust)

Targets (from SRS §5.1):

| Scenario | Target |
|---|---|
| Chat full response | p95 < 3 s |
| OCR per document | p95 < 10 s |
| Eligibility check | p95 < 2 s |
| Concurrency | 500 users, error rate < 1% |
| Page LCP (4G) | < 2.5 s |

```python
# locustfile.py
from locust import HttpUser, task, between

class CitizenUser(HttpUser):
    wait_time = between(1, 3)

    def on_start(self):
        self.client.post("/api/v1/auth/login", json={
            "phone": "9999999999", "password": "LoadTest@1"})

    @task(3)
    def chat(self):
        with self.client.post("/api/v1/chat", json={
            "message": "schemes for farmers in Punjab",
            "language": "en"}, catch_response=True) as r:
            if r.elapsed.total_seconds() > 3:
                r.failure(f"chat too slow: {r.elapsed}")

    @task(2)
    def eligibility(self):
        self.client.post("/api/v1/eligibility/check", json={
            "age": 40, "gender": "female", "annual_income": 120000,
            "occupation": "farmer", "state": "Bihar", "category": "obc",
            "education": "primary", "disability": False,
            "is_farmer": True, "is_student": False})

    @task(1)
    def schemes(self):
        self.client.get("/api/v1/schemes?state=Punjab&category=agriculture")
```

Run: `locust -H https://staging.janmitra.example -u 500 -r 25 -t 10m`. Pass criteria: p95 latencies within targets, error rate < 1%, no 5xx under load, Redis cache hit ratio > 50% for repeated scheme queries.

# 10. Security Testing

Tool: OWASP ZAP (baseline in CI on staging URL; active scan pre-demo), plus `bandit` SAST and dependency audit (`pip-audit`, `npm audit`).

Checks:

1. **AuthZ:** citizen token → `/api/v1/admin/*` returns 403; user A cannot read user B's documents/history (IDOR).
2. **AuthN:** expired/tampered JWT → 401; logout revokes refresh; 5 failed logins → 15-min lockout.
3. **Rate limits:** > 60 req/min per IP → 429; guest chat > 10/day → registration prompt.
4. **Injection:** SQLi attempt in chat/search inputs stored/escaped harmlessly; XSS payload in scheme names rendered as text.
5. **Aadhaar privacy:** full Aadhaar never appears in API responses, DB columns, or logs (grep test on logs after doc upload); masked format `XXXX XXXX 9012`.
6. **Transport:** HTTPS enforced, HSTS on; no mixed content.
7. **Headers:** CSP, X-Content-Type-Options, X-Frame-Options present.
8. **Uploads:** `.exe` renamed to `.jpg` rejected; 15 MB file → 413; path traversal filenames sanitized.
9. **Secrets:** no secrets in client bundle (`next build` output scanned) or repo history.
10. **DPDP:** consent captured at registration; account deletion removes personal data within SLA.

# 11. Test Cases

Priority: P1 = critical, P2 = high, P3 = medium.

| ID | Module | Description | Steps | Expected Result | Priority |
|---|---|---|---|---|---|
| TC-001 | Auth | Register with valid data | Open register; fill name/phone/password/state/language; submit | Account created; user logged in; redirect to home | P1 |
| TC-002 | Auth | Register with duplicate phone | Register with existing phone | Inline error "account exists"; no account created | P1 |
| TC-003 | Auth | Login with valid credentials | Enter correct phone+password | 200; access + refresh tokens issued | P1 |
| TC-004 | Auth | Login with wrong password | Enter wrong password | 401 generic error; no token | P1 |
| TC-005 | Auth | Account lockout | Fail login 5 times | Account locked 15 min message | P2 |
| TC-006 | Auth | Expired access token | Call API with expired token | 401; client silently refreshes | P1 |
| TC-007 | Auth | Refresh rotation/reuse | Use refresh token twice | Second use rejected (reuse detected) | P1 |
| TC-008 | Auth | Logout revokes session | Logout; replay refresh token | 401 | P2 |
| TC-009 | Auth | RBAC citizen→admin API | Citizen token calls `/admin/analytics` | 403 | P1 |
| TC-010 | Chat | Text scheme query | Ask "schemes for farmers in Punjab" | Answer with ≥1 scheme + sources; < 3 s | P1 |
| TC-011 | Chat | Hindi query | Ask in Hindi | Answer grounded, language-consistent | P1 |
| TC-012 | Chat | Out-of-knowledge query | Ask about a non-existent scheme | Honest fallback; no fabricated details | P1 |
| TC-013 | Chat | Off-topic/unsafe input | Send profanity | Polite guardrail response | P2 |
| TC-014 | Chat | Multi-turn context | Follow-up "what documents for that?" | Context-aware answer referencing prior scheme | P2 |
| TC-015 | Chat | Guest rate limit | Guest sends 11+ chats | Limit message with register prompt | P2 |
| TC-016 | Chat | History persistence | Chat, logout, login, open history | Prior conversation listed | P3 |
| TC-017 | Eligibility | Farmer → PM-Kisan | Profile: farmer, 42, Punjab, ₹90k | PM-Kisan eligible with reasons + docs + link | P1 |
| TC-018 | Eligibility | Low-income → PMAY/Ayushman | Income ₹1.2L, category EWS | PMAY/Ayushman appear as eligible | P1 |
| TC-019 | Eligibility | Entrepreneur → Mudra | Occupation business, age 30 | Mudra Loan eligible | P2 |
| TC-020 | Eligibility | Invalid age | Submit age = 130 | 422 field error on age; no result | P1 |
| TC-021 | Eligibility | Invalid state | Submit state "Atlantis" | 422 error listing valid states | P2 |
| TC-022 | Eligibility | Near-miss reason | Income just above PMAY limit | not_eligible with specific income reason | P2 |
| TC-023 | Eligibility | Zero matches | Wealthy retired profile | Empty eligible list + suggestions | P3 |
| TC-024 | Documents | Upload valid Aadhaar image | Upload sample Aadhaar JPG | Type detected; masked extract; completeness OK | P1 |
| TC-025 | Documents | Upload PAN and validate pattern | Upload PAN card image | PAN `AAAAA9999A` extracted & validated | P1 |
| TC-026 | Documents | Missing-doc checklist | Analyze docs for PM-Kisan with only Aadhaar | Land records & bank passbook flagged missing | P1 |
| TC-027 | Documents | Oversized file | Upload 15 MB file | 413 with clear error | P2 |
| TC-028 | Documents | Wrong file type | Upload .exe | 415; file not stored | P2 |
| TC-029 | Documents | Invalid Aadhaar checksum | Aadhaar with bad checksum | Marked invalid, flagged to user | P2 |
| TC-030 | Documents | Illegible image | Upload blurred photo | "Retake" guidance; no false extraction | P2 |
| TC-031 | Documents | Delete uploaded document | Delete from document list | Record & file removed | P2 |
| TC-032 | Voice | Hindi voice query | Speak Hindi query via mic | Transcript → answer spoken in Hindi < 8 s | P1 |
| TC-033 | Voice | Empty audio | Tap mic and immediately stop | Friendly retry error | P2 |
| TC-034 | Voice | Mic permission denied | Deny browser permission | Instructions shown; no crash | P3 |
| TC-035 | i18n | Switch UI language | Switch to Tamil | Header/labels in Tamil; persists after reload | P2 |
| TC-036 | i18n | AI answer translation | English question, preference Tamil | Answer rendered in Tamil, scheme names preserved | P2 |
| TC-037 | Forms | Auto-fill from profile+docs | Open scheme form after doc analysis | Fields pre-filled; remaining fields highlighted | P2 |
| TC-038 | Forms | Download summary | Complete form, download | Summary file downloads; nothing auto-submitted | P3 |
| TC-039 | Dashboard | Officer analytics view | Login as officer, open dashboard | All widgets populated with aggregates | P1 |
| TC-040 | Dashboard | Citizen blocked | Login as citizen, navigate to /dashboard | 403 / access denied UI | P1 |
| TC-041 | Dashboard | Filter by state/date | Apply Punjab + last 7 days | Widgets update accordingly | P3 |
| TC-042 | Notifications | Deadline reminder created | Seed scheme deadline in 5 days; run scheduler job | Reminder appears in notification center | P2 |
| TC-043 | Notifications | New eligibility notification | Change profile to newly match a scheme | Notification created; badge increments | P2 |
| TC-044 | Notifications | Mark read | Open and mark notification read | Read state persists | P3 |
| TC-045 | KB | Ingest PDF | Admin uploads scheme PDF | Status queued→processing→indexed | P1 |
| TC-046 | KB | Corrupt PDF | Upload garbage .pdf | Job failed with readable reason | P2 |
| TC-047 | KB | Ingested content retrievable | After TC-045, chat about PDF content | Answer cites new content | P1 |
| TC-048 | Perf | Chat under load | Locust 500 users, chat task | p95 < 3 s, errors < 1% | P1 |
| TC-049 | Perf | OCR latency | Analyze 3 sample docs | Each < 10 s | P2 |
| TC-050 | Perf | Concurrent eligibility | 500 users eligibility task | p95 < 2 s, no 5xx | P2 |
| TC-051 | Security | ZAP baseline scan | Run ZAP against staging | No high-severity alerts | P1 |
| TC-052 | Security | Rate limit enforced | 70 req/min from one IP | 429 after threshold | P2 |
| TC-053 | Security | IDOR on documents | User A requests user B's document | 403/404 | P1 |
| TC-054 | Security | Aadhaar not in logs | Upload Aadhaar; grep app logs | Only masked form present | P1 |
| TC-055 | Security | XSS in chat rendering | Send `<img src=x onerror=alert(1)>` | Rendered as text; no execution | P1 |
| TC-056 | Security | DPDP account deletion | Delete account, inspect DB | Personal rows purged within SLA | P2 |
| TC-057 | Admin | User management | Admin deactivates a user; user retries API | Login rejected; tokens invalid | P2 |
| TC-058 | Profile | Update profile fields | Change state/language | Saved; reflected in eligibility & UI | P3 |
| TC-059 | Agents | Agent failure fallback | Force Knowledge agent error | Graceful fallback message; no 500 | P2 |
| TC-060 | API | Response schema contract | Validate all endpoint responses against OpenAPI | All conform; docs current | P2 |

# 12. Defect Management & Exit Criteria

- Defects logged in GitHub Issues with severity (Blocker/Critical/Major/Minor), module tag, steps, environment.
- **Exit criteria:** all P1 test cases pass; zero open Blocker/Critical defects; Major defects ≤ 3 with workarounds; performance targets met on staging; ZAP scan clean of high-severity findings; demo script dry-run successful.

---

*Companion documents: `02_SRS.md` (requirements), `03_Architecture.md` (design).*
