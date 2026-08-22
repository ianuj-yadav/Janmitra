# JanMitra AI — Deployment Guide

**Version:** 1.0
**Last Updated:** 2026-08-21
**Audience:** Developers, DevOps engineers, and administrators deploying JanMitra AI.

---

## Table of Contents

1. [Local Setup (Manual)](#1-local-setup-manual)
2. [Docker Compose Setup](#2-docker-compose-setup)
3. [PostgreSQL + pgVector Setup](#3-postgresql--pgvector-setup)
4. [Vercel Deployment (Frontend)](#4-vercel-deployment-frontend)
5. [Render Deployment (Backend)](#5-render-deployment-backend)
6. [AWS Deployment (ECS + RDS)](#6-aws-deployment-ecs--rds)
7. [Production Checklist](#7-production-checklist)

---

## 1. Local Setup (Manual)

### 1.1 Prerequisites

| Tool | Version | Notes |
|---|---|---|
| Node.js | ≥ 22 LTS | `node -v` |
| npm | ≥ 10 | Ships with Node 22 |
| Python | 3.12.x | `python --version` |
| uv (or pip + venv) | latest | Recommended Python pkg manager |
| PostgreSQL | 16 **with pgvector** | Easiest: `pgvector/pgvector:pg16` Docker image |
| Redis | ≥ 7 | Docker is fine |
| Git | ≥ 2.40 | |
| Docker Desktop | latest | Optional but recommended for db/redis |

Accounts/services needed: an LLM API key (OpenAI or compatible), SMS gateway credentials (for OTP), and optionally Bhashini/Azure keys for voice and OCR.

### 1.2 Clone

```bash
git clone https://github.com/<org>/janmitra-ai.git
cd janmitra-ai
```

### 1.3 Start infrastructure (Postgres+pgvector and Redis)

```bash
docker run -d --name janmitra-db \
  -e POSTGRES_USER=janmitra -e POSTGRES_PASSWORD=janmitra_dev -e POSTGRES_DB=janmitra \
  -p 5432:5432 pgvector/pgvector:pg16

docker run -d --name janmitra-redis -p 6379:6379 redis:7-alpine
```

### 1.4 Backend setup

```bash
cd backend
python -m venv .venv
# Windows (Git Bash / PowerShell):
source .venv/Scripts/activate        # bash
# .venv\Scripts\Activate.ps1         # PowerShell
# macOS/Linux: source .venv/bin/activate

pip install -e ".[dev]"              # or: uv sync --frozen
```

Create `.env` in `backend/` (copy from `.env.example`):

```env
APP_ENV=development
DEBUG=true
DATABASE_URL=postgresql+psycopg://janmitra:janmitra_dev@localhost:5432/janmitra
REDIS_URL=redis://localhost:6379/0
JWT_SECRET_KEY=<generate: python -c "import secrets;print(secrets.token_hex(32))">
ACCESS_TOKEN_EXPIRE_MINUTES=30
REFRESH_TOKEN_EXPIRE_DAYS=14
OPENAI_API_KEY=sk-...
OPENAI_CHAT_MODEL=gpt-4o-mini
OPENAI_EMBED_MODEL=text-embedding-3-small
EMBEDDING_DIMENSIONS=1536
CORS_ORIGINS=http://localhost:3000
LOG_LEVEL=DEBUG
LOG_FORMAT=json
```

Enable pgvector, migrate, and seed:

```bash
# enable extension (only if your postgres user isn't superuser)
psql "$DATABASE_URL" -c "CREATE EXTENSION IF NOT EXISTS vector;"

alembic upgrade head            # apply migrations
python -m app.db.seed           # scheme catalog + bootstrap admin
```

Run:

```bash
uvicorn app.main:app --reload --port 8000
# API docs: http://localhost:8000/docs
# Health:   http://localhost:8000/api/v1/health
```

### 1.5 Frontend setup

```bash
cd frontend
npm ci
```

Create `.env.local`:

```env
NEXT_PUBLIC_API_URL=http://localhost:8000/api/v1
NEXT_PUBLIC_APP_URL=http://localhost:3000
NEXT_PUBLIC_DEFAULT_LOCALE=hi
```

Run:

```bash
npm run dev
# http://localhost:3000
```

### 1.6 Verify

1. Register a citizen account (mobile OTP is printed to backend logs in dev).
2. Open AI Chat and ask a scheme question — confirm RAG answers with source chips.
3. Upload any document image — confirm OCR extraction review appears.
4. Log in with the seeded admin (`ADMIN_BOOTSTRAP_EMAIL` / password from seed output) and open `/admin`.

---

## 2. Docker Compose Setup

Full stack (db + redis + backend + frontend + Prometheus + Grafana) with one command — see `docker-compose.yml` in the repo root.

```bash
cp .env.example .env           # fill in OPENAI_API_KEY etc.
docker compose up -d db redis
docker compose exec backend alembic upgrade head
docker compose exec backend python -m app.db.seed
docker compose up -d
```

| Service | URL |
|---|---|
| Frontend | http://localhost:3000 |
| Backend API / docs | http://localhost:8000/docs |
| Prometheus | http://localhost:9090 |
| Grafana (admin/admin) | http://localhost:3001 |

Common commands:

```bash
docker compose logs -f backend      # tail logs
docker compose down                 # stop (keep volumes)
docker compose down -v              # stop + wipe data
docker compose exec db psql -U janmitra -d janmitra -c '\dx'   # verify vector extension
```

---

## 3. PostgreSQL + pgVector Setup

JanMitra's RAG retriever stores scheme-document embeddings in pgvector.

### 3.1 Enable the extension

```sql
-- connect as superuser/owner to the target database
CREATE EXTENSION IF NOT EXISTS vector;

-- verify
SELECT extversion FROM pg_extension WHERE extname = 'vector';   -- e.g. 0.7.x
```

### 3.2 Table + index

```sql
-- created by Alembic migration; shown here for reference/manual setups
CREATE TABLE scheme_chunks (
    id          BIGSERIAL PRIMARY KEY,
    scheme_id   INT NOT NULL REFERENCES schemes(id) ON DELETE CASCADE,
    chunk_index INT NOT NULL,
    content     TEXT NOT NULL,
    lang        VARCHAR(8) NOT NULL DEFAULT 'en',
    embedding   VECTOR(1536) NOT NULL      -- must match EMBEDDING_DIMENSIONS
);

-- approximate nearest-neighbour index (HNSW, cosine distance)
CREATE INDEX scheme_chunks_embedding_idx
    ON scheme_chunks
    USING hnsw (embedding vector_cosine_ops);
```

Query pattern used by the retriever:

```sql
SELECT scheme_id, content, 1 - (embedding <=> :query_vec) AS similarity
FROM scheme_chunks
WHERE lang = :lang
ORDER BY embedding <=> :query_vec
LIMIT 8;
```

### 3.3 Provider notes

| Provider | pgvector support |
|---|---|
| Local / Docker | Use `pgvector/pgvector:pg16` image — extension preinstalled |
| AWS RDS | Supported natively on PostgreSQL 13.5+; just `CREATE EXTENSION vector` |
| Neon | Supported (enable via SQL or dashboard) |
| Supabase | Supported (enable in Database → Extensions) |
| Render native Postgres | **Not supported** — use a Render Docker DB with the pgvector image, or Neon/Supabase |

Re-embedding after model change: `EMBEDDING_DIMENSIONS` change requires a migration (new column) + re-run of `workers/embed_all` job; never mix dimensions in one index.

---

## 4. Vercel Deployment (Frontend)

1. **Import** the repo at <https://vercel.com/new>; set **Root Directory** to `frontend/`. Vercel auto-detects Next.js 15.
2. **Environment variables** (Production and Preview scopes):
   - `NEXT_PUBLIC_API_URL=https://api.<your-domain>/api/v1`
   - `NEXT_PUBLIC_APP_URL=https://<your-domain>`
   - `NEXT_PUBLIC_DEFAULT_LOCALE`, `NEXT_PUBLIC_SENTRY_DSN`, `NEXT_PUBLIC_POSTHOG_KEY`
3. **Deploy** — first deployment from `main`. Every subsequent PR gets a preview URL; merges to `main` auto-deploy to production (or use the CI `vercel-action` in `.github/workflows/frontend.yml`).
4. **Domains** — Settings → Domains: add apex + `www`; either move DNS nameservers to Vercel or add the shown `A`/`CNAME` records. HTTPS certificates are automatic (Let's Encrypt).
5. **Hardening** — enable Skew Protection (handles FE/BE version skew during deploys); set "Production deploys only from `main`".
6. **Rollback** — Deployments → promote any prior deployment instantly.

---

## 5. Render Deployment (Backend)

> **pgvector note:** Render's native PostgreSQL does **not** include the pgvector extension. Use one of:
> 1. **Render Docker database** running `pgvector/pgvector:pg16` (kept in Render's private network), or
> 2. **Neon** or **Supabase** Postgres (both support pgvector) — connect via their pooled connection string.

Steps:

1. **New → Web Service** → connect repo → Root Directory `backend/` → Runtime **Docker** (uses `backend/Dockerfile`).
2. Instance: Starter ≥ 1 GB RAM (embedding/OCR workers need headroom); region: Mumbai (`ap-south-1` equivalent) for latency to Indian users.
3. **Environment variables:** all values from the backend table in `docs/08_DevOps.md §5`. Use Render **secret files** or referenced secrets where possible. Set `CORS_ORIGINS=https://<frontend-domain>`.
4. **Health check path:** `/api/v1/health`. Enable **Pre-Deploy Command**: `alembic upgrade head` so migrations run before each deploy.
5. **Database:** create the pgvector-capable DB (see note above), copy its internal/pooled URL into `DATABASE_URL`, then run once from the Render shell:
   ```bash
   python -c "from sqlalchemy import create_engine,text;create_engine('DATABASE_URL').connect().execute(text('CREATE EXTENSION IF NOT EXISTS vector'))"
   python -m app.db.seed
   ```
6. **Cron Job (Render → Cron Job):** nightly `python -m app.workers.embed_all` to refresh scheme embeddings.
7. **Custom domain:** Settings → Environment → add `api.<your-domain>` CNAME to the Render URL; Render manages TLS.
8. CI-triggered deploys: the GitHub Actions workflow calls the Render deploy hook on `main` (see `docs/08_DevOps.md §3`).

---

## 6. AWS Deployment (ECS + RDS)

Outline for scale-out production on AWS (alternative to Render):

1. **VPC** — 2 public subnets (ALB) + 2 private subnets (tasks, RDS, Redis) across 2 AZs, NAT gateway for egress.
2. **ECR** — push `backend` image from CI (`docker build -t $ECR_URI/backend ./backend && docker push`).
3. **RDS PostgreSQL 16** — Multi-AZ, encryption at rest (KMS), automated backups (7–35 days), deletion protection. pgvector is natively supported:
   ```sql
   CREATE EXTENSION vector;
   ```
   Then run `alembic upgrade head` from a bastion/ECS one-off task.
4. **ECS Fargate service** — task definition (1 vCPU / 2 GB min), env/secrets injected from **Secrets Manager + SSM Parameter Store** (never bake secrets into images). Service autoscaling: target CPU 65%, scale 2→10 tasks.
5. **ALB** — HTTPS:443 listener (ACM cert), HTTP:80 redirect; target group health check `GET /api/v1/health` (healthy threshold 2, interval 15s); WAF attached (rate limiting, geo rules optional).
6. **ElastiCache Redis** — cache, rate limiting, pub/sub notifications.
7. **S3** — document vault bucket (SSE-KMS, block public access, versioning); access via task IAM role, no static keys.
8. **Observability** — CloudWatch Logs (JSON log lines from §8 of DevOps doc), CloudWatch alarms → SNS/Slack; Prometheus/Grafana via Amazon Managed Prometheus + Managed Grafana if preferred.

---

## 7. Production Checklist

Go through every item before public launch.

### Security

- [ ] HTTPS everywhere (FE + API); HSTS header enabled (`Strict-Transport-Security: max-age=63072000`)
- [ ] All secrets in Vercel/Render/Secrets Manager — **no secrets in git**; rotate `JWT_SECRET_KEY` from dev value
- [ ] `DEBUG=false`; debug endpoints disabled
- [ ] `CORS_ORIGINS` set to exact production origins (no `*`)
- [ ] Rate limiting active (Redis, `RATE_LIMIT_PER_MINUTE`); OTP endpoints tightly limited (5/hour/number)
- [ ] Security headers: CSP, X-Content-Type-Options, X-Frame-Options DENY, Referrer-Policy
- [ ] Document vault encrypted at rest (KMS/Fernet); S3 bucket private with block-public-access
- [ ] JWT short-lived access + rotating refresh tokens; refresh-token reuse detection on
- [ ] Sentry PII scrubbing enabled (mobile numbers, ID numbers)
- [ ] Dependency scan (CodeQL/Trivy/pip-audit) passing with no high CVEs
- [ ] DPDP Act 2023 alignment: consent records, data-retention policy, grievance contact published

### Database

- [ ] pgvector extension + HNSW index created and `ANALYZE` run
- [ ] `alembic upgrade head` applied; migrations reversible (tested rollback on staging)
- [ ] Seed executed; bootstrap admin password rotated
- [ ] **Automated backups**: daily snapshots, 30-day PITR (WAL archiving) — verified restore drill done
- [ ] Connection pooling sized for peak (`DB_POOL_SIZE` × workers < max_connections); pooled endpoint used on Neon/Supabase/RDS Proxy
- [ ] Read replica for admin analytics queries (avoid load on primary)

### Reliability & Operations

- [ ] Health checks wired (ALB/Render + uptime monitor like Better Stack on `/api/v1/health` and FE `/api/health`)
- [ ] Prometheus scraping prod backend; Grafana dashboards imported; alerts → on-call channel tested (fire a test alert)
- [ ] Sentry releases tagged with git SHA; release + issue alerts to Slack verified
- [ ] Log retention set (30d hot / 1y archive); log access restricted
- [ ] Rollback plan documented: Vercel instant rollback; Render previous deploy; DB = backup restore procedure rehearsed
- [ ] Background workers (embedding refresh, notification digests) scheduled and monitored

### Performance & UX

- [ ] Lighthouse ≥ 90 (mobile) on landing and dashboard; fonts subset + `display: swap`
- [ ] LLM timeouts + fallback copy configured (chat fails gracefully)
- [ ] CDN caching for static assets; API cache headers set
- [ ] Load test on chat endpoint (e.g., k6, 200 rps mixed) meets p95 < 3s

### Pre-launch

- [ ] Staging environment mirrors prod (same images, config shape)
- [ ] WCAG 2.1 AA audit passed (see `docs/07_UIUX_Documentation.md §10`)
- [ ] All 10 Indic languages smoke-tested end-to-end (register → chat → upload)
- [ ] SMS sender DLT-approved and OTP delivery verified with production gateway
- [ ] Status page + incident comms template ready

---

*End of Deployment Guide.*
