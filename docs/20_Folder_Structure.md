# JanMitra AI — Folder Structure & Coding Conventions

> Annotated monorepo layout. Everything lives under `JanMitra-AI/`. Companion to `README.md` and `docs/04_Technical_Architecture.md`.

```
JanMitra-AI/
├── frontend/                  # Next.js 15 web app (React 19, TypeScript)
├── backend/                   # FastAPI service (Python 3.12)
├── ai-engine/                 # AI/ML services: RAG, OCR, voice, agents
├── vector-db/                 # Vector store schema, indexes, tooling
├── database/                  # SQL migrations and seed data
├── docs/                      # Project documentation (00–20)
├── deployment/                # Cloud deployment configs & guides
├── docker/                    # Dockerfiles and compose files
├── tests/                     # Cross-cutting test suites
├── datasets/                  # Scheme PDFs, corpora, sample documents
├── scripts/                   # Setup, ingestion, utility scripts
├── .env.example               # Template for required environment variables
├── .gitignore
├── LICENSE                    # MIT
└── README.md
```

---

## frontend/

Next.js 15 (App Router) + React 19 + TypeScript + Tailwind + shadcn/ui + Framer Motion.

```
frontend/
├── public/                    # Static assets (logo, icons, manifest)
├── src/
│   ├── app/                   # App Router routes
│   │   ├── page.tsx               # Landing page
│   │   ├── layout.tsx             # Root layout, fonts, providers
│   │   ├── globals.css            # Tailwind base + design tokens
│   │   ├── (auth)/
│   │   │   ├── login/page.tsx         # Citizen/officer login
│   │   │   └── register/page.tsx      # Registration + language selection
│   │   ├── chat/page.tsx          # RAG AI chat assistant UI
│   │   ├── eligibility/page.tsx   # Eligibility wizard & results
│   │   ├── documents/page.tsx     # Document upload (Aadhaar/PAN/certs)
│   │   ├── forms/page.tsx         # Form-filling assistant
│   │   ├── notifications/page.tsx # Notification center
│   │   └── admin/                 # Officer dashboard (protected)
│   │       ├── page.tsx               # KPI overview
│   │       ├── analytics/page.tsx     # Funnels & heatmaps
│   │       └── layout.tsx             # Admin shell + role guard
│   ├── components/
│   │   ├── ui/                    # shadcn-ui primitives (button, card, …)
│   │   ├── chat/                  # ChatWindow, MessageBubble, SourceChips
│   │   ├── eligibility/           # SchemeCard, EligibilityWizard, VerdictBadge
│   │   ├── documents/             # UploadDropzone, ExtractedFieldsPanel
│   │   ├── voice/                 # MicButton, TranscriptView, TTSPlayer
│   │   └── shared/                # Navbar, Footer, LanguageSwitcher, Loader
│   ├── hooks/                    # useChat, useVoice, useAuth, useLanguage
│   ├── lib/
│   │   ├── api.ts                 # Typed API client (fetch wrapper)
│   │   ├── auth.ts                # JWT storage/refresh helpers
│   │   ├── i18n.ts                # Language resources & translation utils
│   │   └── utils.ts               # cn() and misc helpers
│   ├── store/                    # Zustand stores (chat, profile, notifications)
│   └── types/                    # Shared TypeScript interfaces (Scheme, Verdict…)
├── next.config.mjs
├── tailwind.config.ts
├── tsconfig.json
└── package.json
```

## backend/

FastAPI + SQLAlchemy + JWT. Entry point: `backend/app/main.py`.

```
backend/
├── app/
│   ├── main.py                 # FastAPI app factory, router registration
│   ├── config.py               # Pydantic settings (env vars)
│   ├── database.py             # SQLAlchemy engine/session factory
│   ├── models/                 # ORM models: user.py, scheme.py, document.py,
│   │                           #   eligibility_result.py, notification.py, analytics_event.py
│   ├── schemas/                # Pydantic request/response schemas (mirror models/)
│   ├── routers/                # API routes
│   │   ├── auth.py                 # /auth — register, login, refresh (JWT)
│   │   ├── chat.py                 # /chat — proxies to AI engine, stores history
│   │   ├── eligibility.py          # /eligibility — profile → scheme verdicts
│   │   ├── documents.py            # /documents — upload + OCR results
│   │   ├── schemes.py              # /schemes — scheme catalog & rule sets
│   │   ├── notifications.py        # /notifications
│   │   └── admin.py                # /admin — analytics, funnels, heatmaps (role-gated)
│   ├── services/               # Business logic (eligibility rules, profile matching)
│   ├── core/
│   │   ├── security.py             # Password hashing, JWT encode/verify
│   │   └── deps.py                 # Dependencies: get_db, get_current_user, require_role
│   └── utils/                  # Helpers (masking, validators)
├── alembic/                    # DB migrations (if used; else database/migrations)
├── tests/                      # Pytest unit/API tests
├── requirements.txt
└── Dockerfile
```

## ai-engine/

AI services consumed by the backend. Key pipeline: `ai-engine/rag/pipeline.py`.

```
ai-engine/
├── main.py                     # FastAPI service exposing AI endpoints
├── config.py                   # API keys, model names, feature flags (incl. AI_MODE=mock)
├── rag/
│   ├── pipeline.py             # End-to-end RAG: retrieve → rerank → generate (with citations)
│   ├── ingest.py               # PDF → OCR → chunk → embed → index
│   ├── retriever.py            # Hybrid BM25 + dense retrieval with RRF fusion
│   ├── reranker.py             # Cross-encoder reranking
│   └── prompts/                # Prompt templates (answer, refusal, language constraint)
├── agents/
│   ├── router.py               # Intent routing across agents
│   ├── eligibility_agent.py    # LLM explanation layer over deterministic rules
│   ├── document_agent.py       # Field extraction & correction
│   └── translation_agent.py    # Cross-lingual query/answer handling
├── ocr/
│   ├── tesseract_engine.py     # Offline OCR path
│   ├── vision_engine.py        # Google Vision path
│   └── extractors/             # Per-document parsers: aadhaar.py, pan.py,
│                               #   income_certificate.py, caste_certificate.py
├── voice/
│   ├── stt.py                  # Whisper speech-to-text
│   └── tts.py                  # Indic text-to-speech
├── embeddings/
│   └── encoder.py              # Sentence-Transformers wrapper
├── evaluation/
│   ├── eval_retrieval.py       # Recall@k / MRR harness
│   ├── eval_faithfulness.py    # Cited-claim support checks
│   └── datasets/               # Gold QA & profile sets
├── requirements.txt
└── Dockerfile
```

## vector-db/

```
vector-db/
├── schema.sql                  # pgvector extension + chunks/embeddings tables + HNSW index
├── faiss/                      # Serialized FAISS indexes + chunk-id maps
│   ├── index.faiss
│   └── metadata.json
├── build_index.py              # Rebuild FAISS/pgvector from ai-engine embeddings
└── README.md                   # Index versioning & rebuild instructions
```

## database/

```
database/
├── migrations/                 # Versioned SQL migrations (V1__init.sql, V2__…)
├── seeds/
│   ├── schemes.sql             # Scheme catalog + rule sets (PM-Kisan, PMAY, PM-JAY, Mudra)
│   └── demo_users.sql          # Demo citizen & officer accounts (hackathon only)
├── diagrams/                   # ER diagrams (PNG/DBML source)
└── README.md                   # How to migrate & seed
```

## docs/

Numbered documentation `00`–`20`: PRD (01), SRS (02), SDD (03), Technical Architecture (04), Database Design (05), API Documentation (06), UI/UX (07), DevOps (08), AI Documentation (09), Testing (10), Project Management (11), User Manual (12), Admin Manual (13), Deployment Guide (14), Pitch Deck (16), Demo Script (17), Research Paper (18), UML (19), this file (20). Plus `assets/` for banner, screenshots, and diagrams.

## deployment/

```
deployment/
├── vercel.json                 # Frontend deployment config
├── render.yaml                 # Backend + PostgreSQL + Redis (Render)
├── env/                        # Per-environment .env templates (dev/staging/prod)
└── GUIDES.md                   # Step-by-step deploy runbook
```

## docker/

```
docker/
├── docker-compose.yml          # Full local stack: frontend, backend, ai-engine, postgres+pgvector, redis
├── docker-compose.test.yml     # CI test stack
└── README.md                   # Compose usage & troubleshooting
```

(Dockerfiles live beside their services: `backend/Dockerfile`, `ai-engine/Dockerfile`, `frontend/Dockerfile`.)

## tests/

```
tests/
├── unit/                       # Frontend component & backend service tests
├── integration/                # API ↔ AI-engine contract tests (mock AI_MODE)
├── e2e/                        # Playwright end-to-end flows (register→chat→eligibility)
├── fixtures/                   # Sample payloads, dummy documents
└── README.md                   # How to run each suite
```

## datasets/

```
datasets/
├── scheme_pdfs/                # Official scheme documents (public sources)
├── processed/                  # OCR'd text + chunks (build artifact)
├── samples/                    # Dummy Aadhaar/PAN/cert images for demos & tests — NO real PII
└── eval/                       # Gold QA sets, eligibility profile sets
```

## scripts/

```
scripts/
├── setup.sh / setup.ps1        # One-shot local environment bootstrap
├── ingest_docs.py              # CLI wrapper around ai-engine/rag/ingest.py
├── seed_db.py                  # Load database/seeds into a running instance
├── rebuild_indexes.py          # Rebuild FAISS + pgvector
└── healthcheck.py              # Smoke-test all running services
```

---

## Coding Conventions

### General
- **Branching:** `feature/<name>`, `fix/<name>`; squash-merge PRs; never commit directly to `main`.
- **Commits:** Conventional Commits (`feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`).
- **Reviews:** every PR reviewed by one teammate; CI must pass before merge.
- **Secrets:** never commit `.env`; only `.env.example` with blank values.

### Frontend (TypeScript / React)
- Strict TypeScript; no `any` without a comment justifying it.
- Function components + hooks only; server components by default in App Router, `"use client"` only when needed.
- File naming: `kebab-case.tsx` for pages, `PascalCase.tsx` for components.
- Styling: Tailwind utility classes; shared tokens in `globals.css`; shadcn primitives in `components/ui` — never edit generated primitives except theming.
- All user-visible strings go through the i18n layer (`lib/i18n.ts`), never hard-coded English.
- Accessibility: semantic HTML, labelled inputs, keyboard-operable voice/upload controls.

### Backend (Python 3.12 / FastAPI)
- PEP 8, enforced by Ruff; type hints required on public functions.
- Route files stay thin: parse → call service → return schema; logic lives in `services/`.
- Pydantic schemas for every request/response; never return ORM objects directly.
- Async endpoints for I/O-bound handlers; background tasks via FastAPI `BackgroundTasks` (Redis queue if it grows).
- Migrations for any model change; never edit applied migrations.

### AI Engine
- All model calls behind wrapper modules (`encoder.py`, `stt.py`, engines) so providers can be swapped.
- Honor `AI_MODE=mock` for deterministic CI/offline demo behavior.
- Prompts live in `rag/prompts/` as versioned templates, not inline strings.
- Every pipeline change must add or update a case in `evaluation/` and report metrics in the PR description.
- Chunk metadata must include `source_doc`, `page`, and `ingested_at` for citation and freshness tracking.

### Testing & CI
- GitHub Actions on every PR: lint (Ruff/ESLint), typecheck (tsc/mypy), unit + integration tests, Docker build.
- Aim: unit tests for every service function; one e2e test per demo-critical flow.

### Data handling
- Dummy documents only in `datasets/samples/`; no real Aadhaar/PAN data in the repo, ever.
- PII masked in all logs; OCR results stored encrypted at rest in production environments.
