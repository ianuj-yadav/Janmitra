# JanMitra AI — Backend (FastAPI)

FastAPI service for the JanMitra AI assistant: auth (JWT), scheme catalog,
eligibility checks, RAG chat, OCR document intake, notifications, analytics
and an admin console. Python 3.12, SQLAlchemy 2.0 (sync), Pydantic v2.

## Quick start (repo root)

```bash
pip install -r backend/requirements.txt

# start (ai-engine is auto-added to sys.path by backend/app/main.py)
PYTHONPATH=ai-engine python -m uvicorn backend.app.main:app --port 8000 --reload

# seed demo users (admin/officer/demo) + schemes + sample notification
python scripts/seed.py
```

- Swagger UI: http://localhost:8000/docs
- Health: http://localhost:8000/api/v1/health

Default database is `sqlite:///./janmitra.db` (zero setup). For Postgres set
`DATABASE_URL=postgresql+psycopg://...` (uncomment `psycopg[binary]` in
`requirements.txt`).

## Demo accounts (after `python scripts/seed.py`)

| Email | Password | Role |
|---|---|---|
| admin@janmitra.ai | Admin@123 | admin |
| officer@janmitra.ai | Officer@123 | officer |
| demo@janmitra.ai | Demo@123 | citizen (farmer, 45, UP, income 96,000) |

Demo OTP for `/auth/verify-otp` is always `123456`.

## Configuration

Copy `backend/.env.example` to `backend/.env`. Key settings:
`DATABASE_URL`, `SECRET_KEY`, `FRONTEND_URL` (CORS),
`RAG_EMBEDDER=hashing` (default — the RAG index builds on the deterministic
hashing embedder, so startup never triggers a sentence-transformers model
download), `RAG_TOP_K`, `UPLOAD_DIR`.

## AI engine integration

The backend imports `ai_engine` from `../ai-engine` (added to `sys.path` in
`backend/app/main.py`; `PYTHONPATH=ai-engine` also works). All AI imports are
guarded — if the engine is missing the app still boots and AI routes return a
`503` JSON error. On startup the backend:

1. creates tables and seeds `datasets/schemes/schemes.json` when empty;
2. splits `datasets/knowledge/schemes_knowledge.md` into per-scheme documents
   and ingests them (plus one document per scheme row) into the RAG pipeline.

## Tests

```bash
cd "/path/to/JanMitra-AI"
PYTHONPATH=ai-engine python -m pytest backend/tests/ -q
```

Tests use a temporary SQLite database and a temp uploads dir (see
`backend/tests/conftest.py`).

## Layout

```
backend/
├── app/
│   ├── main.py            # app factory, startup seed + RAG ingest, error envelope
│   ├── config.py          # pydantic-settings
│   ├── database.py        # engine/session/Base
│   ├── deps.py            # get_current_user, require_roles, client_ip
│   ├── auth/              # jwt.py (PyJWT HS256), password.py (bcrypt)
│   ├── middleware/        # rate limit (token bucket), logging, security headers
│   ├── models/            # SQLAlchemy 2 models (12 tables)
│   ├── schemas/           # pydantic v2 request/response models
│   ├── routes/            # auth, users, schemes, ai, documents, notifications, admin, health
│   └── services/          # scheme, chat, eligibility, document, notification, analytics, ai_provider
├── tests/test_api.py
├── uploads/               # citizen uploads (gitkeep'd)
├── requirements.txt
└── .env.example
```

## Notes for git

Add to `.gitignore` (keep the `.gitkeep` files):

```
backend/uploads/*
!backend/uploads/.gitkeep
*.db
janmitra.db
backend/.env
```

## Rate limits (per-IP token bucket, in-memory)

- `/ai/*` chat: 30/min · auth: 10/min · uploads: 10/min (429 + Retry-After)
