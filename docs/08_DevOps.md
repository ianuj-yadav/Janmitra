# JanMitra AI — DevOps Documentation

**Version:** 1.0
**Last Updated:** 2026-08-21
**Scope:** Repository structure, Docker, CI/CD, Git strategy, environment variables, deployment, monitoring, and logging.

---

## Table of Contents

1. [Folder Structure](#1-folder-structure)
2. [Docker](#2-docker)
3. [CI/CD (GitHub Actions)](#3-cicd-github-actions)
4. [Git Strategy](#4-git-strategy)
5. [Environment Variables](#5-environment-variables)
6. [Deployment](#6-deployment)
7. [Monitoring & Observability](#7-monitoring--observability)
8. [Logging](#8-logging)

---

## 1. Folder Structure

```
janmitra-ai/
├── .github/
│   └── workflows/
│       ├── frontend.yml          # FE lint/test/build/deploy (Vercel)
│       ├── backend.yml           # BE lint/test/build/deploy (Render)
│       └── security.yml          # CodeQL + dependency audit (scheduled)
├── frontend/                     # Next.js 15 / React 19 / TypeScript
│   ├── app/                      # App Router
│   │   ├── (public)/             # Landing, login, register
│   │   ├── (citizen)/            # dashboard, chat, schemes, documents, profile
│   │   ├── (admin)/              # admin analytics/users/schemes/reports
│   │   ├── api/                  # route handlers (webhooks, health)
│   │   ├── globals.css           # design tokens (see 07_UIUX)
│   │   └── layout.tsx
│   ├── components/
│   │   ├── ui/                   # shadcn/ui primitives
│   │   ├── chat/                 # bubbles, voice input, source chips
│   │   ├── schemes/              # cards, filters, result cards
│   │   ├── documents/            # dropzone, OCR review
│   │   └── admin/                # charts, tables
│   ├── hooks/                    # useChat (SSE), useSpeech, useMediaQuery
│   ├── lib/                      # api client (React Query), i18n, utils
│   ├── store/                    # Zustand stores (auth, language, notifications)
│   ├── messages/                 # i18n locale JSON (10 Indic languages + en)
│   ├── public/
│   │   └── fonts/                # Inter, Noto Sans subsets (self-hosted)
│   ├── tests/                    # Playwright e2e, vitest unit
│   ├── next.config.ts
│   ├── tailwind.config.ts
│   ├── tsconfig.json
│   ├── Dockerfile
│   └── package.json
├── backend/                      # FastAPI / Python 3.12
│   ├── app/
│   │   ├── main.py               # FastAPI app factory, middleware, /metrics
│   │   ├── core/                 # config (pydantic-settings), security, logging
│   │   ├── api/
│   │   │   ├── v1/
│   │   │   │   ├── auth.py
│   │   │   │   ├── chat.py       # SSE streaming RAG endpoint
│   │   │   │   ├── schemes.py
│   │   │   │   ├── eligibility.py
│   │   │   │   ├── documents.py  # OCR upload pipeline
│   │   │   │   ├── voice.py      # STT/TTS relay
│   │   │   │   ├── translation.py
│   │   │   │   ├── notifications.py
│   │   │   │   └── admin.py      # analytics, users, reports
│   │   │   └── deps.py
│   │   ├── models/               # SQLAlchemy ORM (users, schemes, documents, chats, embeddings)
│   │   ├── schemas/              # Pydantic request/response schemas
│   │   ├── services/
│   │   │   ├── rag/              # retriever, reranker, prompt builder
│   │   │   ├── eligibility/      # rules engine
│   │   │   ├── ocr/              # Tesseract/cloud OCR adapter
│   │   │   ├── speech/           # STT/TTS adapters (10 Indic languages)
│   │   │   ├── translation/
│   │   │   ├── notifications/    # push/SMS/email workers
│   │   │   └── forms/            # form-fill assistant
│   │   ├── workers/              # background tasks (embed ingestion, digest jobs)
│   │   └── db/
│   │       ├── session.py
│   │       └── seed.py           # scheme catalog seeder
│   ├── alembic/
│   │   ├── versions/
│   │   └── env.py
│   ├── tests/                    # pytest + testcontainers (pgvector)
│   ├── Dockerfile
│   ├── alembic.ini
│   ├── pyproject.toml            # uv/pip, ruff, mypy config
│   └── .env.example
├── infra/
│   ├── docker/
│   │   └── docker-compose.yml
│   ├── prometheus/
│   │   └── prometheus.yml
│   ├── grafana/
│   │   └── dashboards/           # janmitra-overview.json, rag-latency.json
│   └── render.yaml               # Render blueprint (backend)
├── docs/                         # project documentation (01–14)
├── .env.example                  # root reference (see §5)
├── Makefile                      # dev, test, migrate, seed, up, down
├── docker-compose.yml            # local full stack
├── README.md
└── .gitignore
```

---

## 2. Docker

### 2.1 Frontend Dockerfile (`frontend/Dockerfile`)

```dockerfile
# ---- deps ----
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

# ---- build ----
FROM node:22-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

# ---- run ----
FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
RUN addgroup -S nodejs && adduser -S nextjs -G nodejs
COPY --from=build /app/public ./public
COPY --from=build --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=build --chown=nextjs:nodejs /app/.next/static ./.next/static
USER nextjs
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s \
  CMD wget -qO- http://localhost:3000/api/health || exit 1
CMD ["node", "server.js"]
```

> Requires `output: "standalone"` in `next.config.ts`. In production the frontend is deployed on Vercel; this image is used for local compose, staging containers, and parity testing.

### 2.2 Backend Dockerfile (`backend/Dockerfile`)

```dockerfile
FROM python:3.12-slim AS base
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 PIP_NO_CACHE_DIR=1

WORKDIR /app

# system deps (curl for healthcheck; libpq; tesseract for on-prem OCR fallback)
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl libpq-dev tesseract-ocr tesseract-ocr-hin tesseract-ocr-tam \
  && rm -rf /var/lib/apt/lists/*

COPY pyproject.toml uv.lock ./
RUN pip install --no-cache-dir uv && uv sync --frozen --no-dev

COPY . .

RUN useradd -m appuser && chown -R appuser /app
USER appuser

EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD curl -fsS http://localhost:8000/api/v1/health || exit 1

CMD ["uv", "run", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
```

### 2.3 docker-compose.yml (root)

```yaml
services:
  db:
    image: pgvector/pgvector:pg16          # PostgreSQL 16 + pgvector
    environment:
      POSTGRES_USER: janmitra
      POSTGRES_PASSWORD: janmitra_dev
      POSTGRES_DB: janmitra
    ports: ["5432:5432"]
    volumes: ["pgdata:/var/lib/postgresql/data"]
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U janmitra"]
      interval: 5s
      retries: 10

  redis:
    image: redis:7-alpine
    command: ["redis-server", "--appendonly", "yes"]
    ports: ["6379:6379"]
    volumes: ["redisdata:/data"]
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 5s
      retries: 10

  backend:
    build: ./backend
    env_file: [./.env]
    environment:
      DATABASE_URL: postgresql+psycopg://janmitra:janmitra_dev@db:5432/janmitra
      REDIS_URL: redis://redis:6379/0
    ports: ["8000:8000"]
    depends_on:
      db: { condition: service_healthy }
      redis: { condition: service_healthy }

  frontend:
    build: ./frontend
    environment:
      NEXT_PUBLIC_API_URL: http://localhost:8000/api/v1
    ports: ["3000:3000"]
    depends_on: [backend]

  prometheus:
    image: prom/prometheus:latest
    volumes: ["./infra/prometheus/prometheus.yml:/etc/prometheus/prometheus.yml:ro"]
    ports: ["9090:9090"]

  grafana:
    image: grafana/grafana:latest
    environment:
      GF_SECURITY_ADMIN_PASSWORD: admin
    volumes: ["grafanadata:/var/lib/grafana"]
    ports: ["3001:3000"]
    depends_on: [prometheus]

volumes:
  pgdata:
  redisdata:
  grafanadata:
```

First run:

```bash
docker compose up -d db redis
docker compose exec backend alembic upgrade head
docker compose exec backend python -m app.db.seed          # scheme catalog + admin user
docker compose up -d
# app: http://localhost:3000 · api docs: http://localhost:8000/docs
```

---

## 3. CI/CD (GitHub Actions)

### `.github/workflows/backend.yml`

```yaml
name: backend-ci-cd

on:
  push:
    branches: [main, develop]
    paths: ["backend/**", ".github/workflows/backend.yml"]
  pull_request:
    paths: ["backend/**"]

env:
  PYTHON_VERSION: "3.12"

jobs:
  lint:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with: { python-version: "${{ env.PYTHON_VERSION }}" }
      - run: pip install uv && uv sync --frozen
      - run: uv run ruff check app tests
      - run: uv run ruff format --check app tests
      - run: uv run mypy app

  test:
    runs-on: ubuntu-latest
    needs: lint
    services:
      postgres:
        image: pgvector/pgvector:pg16
        env:
          POSTGRES_USER: test
          POSTGRES_PASSWORD: test
          POSTGRES_DB: janmitra_test
        ports: ["5432:5432"]
        options: >-
          --health-cmd "pg_isready -U test" --health-interval 5s
          --health-timeout 5s --health-retries 10
      redis:
        image: redis:7-alpine
        ports: ["6379:6379"]
    env:
      DATABASE_URL: postgresql+psycopg://test:test@localhost:5432/janmitra_test
      REDIS_URL: redis://localhost:6379/0
      OPENAI_API_KEY: ${{ secrets.OPENAI_API_KEY }}
      JWT_SECRET_KEY: ci-test-secret
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with: { python-version: "${{ env.PYTHON_VERSION }}" }
      - run: pip install uv && uv sync --frozen
      - run: uv run alembic upgrade head
      - run: uv run pytest tests -v --cov=app --cov-report=xml --cov-fail-under=75
      - uses: codecov/codecov-action@v4
        with: { files: coverage.xml }

  build-deploy:
    if: github.ref == 'refs/heads/main'
    runs-on: ubuntu-latest
    needs: [lint, test]
    steps:
      - uses: actions/checkout@v4
      - name: Deploy to Render (backend)
        run: |
          curl -fsS -X POST \
            -H "Authorization: Bearer ${{ secrets.RENDER_API_KEY }}" \
            -H "Content-Type: application/json" \
            "https://api.render.com/v1/services/${{ secrets.RENDER_SERVICE_ID }}/deploys" \
            -d '{"imageUrl":""}'
```

### `.github/workflows/frontend.yml`

```yaml
name: frontend-ci-cd

on:
  push:
    branches: [main, develop]
    paths: ["frontend/**", ".github/workflows/frontend.yml"]
  pull_request:
    paths: ["frontend/**"]

defaults:
  run: { working-directory: frontend }

jobs:
  lint-test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: "22", cache: "npm", cache-dependency-path: frontend/package-lock.json }
      - run: npm ci
      - run: npm run lint            # eslint
      - run: npx tsc --noEmit
      - run: npm run test:coverage   # vitest, --coverage.thresholds.lines=70
      - run: npm run build           # next build

  e2e:
    runs-on: ubuntu-latest
    needs: lint-test
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: "22" }
      - run: npm ci
      - run: npx playwright install --with-deps chromium
      - run: npx playwright test       # against compose-stack backend stub

  deploy:
    if: github.ref == 'refs/heads/main'
    runs-on: ubuntu-latest
    needs: [lint-test]
    steps:
      - uses: actions/checkout@v4
      - uses: amondnet/vercel-action@v25
        with:
          vercel-token: ${{ secrets.VERCEL_TOKEN }}
          vercel-org-id: ${{ secrets.VERCEL_ORG_ID }}
          vercel-project-id: ${{ secrets.VERCEL_PROJECT_ID }}
          vercel-args: "--prod"
          working-directory: ./frontend
```

**Additional scheduled workflow (`security.yml`):** CodeQL (javascript + python) weekly, `pip-audit` / `npm audit --production`, Trivy image scan of built containers, fail on high CVEs.

**Pipeline summary:** lint → type-check → unit tests (with coverage gate) → build → e2e (FE) → deploy (main only). PRs never deploy; `develop` deploys to staging (Vercel preview + Render staging service).

---

## 4. Git Strategy

### 4.1 Branching model (simplified GitFlow)

| Branch | Purpose | Deploys to |
|---|---|---|
| `main` | Production-ready | Vercel prod + Render prod |
| `develop` | Integration | Vercel preview + Render staging |
| `feature/<ticket>-<slug>` | e.g. `feature/JM-142-eligibility-engine` | — |
| `fix/<ticket>-<slug>` | Bug fixes | — |
| `hotfix/<slug>` | Branched from `main`, merged back to `main` + `develop` | emergency prod |
| `chore/<slug>` | Deps, CI, tooling | — |

Rules: trunk = `develop`; PRs target `develop` (or `main` for hotfixes); branch from latest `develop`; delete branch after merge; linear history via squash-merge.

### 4.2 Commit conventions (Conventional Commits)

```
<type>(<scope>): <short imperative subject>

[optional body]
[optional footer: BREAKING CHANGE:, Refs: JM-123]
```

Types: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`.
Scopes: `auth`, `chat`, `rag`, `eligibility`, `ocr`, `voice`, `i18n`, `admin`, `ui`, `api`, `db`, `infra`.

Examples:

```
feat(eligibility): add income-band rules for state scholarship schemes
fix(ocr): handle rotated Aadhaar scans in Tesseract preprocessing
ci(infra): add pgvector service to backend test job
```

Commitlint + husky (frontend) and a CI check enforce the format. Release tags: `v<major>.<minor>.<patch>` generated by release-please, which also builds the changelog.

### 4.3 PR rules

- ≥1 approval; CI green; coverage not decreased >2%; squash-merge with conventional title.
- PR template: summary, screenshots (UI changes), migration notes, rollback note.

---

## 5. Environment Variables

Complete `.env.example` reference. **Never commit real secrets**; production values live in Vercel/Render/AWS Secrets Manager.

### Frontend (Vercel)

| Variable | Example / Default | Required | Description |
|---|---|---|---|
| `NEXT_PUBLIC_API_URL` | `https://api.janmitra.in/api/v1` | ✅ | Backend base URL |
| `NEXT_PUBLIC_APP_URL` | `https://janmitra.in` | ✅ | Canonical site URL (metadata, OG) |
| `NEXT_PUBLIC_SENTRY_DSN` | `https://…@sentry.io/…` | prod | FE error tracking |
| `NEXT_PUBLIC_DEFAULT_LOCALE` | `hi` | ✅ | Default UI language |
| `NEXT_PUBLIC_ENABLE_VOICE` | `true` | — | Feature flag: voice assistant |
| `NEXT_PUBLIC_POSTHOG_KEY` | `phc_…` | — | Product analytics |
| `SENTRY_AUTH_TOKEN` | — | CI | Release upload |

### Backend (Render / ECS)

| Variable | Example / Default | Required | Description |
|---|---|---|---|
| `APP_ENV` | `development \| staging \| production` | ✅ | Environment selector |
| `APP_NAME` | `janmitra-api` | ✅ | Logging/service name |
| `DEBUG` | `false` | ✅ | Disables debug endpoints in prod |
| `API_V1_PREFIX` | `/api/v1` | ✅ | Route prefix |
| `DATABASE_URL` | `postgresql+psycopg://user:pass@host:5432/janmitra` | ✅ | SQLAlchemy URL (pgvector DB) |
| `DB_POOL_SIZE` | `10` | — | Connection pool |
| `DB_MAX_OVERFLOW` | `20` | — | Pool overflow |
| `REDIS_URL` | `redis://localhost:6379/0` | ✅ | Cache/queue/pubsub |
| `JWT_SECRET_KEY` | *(64-char random)* | ✅ | JWT signing key |
| `JWT_ALGORITHM` | `HS256` | ✅ | |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `30` | ✅ | |
| `REFRESH_TOKEN_EXPIRE_DAYS` | `14` | ✅ | |
| `OTP_EXPIRE_SECONDS` | `300` | ✅ | SMS OTP validity |
| `SMS_PROVIDER_KEY` | — | ✅ | OTP SMS gateway (MSG91/ Twilio) |
| `SMS_SENDER_ID` | `JNMTRA` | ✅ | DLT-registered sender |
| `OPENAI_API_KEY` | `sk-…` | ✅ | LLM + embeddings |
| `OPENAI_CHAT_MODEL` | `gpt-4o-mini` | ✅ | Chat model |
| `OPENAI_EMBED_MODEL` | `text-embedding-3-small` | ✅ | Embedding model (1536d) |
| `EMBEDDING_DIMENSIONS` | `1536` | ✅ | Must match pgvector column |
| `LLM_TEMPERATURE` | `0.2` | — | RAG answer sampling |
| `SENTRY_DSN` | `https://…` | prod | BE error tracking |
| `PROMETHEUS_ENABLED` | `true` | prod | `/metrics` exposure |
| `OCR_PROVIDER` | `tesseract \| azure \| google` | ✅ | OCR backend |
| `AZURE_DOC_INTEL_KEY` | — | if azure | Document Intelligence |
| `AZURE_DOC_INTEL_ENDPOINT` | — | if azure | |
| `SPEECH_PROVIDER` | `azure \| bhashini` | ✅ | STT/TTS for Indic languages |
| `BHASHINI_API_KEY` | — | if bhashini | Bhashini ULCA key |
| `TRANSLATION_PROVIDER` | `bhashini \| azure` | ✅ | Translation service |
| `S3_ENDPOINT_URL` | `https://s3.ap-south-1.amazonaws.com` | ✅ | Document storage |
| `S3_BUCKET` | `janmitra-documents` | ✅ | Encrypted doc vault |
| `AWS_ACCESS_KEY_ID` | — | ✅* | Static creds or IAM role |
| `AWS_SECRET_ACCESS_KEY` | — | ✅* | Prefer IAM role on ECS |
| `FERNET_DOC_KEY` | *(32-byte urlsafe base64)* | ✅ | At-rest encryption for OCR extracts |
| `CORS_ORIGINS` | `https://janmitra.in,https://www.janmitra.in` | ✅ | Comma-allowed origins |
| `RATE_LIMIT_PER_MINUTE` | `60` | ✅ | API rate limit (Redis) |
| `LOG_LEVEL` | `INFO` | ✅ | `DEBUG\|INFO\|WARNING\|ERROR` |
| `LOG_FORMAT` | `json` | ✅ | Structured logging (see §8) |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASSWORD` | — | notif | Email notifications |
| `ADMIN_BOOTSTRAP_EMAIL` | `admin@janmitra.in` | seed | First admin account |

---

## 6. Deployment

### 6.1 Frontend → Vercel

1. Import repo, set **Root Directory** = `frontend`.
2. Framework auto-detected (Next.js); build `next build`, output `.next`.
3. Environment variables per §5 (Production / Preview / Development scopes).
4. `main` → production domain `janmitra.in` (DNS via Vercel nameservers or CNAME); all PRs get preview deployments.
5. Enable: Skew Protection (beta), Edge caching, Web Analytics optional.
6. Rollback: any previous deployment can be promoted instantly from the Vercel dashboard.

### 6.2 Backend → Render

1. Create **Web Service** from `backend/` (Docker runtime; Render builds `backend/Dockerfile`).
2. Instance: ≥1 GB RAM (embedding + OCR workers); health check path `/api/v1/health`.
3. Env vars per §5 injected via dashboard or `infra/render.yaml` blueprint.
4. Database: Render's native Postgres does **not** ship pgvector — use one of:
   - a **Render Docker database** running `pgvector/pgvector:pg16` (private network), or
   - **Neon** / **Supabase** Postgres (both support pgvector) connected via pooled connection string.
5. Migrations: Render deploy hook runs `alembic upgrade head` as a pre-deploy command (enable "Pre-Deploy Command").
6. Add a **Render Cron Job** for nightly scheme-reindex embedding refresh.

### 6.3 Backend → AWS (alternative/scale-out)

- **Compute:** ECS Fargate service (task definition from the backend image in ECR), ALB with HTTPS (ACM), target-group health check on `/api/v1/health`, autoscaling on CPU 65% + ALB RequestCountPerTarget.
- **Database:** RDS PostgreSQL 16 — pgvector is natively supported via DB parameter/extension (`CREATE EXTENSION vector`; supported on RDS for PostgreSQL 13.5+). Multi-AZ, automated backups, read replica for analytics queries.
- **Cache:** ElastiCache Redis.
- **Storage:** S3 (SSE-KMS) for document vault; lifecycle → Glacier after 365 days.
- **Secrets:** AWS Secrets Manager, injected as task secrets (no env-file secrets).
- **Networking:** VPC with private subnets for tasks/RDS; NAT for egress (LLM APIs); security groups least-privilege.

---

## 7. Monitoring & Observability

### 7.1 Prometheus (metrics)

Backend exposes `GET /metrics` (OpenTelemetry + `prometheus-fastapi-instrumentator`), scraped by Prometheus (`infra/prometheus/prometheus.yml`):

```yaml
global:
  scrape_interval: 15s
scrape_configs:
  - job_name: janmitra-backend
    metrics_path: /metrics
    static_configs:
      - targets: ["backend:8000"]
```

Key metrics tracked:

- HTTP: `http_requests_total`, `http_request_duration_seconds` (p50/p95/p99 per route)
- RAG: `rag_query_duration_seconds`, `rag_retrieval_hits`, `rag_llm_tokens_total`, `rag_answer_confidence`
- OCR: `ocr_pipeline_duration_seconds`, `ocr_confidence_score` histogram
- DB/Redis pool utilization; queue depth (`celery`/worker backlog)
- Business: `eligibility_checks_total{result}`, `chat_sessions_active`, `voice_minutes_total{language}`

### 7.2 Grafana

Provisioned at `:3001` (compose) / hosted Grafana (prod). Dashboards:

1. **JanMitra Overview** — golden signals + DAU, chat volume, error rate, uptime SLO (99.9%).
2. **RAG Latency & Quality** — p95 retrieval/LLM latency, token spend/day, low-confidence answer rate.
3. **Infra** — CPU/mem (cAdvisor/node-exporter), DB connections, Redis hit ratio.

Alerts → Alertmanager → Slack `#janmitra-oncall` + PagerDuty (error rate >2% for 5m, p95 API >2s for 10m, DB conn saturation >85%, RAG error spike).

### 7.3 Sentry

Frontend (`@sentry/nextjs`) and backend (`sentry-sdk[fastapi]`):

```python
# backend/app/core/monitoring.py
import sentry_sdk
from sentry_sdk.integrations.fastapi import FastApiIntegration
from sentry_sdk.integrations.sqlalchemy import SqlalchemyIntegration

sentry_sdk.init(
    dsn=settings.SENTRY_DSN,
    environment=settings.APP_ENV,
    traces_sample_rate=0.15,          # perf sampling
    profiles_sample_rate=0.1,
    integrations=[FastApiIntegration(), SqlalchemyIntegration()],
    send_default_pii=False,           # DPDP-compliant: no PII in Sentry
)
```

Rules: release tagging tied to git SHA (Sentry release automation in CI); alert on new issue in `production`; issue linking to Slack; PII scrubbing enabled (mobile numbers, Aadhaar-pattern redaction via `before_send`).

---

## 8. Logging

**Structured JSON logging** everywhere (machine-parseable; CloudWatch/Loki-friendly). Backend uses `structlog` configured in `app/core/logging.py`:

```python
import logging, structlog

def setup_logging(level: str = "INFO") -> None:
    structlog.configure(
        processors=[
            structlog.contextvars.merge_contextvars,     # request_id binding
            structlog.processors.add_log_level,
            structlog.processors.TimeStamper(fmt="iso", utc=True),
            structlog.processors.StackInfoRenderer(),
            structlog.processors.format_exc_info,
            structlog.processors.JSONRenderer(),          # JSON in prod
        ],
        wrapper_class=structlog.make_filtering_bound_logger(
            logging.getLevelName(level)),
    )
```

Middleware binds `request_id` (UUID), `user_id`, `route`, `lang` into every log line via `contextvars`. Frontend uses `pino` with the same `request_id` correlation.

**Sample record:**

```json
{"event":"rag.answer.completed","level":"info","timestamp":"2026-08-21T09:14:02Z",
 "request_id":"8f14e45f-ea","user_id":"u_9231","lang":"hi",
 "route":"/api/v1/chat","session_id":"c_551","retrieval_ms":142,
 "llm_ms":873,"tokens_in":512,"tokens_out":248,"confidence":0.87}
```

**Policies:**

- Levels: `DEBUG` (dev only), `INFO` (requests, jobs, business events), `WARNING` (degraded fallbacks, low OCR confidence), `ERROR` (failures — also reported to Sentry, deduplicated).
- **Never log** OTPs, JWTs, full Aadhaar/ID numbers, or document contents — log a SHA-256 prefix reference instead.
- Retention: 30 days hot (Render log stream / CloudWatch), 1 year in S3 for audit; access restricted.
- Correlation: every error response returns `X-Request-ID`; support can search logs by it.

---

*End of DevOps Documentation. See `docs/14_Deployment_Guide.md` for step-by-step deployment procedures.*
