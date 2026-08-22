# JanMitra AI — REST API Documentation

**Document:** 06_API_Documentation
**Version:** 1.0
**Last Updated:** 2026-08-21
**Base URL:** `https://api.janmitra.example.gov.in/api/v1`
**Stack:** FastAPI (Python 3.12) | Auth: JWT (access + refresh)

---

## Table of Contents

1. [Conventions](#1-conventions)
2. [Authentication](#2-authentication)
3. [Rate Limits](#3-rate-limits)
4. [Auth APIs](#4-auth-apis)
5. [User APIs](#5-user-apis)
6. [Scheme APIs](#6-scheme-apis)
7. [AI APIs](#7-ai-apis)
8. [OCR APIs](#8-ocr-apis)
9. [Notification APIs](#9-notification-apis)
10. [Admin APIs](#10-admin-apis)
11. [OpenAPI 3.0 Specification](#11-openapi-30-specification)

---

## 1. Conventions

- All requests/responses are JSON (`application/json`) unless the endpoint is `multipart/form-data` (uploads).
- All timestamps are ISO 8601 UTC: `"2026-08-21T09:30:00Z"`.
- IDs are UUIDs.
- **Error envelope** (all non-2xx responses):

```json
{
  "success": false,
  "error": {
    "code": "SCHEME_NOT_FOUND",
    "message": "Scheme with id 'abc' does not exist",
    "details": {}
  }
}
```

Common error codes: `VALIDATION_ERROR` (422), `UNAUTHORIZED` (401), `FORBIDDEN` (403), `NOT_FOUND` (404), `CONFLICT` (409), `RATE_LIMITED` (429), `INTERNAL_ERROR` (500), `UPSTREAM_AI_ERROR` (502).

- Language selection: `Accept-Language: hi` header (supports `hi, bn, ta, te, mr, gu, kn, ml, pa, or, en`) — localized text fields are returned accordingly.

- **Pagination**: list endpoints accept `page` (default 1) and `page_size` (default 20, max 100), and return:

```json
{
  "success": true,
  "data": { "items": [], "total": 1542, "page": 1, "page_size": 20, "total_pages": 78 }
}
```

---

## 2. Authentication

JWT bearer tokens issued by the Auth APIs.

```
Authorization: Bearer <access_token>
```

- **Access token**: 30-minute TTL. **Refresh token**: 30-day TTL (rotated on use), sent as `HttpOnly` cookie or in body.
- Auth endpoints are exempt from bearer requirement except `/auth/logout` and `/auth/refresh` (refresh token itself authenticates).

Roles: `citizen`, `officer`, `admin`, `super_admin`. Admin APIs require `admin` or `super_admin` unless noted.

---

## 3. Rate Limits

Applied per-IP for anonymous and per-user-id for authenticated requests (Redis sliding window). Exceeded limits return `429` with `Retry-After` header.

| Category | Endpoints | Limit |
|---|---|---|
| Auth (sensitive) | `/auth/login`, `/auth/register`, `/auth/forgot-password` | 5 / 5 min |
| Auth (normal) | `/auth/refresh`, `/auth/logout` | 30 / min |
| AI endpoints | `/ai/chat`, `/ai/translate`, `/ai/transcribe`, `/ai/eligibility`, `/ai/summarize` | 20 / min |
| OCR upload | `/ocr/documents` | 10 / hour |
| OCR status | `/ocr/documents/{id}` | 120 / min |
| Read endpoints | scheme list/detail, user profile, notifications | 120 / min |
| Admin endpoints | all `/admin/*` | 60 / min |
| Global | all | 1000 / hour |

Headers on every response: `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`.

---

## 4. Auth APIs

### 4.1 Register

`POST /auth/register` — Auth: None

```json
{
  "phone": "+919876543210",
  "full_name": "Ravi Kumar",
  "password": "Str0ng!Pass",
  "preferred_language": "hi",
  "otp_code": "123456"
}
```

`201 Created`

```json
{
  "success": true,
  "data": {
    "user": {
      "id": "3f6c1a2e-9b4d-4e8f-a1b2-c3d4e5f6a7b8",
      "phone": "+919876543210",
      "full_name": "Ravi Kumar",
      "role": "citizen",
      "preferred_language": "hi"
    },
    "access_token": "eyJhbGciOi...",
    "token_type": "bearer",
    "expires_in": 1800
  }
}
```

Errors: `409 CONFLICT` (phone exists), `422 VALIDATION_ERROR` (bad OTP / weak password), `429 RATE_LIMITED`.

### 4.2 Login

`POST /auth/login` — Auth: None

```json
{ "phone": "+919876543210", "password": "Str0ng!Pass" }
```

`200 OK`

```json
{
  "success": true,
  "data": {
    "user": { "id": "3f6c...", "role": "citizen", "full_name": "Ravi Kumar" },
    "access_token": "eyJhbGciOi...",
    "refresh_token": "d8f2c9a0-...",
    "token_type": "bearer",
    "expires_in": 1800
  }
}
```

Errors: `401 UNAUTHORIZED` (invalid credentials), `423` (account locked after 5 failures), `429`.

### 4.3 Refresh

`POST /auth/refresh` — Auth: refresh token (cookie or body)

```json
{ "refresh_token": "d8f2c9a0-..." }
```

`200 OK` — same shape as login response (refresh token rotated). Errors: `401` (expired/revoked), `409` (token reuse detected).

### 4.4 Logout

`POST /auth/logout` — Auth: Bearer

Body: `{}` — `200 OK` → `{ "success": true, "data": { "message": "Logged out" } }`. Revokes the provided refresh token family. Errors: `401`.

### 4.5 Forgot Password

`POST /auth/forgot-password` — Auth: None

```json
{ "phone": "+919876543210" }
```

`202 Accepted` → `{ "success": true, "data": { "message": "OTP sent if account exists" } }` (never reveals account existence). Errors: `429`.

### 4.6 Reset Password (companion)

`POST /auth/reset-password` — Auth: None

```json
{ "phone": "+919876543210", "otp_code": "123456", "new_password": "N3w!Pass" }
```

`200 OK` → `{ "success": true, "data": { "message": "Password updated" } }`. Errors: `401` (bad/expired OTP), `422`, `429`.

---

## 5. User APIs

### 5.1 Get Profile

`GET /users/me` — Auth: Bearer

`200 OK`

```json
{
  "success": true,
  "data": {
    "id": "3f6c...",
    "phone": "+919876543210",
    "email": null,
    "full_name": "Ravi Kumar",
    "role": "citizen",
    "date_of_birth": "1990-01-15",
    "gender": "male",
    "state": "Uttar Pradesh",
    "district": "Lucknow",
    "annual_income_inr": 96000,
    "caste_category": "OBC",
    "occupation": "Farmer",
    "preferred_language": "hi",
    "is_phone_verified": true,
    "created_at": "2026-01-10T08:00:00Z"
  }
}
```

### 5.2 Update Profile

`PATCH /users/me` — Auth: Bearer. Fields (all optional): `full_name`, `email`, `date_of_birth`, `gender`, `state`, `district`, `annual_income_inr`, `caste_category`, `occupation`, `preferred_language`.

`200 OK` — returns updated profile (same shape as 5.1). Errors: `422 VALIDATION_ERROR`, `409 CONFLICT` (email taken).

### 5.3 Get / Update Settings

`GET /users/me/settings` and `PATCH /users/me/settings` — Auth: Bearer

```json
{
  "notifications_enabled": true,
  "preferred_notification_channel": "whatsapp",
  "voice_enabled": true,
  "voice_language": "hi-IN",
  "theme": "system"
}
```

`200 OK` → `{ "success": true, "data": { ...settings } }`. Errors: `422`.

### 5.4 List My Documents

`GET /users/me/documents?page=1&page_size=20` — Auth: Bearer

`200 OK`

```json
{
  "success": true,
  "data": {
    "items": [
      {
        "id": "a1b2c3d4-...",
        "document_type": "aadhaar",
        "document_name": "Aadhaar Card",
        "file_name": "aadhaar_front.jpg",
        "status": "completed",
        "is_verified": true,
        "uploaded_at": "2026-03-02T11:20:00Z"
      }
    ],
    "total": 3, "page": 1, "page_size": 20, "total_pages": 1
  }
}
```

`DELETE /users/me/documents/{id}` — soft delete; `204 No Content`. Errors: `404`.

### 5.5 Chat History

`GET /users/me/chat/sessions?page=1&page_size=10` — Auth: Bearer

`200 OK`

```json
{
  "success": true,
  "data": {
    "items": [
      {
        "id": "s1e2...",
        "title": "PM-KISAN पात्रता",
        "language": "hi",
        "channel": "web",
        "message_count": 12,
        "last_message_at": "2026-08-20T14:05:00Z"
      }
    ],
    "total": 5, "page": 1, "page_size": 10, "total_pages": 1
  }
}
```

`GET /users/me/chat/sessions/{session_id}/messages?page=1` — Auth: Bearer — returns `chat_messages` items (role, content, sources, created_at). Errors: `404`.

### 5.6 Submit Feedback

`POST /users/me/feedback` — Auth: Optional (anonymous allowed)

```json
{ "type": "chat_response", "rating": 4, "comment": "उत्तर स्पष्ट था", "message_id": "m9n8..." }
```

`201 Created` → `{ "success": true, "data": { "id": "f1d2..." } }`. Errors: `422`.

---

## 6. Scheme APIs

### 6.1 List Schemes

`GET /schemes?page=1&page_size=20&sort=popular` — Auth: Optional (personalized if present). Sort: `popular` | `newest` | `deadline` | `name`.

`200 OK`

```json
{
  "success": true,
  "data": {
    "items": [
      {
        "id": "sc-001-...",
        "scheme_code": "PM-KISAN",
        "name": "PM Kisan Samman Nidhi",
        "category": { "id": "cat-7", "name": "Agriculture", "slug": "agriculture" },
        "department": "Ministry of Agriculture",
        "benefit_type": "cash",
        "benefit_amount": 6000,
        "benefit_frequency": "annual",
        "status": "active",
        "end_date": null,
        "view_count": 145230
      }
    ],
    "total": 1543, "page": 1, "page_size": 20, "total_pages": 78
  }
}
```

### 6.2 Search Schemes

`GET /schemes/search?q=किसान+सहायता&page=1` — Auth: Optional. Trigram + vector-assisted search.

`200 OK` — same shape as 6.1, items additionally include `"relevance_score": 0.92`. Errors: `422` (missing `q`).

### 6.3 Filter Schemes

`GET /schemes?category=agriculture&state=central&benefit_type=cash&min_benefit=1000&status=active&department=Ministry%20of%20Agriculture` — Auth: Optional. All filters combinable with `sort`, `page`, `page_size`. Response identical to 6.1. Errors: `422` (unknown filter key).

### 6.4 Scheme Detail

`GET /schemes/{scheme_id}` — Auth: Optional. Increments `view_count` (once per user/session per day).

`200 OK`

```json
{
  "success": true,
  "data": {
    "id": "sc-001-...",
    "scheme_code": "PM-KISAN",
    "name": "PM Kisan Samman Nidhi",
    "name_local": { "hi": "पीएम किसान सम्मान निधि", "ta": "பிஎம் கிசான்" },
    "description": "Income support of ₹6,000 per year...",
    "category": { "id": "cat-7", "name": "Agriculture" },
    "department": "Ministry of Agriculture",
    "state_scope": "central",
    "benefit_type": "cash",
    "benefit_amount": 6000,
    "benefit_frequency": "annual",
    "eligibility_summary": "Landholding farmer families...",
    "eligibility_criteria": [
      { "criterion_key": "land_holding_acres", "operator": "gt", "criterion_value": {"min": 0}, "is_mandatory": true, "description": "Must own cultivable land" }
    ],
    "documents_required": ["aadhaar", "land_records", "bank_passbook"],
    "application_url": "https://pmkisan.gov.in",
    "application_steps": ["Register on portal", "Aadhaar e-KYC", "Bank verification"],
    "start_date": "2019-02-24",
    "end_date": null,
    "status": "active",
    "statistics": { "view_count": 145230, "application_count": 89211, "avg_rating": 4.4 }
  }
}
```

Errors: `404 SCHEME_NOT_FOUND`.

### 6.5 Recommended Schemes

`GET /schemes/recommendations?limit=10` — Auth: Bearer. Uses profile + eligibility engine + recent chat context.

`200 OK`

```json
{
  "success": true,
  "data": {
    "items": [
      {
        "scheme_id": "sc-042-...",
        "name": "PM Awas Yojana (Grameen)",
        "match_score": 87.5,
        "status": "potentially_eligible",
        "reasons": ["Income within limit", "Rural household"],
        "missing": ["Valid income certificate"]
      }
    ],
    "generated_at": "2026-08-21T09:00:00Z"
  }
}
```

### 6.6 Trending Schemes

`GET /schemes/trending?period=7d&limit=10` — Auth: None. Periods: `24h` | `7d` | `30d`.

`200 OK` → `{ "success": true, "data": { "period": "7d", "items": [ { "scheme_id": "...", "name": "...", "view_count": 145230, "trend_delta": 12.4 } ] } }`.

### 6.7 Categories

`GET /schemes/categories` — Auth: None

`200 OK`

```json
{
  "success": true,
  "data": {
    "items": [
      { "id": "cat-1", "name": "Agriculture", "slug": "agriculture", "icon": "🌾", "scheme_count": 142, "children": [] },
      { "id": "cat-2", "name": "Health", "slug": "health", "icon": "🏥", "scheme_count": 96, "children": [ { "id": "cat-2a", "name": "Insurance", "slug": "insurance", "scheme_count": 21 } ] }
    ]
  }
}
```

---

## 7. AI APIs

### 7.1 Send Chat Message

`POST /ai/chat` — Auth: Bearer. Streams via SSE when `"stream": true`.

```json
{
  "session_id": "s1e2... (optional — creates new session)",
  "message": "मुझे PM आवास योजना के लिए आवेदन कैसे करना है?",
  "language": "hi",
  "channel": "web"
}
```

`200 OK` (non-streaming)

```json
{
  "success": true,
  "data": {
    "session_id": "s1e2...",
    "message_id": "m9n8...",
    "reply": "PM आवास योजना के लिए आवेदन करने हेतु निम्न चरण हैं: 1. ...",
    "sources": [
      { "scheme_id": "sc-042-...", "scheme_name": "PM Awas Yojana", "document_title": "PMAY-G Guidelines 2025", "score": 0.91 }
    ],
    "suggested_schemes": ["sc-042-..."],
    "language": "hi",
    "latency_ms": 1840
  }
}
```

Errors: `429 RATE_LIMITED`, `502 UPSTREAM_AI_ERROR`, `400` (invalid session).

### 7.2 Chat Session Management

- `POST /ai/chat/sessions` — Auth: Bearer — body `{ "title": "...", "language": "hi" }` → `201` session object.
- `GET /ai/chat/sessions/{session_id}` — Auth: Bearer → session with messages. Errors: `404`.
- `DELETE /ai/chat/sessions/{session_id}` — Auth: Bearer → `204` (soft delete). Errors: `404`.

### 7.3 Translate

`POST /ai/translate` — Auth: Bearer (also used internally by officers).

```json
{ "text": "आयु सीमा 60 वर्ष है", "source_language": "auto", "target_language": "en" }
```

`200 OK`

```json
{
  "success": true,
  "data": {
    "translated_text": "The age limit is 60 years",
    "source_language_detected": "hi",
    "target_language": "en",
    "confidence": 0.98
  }
}
```

Errors: `422` (unsupported language pair), `429`, `502`.

### 7.4 Transcribe / Voice

`POST /ai/transcribe` — Auth: Bearer. `multipart/form-data`: `audio` (file, webm/wav/mp3, max 10 MB), `language` (optional, e.g. `hi`).

`200 OK`

```json
{
  "success": true,
  "data": {
    "transcript": "मेरी आय पचास हजार रुपये है, मैं किस योजना का लाभ ले सकता हूँ?",
    "language_detected": "hi",
    "duration_seconds": 8.2,
    "engine": "whisper",
    "confidence": 0.94
  }
}
```

Errors: `413` (file too large), `415` (unsupported format), `429`, `502`.

### 7.5 Eligibility Check

`POST /ai/eligibility` — Auth: Bearer. Evaluates profile (or supplied overrides) against scheme rules; LLM generates the localized explanation.

```json
{
  "scheme_ids": ["sc-042-..."],
  "profile_overrides": { "annual_income_inr": 50000, "state": "Uttar Pradesh" },
  "use_uploaded_documents": true
}
```

`200 OK`

```json
{
  "success": true,
  "data": {
    "check_id": "ec-77-...",
    "schemes_evaluated": 1,
    "results": [
      {
        "scheme_id": "sc-042-...",
        "scheme_name": "PM Awas Yojana (Grameen)",
        "status": "documents_required",
        "match_score": 78.0,
        "matched_criteria": [ { "key": "annual_income_inr", "detail": "₹50,000 ≤ ₹3,00,000 limit" } ],
        "missing_criteria": [ { "key": "document:income_certificate", "description": "Upload a valid income certificate" } ],
        "explanation": "आपकी आय सीमा के अंतर्गत आती है। आय प्रमाणपत्र अपलोड करने पर आप पात्र होंगे।"
      }
    ],
    "created_at": "2026-08-21T09:12:00Z"
  }
}
```

Errors: `422` (unknown scheme id), `429`, `502`.

### 7.6 Summarize

`POST /ai/summarize` — Auth: Bearer.

```json
{ "text": "<long scheme guideline text>", "target_language": "hi", "max_words": 120 }
```

`200 OK` → `{ "success": true, "data": { "summary": "...", "target_language": "hi", "word_count": 112 } }`. Errors: `422`, `429`, `502`.

---

## 8. OCR APIs

### 8.1 Upload Document

`POST /ocr/documents` — Auth: Bearer. `multipart/form-data`:

| Field | Type | Required |
|---|---|---|
| file | binary (png/jpeg/pdf, ≤10 MB) | yes |
| document_type | string (`aadhaar` \| `pan` \| `income_certificate` \| `caste_certificate` \| ...) | yes |

`202 Accepted` (OCR is async via Redis task queue)

```json
{
  "success": true,
  "data": {
    "id": "ud-a1b2-...",
    "document_type": "aadhaar",
    "status": "pending",
    "file_name": "aadhaar_front.jpg",
    "estimated_processing_seconds": 15,
    "status_url": "/api/v1/ocr/documents/ud-a1b2-..."
  }
}
```

Errors: `413` (too large), `415` (unsupported type), `422` (invalid document_type), `429`.

### 8.2 OCR Status

`GET /ocr/documents/{document_id}` — Auth: Bearer (owner only)

`200 OK` — status `pending` | `processing`:

```json
{ "success": true, "data": { "id": "ud-a1b2-...", "status": "processing", "queued_ahead": 2 } }
```

Errors: `404`, `403 FORBIDDEN` (not owner).

### 8.3 Extracted Data

`GET /ocr/documents/{document_id}/extracted` — Auth: Bearer (owner or officer)

`200 OK` — status `completed`:

```json
{
  "success": true,
  "data": {
    "id": "edd-9f8e-...",
    "document_id": "ud-a1b2-...",
    "status": "completed",
    "extraction": {
      "fields": {
        "name": "RAVI KUMAR",
        "dob": "1990-01-15",
        "gender": "MALE",
        "aadhaar_last4": "1234"
      },
      "confidence_score": 0.94,
      "needs_review": false,
      "extraction_engine": "tesseract",
      "extracted_at": "2026-08-21T09:15:30Z"
    }
  }
}
```

Status `needs_review` returns partial fields with low-confidence flags; `failed` returns `"error": "UNREADABLE_DOCUMENT"`. Errors: `404`, `403`, `409 CONFLICT` (processing not finished).

`POST /ocr/documents/{document_id}/confirm` — Auth: Bearer — body `{ "fields": { corrected fields } }` → `200` confirmed extraction. Errors: `404`, `409`.

---

## 9. Notification APIs

### 9.1 List Notifications

`GET /notifications?page=1&page_size=20&unread_only=false` — Auth: Bearer

`200 OK`

```json
{
  "success": true,
  "data": {
    "items": [
      {
        "id": "n-01-...",
        "type": "deadline_alert",
        "channel": "in_app",
        "title": "आवेदन की अंतिम तिथि 31 अगस्त",
        "body": "PM आवास योजना हेतु आवेदन की अंतिम तिथि 31 अगस्त है।",
        "data": { "scheme_id": "sc-042-..." },
        "is_read": false,
        "created_at": "2026-08-20T06:00:00Z"
      }
    ],
    "unread_count": 4,
    "total": 32, "page": 1, "page_size": 20, "total_pages": 2
  }
}
```

### 9.2 Mark Read

- `PATCH /notifications/{id}/read` → `200 OK` `{ "success": true, "data": { "id": "n-01-...", "is_read": true } }`
- `POST /notifications/mark-all-read` → `200 OK` `{ "success": true, "data": { "updated": 4 } }`

Errors: `404`.

### 9.3 Preferences

`GET /notifications/preferences` — Auth: Bearer

```json
{
  "success": true,
  "data": {
    "channels": { "in_app": true, "push": true, "sms": true, "email": false, "whatsapp": true },
    "types": {
      "scheme_update": true, "deadline_alert": true, "application_status": true,
      "eligibility_match": true, "announcement": false
    },
    "quiet_hours": { "enabled": true, "start": "22:00", "end": "07:00" }
  }
}
```

`PATCH /notifications/preferences` — partial update of the same shape → `200` updated preferences. Errors: `422`.

---

## 10. Admin APIs

All require Bearer token with role `admin` or `super_admin` (unless noted `officer`). All mutations write to `audit_logs`. Errors on all: `401`, `403 FORBIDDEN`.

### 10.1 Analytics Summary

`GET /admin/analytics/summary?period=30d` — Auth: admin

`200 OK`

```json
{
  "success": true,
  "data": {
    "period": "30d",
    "totals": { "active_users": 48213, "new_users": 6120, "chat_sessions": 31240, "queries": 142300, "eligibility_checks": 18902, "documents_processed": 9410 },
    "languages": { "hi": 0.46, "en": 0.18, "bn": 0.11, "ta": 0.09, "te": 0.06, "other": 0.10 },
    "channels": { "web": 0.55, "mobile": 0.31, "whatsapp": 0.14 },
    "daily_active_users": [
      { "date": "2026-08-20", "count": 2104 }
    ],
    "avg_chat_latency_ms": 1720,
    "csat": 4.3
  }
}
```

### 10.2 Users List

`GET /admin/users?page=1&page_size=20&q=ravi&role=citizen&state=Uttar%20Pradesh&is_active=true&sort=created_at_desc` — Auth: admin

`200 OK`

```json
{
  "success": true,
  "data": {
    "items": [
      {
        "id": "3f6c...",
        "full_name": "Ravi Kumar",
        "phone": "+919876543210",
        "role": "citizen",
        "state": "Uttar Pradesh",
        "preferred_language": "hi",
        "is_active": true,
        "chat_sessions": 12,
        "eligibility_checks": 4,
        "created_at": "2026-01-10T08:00:00Z",
        "last_login_at": "2026-08-20T10:00:00Z"
      }
    ],
    "total": 48213, "page": 1, "page_size": 20, "total_pages": 2411
  }
}
```

`PATCH /admin/users/{id}` — body `{ "role": "officer", "is_active": false }` → `200` updated user. `super_admin` role change requires `super_admin` caller. Errors: `404`, `422`.

### 10.3 Scheme CRUD

**Create** — `POST /admin/schemes` — Auth: admin

```json
{
  "scheme_code": "UP-SCH-2026-014",
  "name": "UP Kanya Sumangala Yojana",
  "description": "Financial assistance for girl children...",
  "category_id": "cat-9",
  "department": "UP Women Welfare Dept",
  "state_scope": "Uttar Pradesh",
  "benefit_type": "cash",
  "benefit_amount": 25000,
  "benefit_frequency": "one_time",
  "eligibility_criteria": [
    { "criterion_key": "gender", "operator": "eq", "criterion_value": {"value": "female"}, "is_mandatory": true },
    { "criterion_key": "annual_income_inr", "operator": "lte", "criterion_value": {"max": 300000}, "is_mandatory": true }
  ],
  "documents_required": ["aadhaar", "income_certificate", "bank_passbook"],
  "application_url": "https://mksy.up.gov.in",
  "end_date": "2027-03-31"
}
```

`201 Created` → full scheme object (as 6.4). Errors: `409` (duplicate scheme_code), `422`.

**Read** — `GET /admin/schemes?status=active&q=...&page=1` → `200` paginated (includes inactive + admin-only stats).
**Update** — `PATCH /admin/schemes/{id}` — partial fields → `200`. Errors: `404`, `422`.
**Delete** — `DELETE /admin/schemes/{id}` — soft delete → `204`. Errors: `404`, `409 CONFLICT` (scheme has eligibility_results — use deactivate instead).

### 10.4 Reports

- `GET /admin/reports/usage?from=2026-07-01&to=2026-07-31&format=json|csv` → per-day usage, top queries, top schemes. `200` JSON or `text/csv` (CSV triggers `audit_logs` export entry).
- `GET /admin/reports/eligibility?scheme_id=...&period=30d` → eligibility funnel per scheme (`{"eligible": 4210, "documents_required": 1903, "not_eligible": 820}`).
- `GET /admin/reports/feedback?period=30d` → CSAT trends, low-rating chat samples.

Errors: `422` (bad range), `404`.

### 10.5 Dashboard Stats

`GET /admin/dashboard` — Auth: admin or officer

`200 OK`

```json
{
  "success": true,
  "data": {
    "live": { "active_sessions": 342, "queries_per_minute": 87, "ocr_in_queue": 12 },
    "today": { "new_users": 204, "chats": 1103, "eligibility_checks": 640, "documents_processed": 318 },
    "top_schemes": [ { "scheme_id": "sc-001-...", "name": "PM-KISAN", "views": 2104 } ],
    "top_queries": [ { "text": "मुझे कौन सी योजना मिल सकती है", "count": 892 } ],
    "pending_document_verifications": 27,
    "system": { "db_connections": 42, "redis_memory_mb": 210, "ai_error_rate_24h": 0.004 }
  }
}
```

### 10.6 Knowledge Base Management (admin)

- `POST /admin/knowledge/documents` — register a source document for RAG ingestion (`{ "title": "...", "source_url": "...", "scheme_id": "...", "language": "en" }`) → `202` (async chunk+embed). 
- `GET /admin/knowledge/documents` — list with chunk counts and ingestion status.
- `DELETE /admin/knowledge/documents/{id}` — deactivate + exclude chunks from retrieval → `204`.

Errors: `409` (duplicate content_hash), `404`.

---

## 11. OpenAPI 3.0 Specification

Core endpoints; served live at `/api/v1/openapi.json` and Swagger UI at `/api/v1/docs` (FastAPI auto-generated spec is a superset of this).

```yaml
openapi: 3.0.3
info:
  title: JanMitra AI API
  description: AI-powered assistant for Indian government schemes (DPI)
  version: 1.0.0
servers:
  - url: https://api.janmitra.example.gov.in/api/v1
  - url: http://localhost:8000/api/v1

tags:
  - name: Auth
  - name: Users
  - name: Schemes
  - name: AI
  - name: OCR
  - name: Notifications
  - name: Admin

components:
  securitySchemes:
    bearerAuth:
      type: http
      scheme: bearer
      bearerFormat: JWT
  parameters:
    page:
      name: page
      in: query
      schema: { type: integer, minimum: 1, default: 1 }
    pageSize:
      name: page_size
      in: query
      schema: { type: integer, minimum: 1, maximum: 100, default: 20 }
    acceptLanguage:
      name: Accept-Language
      in: header
      schema: { type: string, default: hi }
  schemas:
    Error:
      type: object
      properties:
        success: { type: boolean, example: false }
        error:
          type: object
          properties:
            code: { type: string }
            message: { type: string }
            details: { type: object }
    Paginated:
      type: object
      properties:
        items:
          type: array
          items: {}
        total: { type: integer }
        page: { type: integer }
        page_size: { type: integer }
        total_pages: { type: integer }
    User:
      type: object
      properties:
        id: { type: string, format: uuid }
        phone: { type: string }
        full_name: { type: string }
        role: { type: string, enum: [citizen, officer, admin, super_admin] }
        preferred_language: { type: string }
        is_active: { type: boolean }
        created_at: { type: string, format: date-time }
    AuthTokens:
      type: object
      properties:
        access_token: { type: string }
        refresh_token: { type: string }
        token_type: { type: string, example: bearer }
        expires_in: { type: integer, example: 1800 }
    SchemeSummary:
      type: object
      properties:
        id: { type: string, format: uuid }
        scheme_code: { type: string }
        name: { type: string }
        category: { type: object }
        department: { type: string }
        benefit_type: { type: string }
        benefit_amount: { type: number, nullable: true }
        status: { type: string }
        view_count: { type: integer }
    ChatReply:
      type: object
      properties:
        session_id: { type: string, format: uuid }
        message_id: { type: string, format: uuid }
        reply: { type: string }
        sources: { type: array, items: { type: object } }
        language: { type: string }
        latency_ms: { type: integer }
    EligibilityResult:
      type: object
      properties:
        scheme_id: { type: string, format: uuid }
        status: { type: string, enum: [eligible, not_eligible, potentially_eligible, documents_required] }
        match_score: { type: number }
        matched_criteria: { type: array, items: { type: object } }
        missing_criteria: { type: array, items: { type: object } }
        explanation: { type: string }
    Notification:
      type: object
      properties:
        id: { type: string, format: uuid }
        type: { type: string }
        title: { type: string }
        body: { type: string }
        is_read: { type: boolean }
        created_at: { type: string, format: date-time }

security:
  - bearerAuth: []

paths:
  /auth/register:
    post:
      tags: [Auth]
      summary: Register a new citizen account
      security: []
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required: [phone, full_name, password, otp_code]
              properties:
                phone: { type: string, example: "+919876543210" }
                full_name: { type: string }
                password: { type: string, format: password }
                preferred_language: { type: string, default: hi }
                otp_code: { type: string }
      responses:
        "201":
          description: Created
          content:
            application/json:
              schema:
                type: object
                properties:
                  success: { type: boolean }
                  data:
                    type: object
                    properties:
                      user: { $ref: "#/components/schemas/User" }
                      access_token: { type: string }
        "409": { description: Phone already registered }
        "422": { description: Validation error }
  /auth/login:
    post:
      tags: [Auth]
      summary: Login with phone and password
      security: []
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required: [phone, password]
              properties:
                phone: { type: string }
                password: { type: string, format: password }
      responses:
        "200":
          description: OK
          content:
            application/json:
              schema:
                type: object
                properties:
                  success: { type: boolean }
                  data: { $ref: "#/components/schemas/AuthTokens" }
        "401": { description: Invalid credentials }
        "429": { description: Rate limited }
  /auth/refresh:
    post:
      tags: [Auth]
      summary: Rotate refresh token, issue new access token
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required: [refresh_token]
              properties:
                refresh_token: { type: string }
      responses:
        "200": { description: OK }
        "401": { description: Expired or revoked token }
  /auth/logout:
    post:
      tags: [Auth]
      summary: Revoke refresh token family
      responses:
        "200": { description: OK }
        "401": { description: Unauthorized }
  /auth/forgot-password:
    post:
      tags: [Auth]
      summary: Request password reset OTP
      security: []
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required: [phone]
              properties:
                phone: { type: string }
      responses:
        "202": { description: OTP sent if account exists }
        "429": { description: Rate limited }

  /users/me:
    get:
      tags: [Users]
      summary: Get current user profile
      responses:
        "200":
          description: OK
          content:
            application/json:
              schema:
                type: object
                properties:
                  success: { type: boolean }
                  data: { $ref: "#/components/schemas/User" }
        "401": { description: Unauthorized }
    patch:
      tags: [Users]
      summary: Update current user profile
      requestBody:
        content:
          application/json:
            schema: { $ref: "#/components/schemas/User" }
      responses:
        "200": { description: Updated }
        "422": { description: Validation error }
  /users/me/documents:
    get:
      tags: [Users]
      summary: List current user's uploaded documents
      parameters:
        - $ref: "#/components/parameters/page"
        - $ref: "#/components/parameters/pageSize"
      responses:
        "200":
          description: OK
          content:
            application/json:
              schema:
                allOf:
                  - $ref: "#/components/schemas/Paginated"
  /users/me/chat/sessions:
    get:
      tags: [Users]
      summary: List chat sessions for current user
      parameters:
        - $ref: "#/components/parameters/page"
        - $ref: "#/components/parameters/pageSize"
      responses:
        "200": { description: OK }

  /schemes:
    get:
      tags: [Schemes]
      summary: List and filter schemes
      security: []
      parameters:
        - $ref: "#/components/parameters/page"
        - $ref: "#/components/parameters/pageSize"
        - name: category
          in: query
          schema: { type: string }
        - name: state
          in: query
          schema: { type: string }
        - name: benefit_type
          in: query
          schema: { type: string }
        - name: sort
          in: query
          schema: { type: string, enum: [popular, newest, deadline, name], default: popular }
      responses:
        "200":
          description: OK
          content:
            application/json:
              schema:
                allOf:
                  - $ref: "#/components/schemas/Paginated"
                  - type: object
                    properties:
                      items:
                        type: array
                        items: { $ref: "#/components/schemas/SchemeSummary" }
  /schemes/search:
    get:
      tags: [Schemes]
      summary: Full-text / semantic scheme search
      security: []
      parameters:
        - name: q
          in: query
          required: true
          schema: { type: string }
        - $ref: "#/components/parameters/page"
      responses:
        "200": { description: OK }
        "422": { description: Missing query }
  /schemes/{scheme_id}:
    get:
      tags: [Schemes]
      summary: Scheme detail
      security: []
      parameters:
        - name: scheme_id
          in: path
          required: true
          schema: { type: string, format: uuid }
      responses:
        "200": { description: OK }
        "404": { description: Scheme not found }
  /schemes/recommendations:
    get:
      tags: [Schemes]
      summary: Personalized scheme recommendations
      parameters:
        - name: limit
          in: query
          schema: { type: integer, default: 10, maximum: 50 }
      responses:
        "200": { description: OK }
        "401": { description: Unauthorized }
  /schemes/trending:
    get:
      tags: [Schemes]
      summary: Trending schemes
      security: []
      parameters:
        - name: period
          in: query
          schema: { type: string, enum: [24h, 7d, 30d], default: 7d }
      responses:
        "200": { description: OK }
  /schemes/categories:
    get:
      tags: [Schemes]
      summary: Scheme category tree
      security: []
      responses:
        "200": { description: OK }

  /ai/chat:
    post:
      tags: [AI]
      summary: Send a chat message to the multi-agent assistant
      parameters:
        - $ref: "#/components/parameters/acceptLanguage"
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required: [message]
              properties:
                session_id: { type: string, format: uuid }
                message: { type: string }
                language: { type: string, default: hi }
                stream: { type: boolean, default: false }
      responses:
        "200":
          description: OK (or SSE stream when stream=true)
          content:
            application/json:
              schema:
                type: object
                properties:
                  success: { type: boolean }
                  data: { $ref: "#/components/schemas/ChatReply" }
        "429": { description: Rate limited }
        "502": { description: Upstream AI error }
  /ai/translate:
    post:
      tags: [AI]
      summary: Translate text between supported languages
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required: [text, target_language]
              properties:
                text: { type: string }
                source_language: { type: string, default: auto }
                target_language: { type: string }
      responses:
        "200": { description: OK }
        "422": { description: Unsupported language }
  /ai/transcribe:
    post:
      tags: [AI]
      summary: Speech-to-text (Whisper) for Indic languages
      requestBody:
        required: true
        content:
          multipart/form-data:
            schema:
              type: object
              required: [audio]
              properties:
                audio: { type: string, format: binary }
                language: { type: string }
      responses:
        "200": { description: OK }
        "413": { description: File too large }
        "415": { description: Unsupported format }
  /ai/eligibility:
    post:
      tags: [AI]
      summary: Run eligibility check against one or more schemes
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              properties:
                scheme_ids:
                  type: array
                  items: { type: string, format: uuid }
                profile_overrides: { type: object }
                use_uploaded_documents: { type: boolean, default: false }
      responses:
        "200":
          description: OK
          content:
            application/json:
              schema:
                type: object
                properties:
                  success: { type: boolean }
                  data:
                    type: object
                    properties:
                      check_id: { type: string, format: uuid }
                      results:
                        type: array
                        items: { $ref: "#/components/schemas/EligibilityResult" }
        "422": { description: Unknown scheme id }
  /ai/summarize:
    post:
      tags: [AI]
      summary: Summarize long text
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required: [text]
              properties:
                text: { type: string }
                target_language: { type: string, default: hi }
                max_words: { type: integer, default: 120 }
      responses:
        "200": { description: OK }

  /ocr/documents:
    post:
      tags: [OCR]
      summary: Upload a document for OCR extraction
      requestBody:
        required: true
        content:
          multipart/form-data:
            schema:
              type: object
              required: [file, document_type]
              properties:
                file: { type: string, format: binary }
                document_type:
                  type: string
                  enum: [aadhaar, pan, income_certificate, caste_certificate, domicile_certificate, ration_card, driving_license, passport, voter_id, bank_passbook, other]
      responses:
        "202": { description: Accepted for async processing }
        "413": { description: File too large }
        "415": { description: Unsupported format }
  /ocr/documents/{document_id}:
    get:
      tags: [OCR]
      summary: Get OCR processing status
      parameters:
        - name: document_id
          in: path
          required: true
          schema: { type: string, format: uuid }
      responses:
        "200": { description: OK }
        "404": { description: Not found }
  /ocr/documents/{document_id}/extracted:
    get:
      tags: [OCR]
      summary: Get extracted OCR data
      parameters:
        - name: document_id
          in: path
          required: true
          schema: { type: string, format: uuid }
      responses:
        "200": { description: OK }
        "403": { description: Not owner }
        "409": { description: Processing not finished }

  /notifications:
    get:
      tags: [Notifications]
      summary: List notifications for current user
      parameters:
        - $ref: "#/components/parameters/page"
        - $ref: "#/components/parameters/pageSize"
        - name: unread_only
          in: query
          schema: { type: boolean, default: false }
      responses:
        "200":
          description: OK
          content:
            application/json:
              schema:
                allOf:
                  - $ref: "#/components/schemas/Paginated"
                  - type: object
                    properties:
                      items:
                        type: array
                        items: { $ref: "#/components/schemas/Notification" }
  /notifications/{id}/read:
    patch:
      tags: [Notifications]
      summary: Mark a notification as read
      parameters:
        - name: id
          in: path
          required: true
          schema: { type: string, format: uuid }
      responses:
        "200": { description: OK }
        "404": { description: Not found }
  /notifications/mark-all-read:
    post:
      tags: [Notifications]
      summary: Mark all notifications as read
      responses:
        "200": { description: OK }
  /notifications/preferences:
    get:
      tags: [Notifications]
      summary: Get notification preferences
      responses:
        "200": { description: OK }
    patch:
      tags: [Notifications]
      summary: Update notification preferences
      requestBody:
        content:
          application/json:
            schema: { type: object }
      responses:
        "200": { description: OK }

  /admin/analytics/summary:
    get:
      tags: [Admin]
      summary: Platform analytics summary
      parameters:
        - name: period
          in: query
          schema: { type: string, enum: [7d, 30d, 90d], default: 30d }
      responses:
        "200": { description: OK }
        "403": { description: Forbidden }
  /admin/users:
    get:
      tags: [Admin]
      summary: List users (admin)
      parameters:
        - $ref: "#/components/parameters/page"
        - $ref: "#/components/parameters/pageSize"
        - name: q
          in: query
          schema: { type: string }
        - name: role
          in: query
          schema: { type: string }
      responses:
        "200": { description: OK }
  /admin/schemes:
    post:
      tags: [Admin]
      summary: Create a scheme
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required: [scheme_code, name, description, category_id, department, benefit_type]
              properties:
                scheme_code: { type: string }
                name: { type: string }
                description: { type: string }
                category_id: { type: string, format: uuid }
                department: { type: string }
                benefit_type: { type: string }
                benefit_amount: { type: number }
                eligibility_criteria: { type: array, items: { type: object } }
      responses:
        "201": { description: Created }
        "409": { description: Duplicate scheme_code }
  /admin/schemes/{scheme_id}:
    patch:
      tags: [Admin]
      summary: Update a scheme
      parameters:
        - name: scheme_id
          in: path
          required: true
          schema: { type: string, format: uuid }
      requestBody:
        content:
          application/json:
            schema: { type: object }
      responses:
        "200": { description: OK }
        "404": { description: Not found }
    delete:
      tags: [Admin]
      summary: Soft-delete a scheme
      parameters:
        - name: scheme_id
          in: path
          required: true
          schema: { type: string, format: uuid }
      responses:
        "204": { description: Deleted }
        "409": { description: Has eligibility results — deactivate instead }
  /admin/reports/usage:
    get:
      tags: [Admin]
      summary: Usage report
      parameters:
        - name: from
          in: query
          schema: { type: string, format: date }
        - name: to
          in: query
          schema: { type: string, format: date }
        - name: format
          in: query
          schema: { type: string, enum: [json, csv], default: json }
      responses:
        "200": { description: OK }
  /admin/dashboard:
    get:
      tags: [Admin]
      summary: Real-time dashboard stats (admin or officer)
      responses:
        "200": { description: OK }
        "403": { description: Forbidden }
```
