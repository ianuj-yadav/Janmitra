# JanMitra AI — Technical Architecture

**Version:** 1.0 | **Date:** 2026-08-21 | **Status:** Hackathon Release

---

## Table of Contents

1. [Architecture Overview](#1-architecture-overview)
2. [Cloud Architecture (Vercel + Render/AWS)](#2-cloud-architecture)
3. [AI Architecture](#3-ai-architecture)
4. [RAG Pipeline](#4-rag-pipeline)
5. [OCR Pipeline](#5-ocr-pipeline)
6. [Authentication Flow](#6-authentication-flow)
7. [Notification Architecture](#7-notification-architecture)
8. [Modular Monolith vs Microservices](#8-modular-monolith-vs-microservices)
9. [Deployment Strategy](#9-deployment-strategy)
10. [Observability](#10-observability)

---

## 1. Architecture Overview

JanMitra AI is built as a **modular monolith with strict layering**:

- **Frontend:** Next.js 15 / React 19 / TypeScript on Vercel.
- **Backend:** FastAPI (Python 3.12) on Render/AWS as a single deployable, internally partitioned into modules (`chat`, `eligibility`, `documents`, `voice`, `translation`, `form-filling`, `notifications`, `officer`, `knowledge-base`).
- **AI Layer:** a separate in-process service boundary wrapping LLM, RAG, OCR, speech, and embeddings — model-agnostic and mockable.
- **Data:** PostgreSQL 16 + pgvector (primary store + vector index), Redis (cache, sessions, queues), object storage for documents.

**Key quality attributes:** low first-response latency (streaming), multilingual correctness, graceful degradation of every external AI dependency, and cost control (caching, small-model routing).

---

## 2. Cloud Architecture

Hosting split: **Vercel** for the frontend (global edge CDN, instant Next.js previews), **Render/AWS** for the backend and data plane (Python runtime, workers, managed Postgres/Redis).

```mermaid
flowchart TB
    subgraph Users["Users"]
        CIT[Citizen Browser/PWA]
        OFF[Officer Dashboard]
    end

    subgraph VercelZone["Vercel"]
        CDN[Edge Network CDN + WAF]
        NEXTAPP[Next.js 15 Build<br/>App Router · ISR · API passthrough]
        PREVIEW[Preview Deployments<br/>per PR]
    end

    subgraph RenderAWS["Render / AWS"]
        LB[TLS Termination + Load Balancer]
        subgraph AppTier["Application Tier (auto-scale 2→N)"]
            FAPI[FastAPI Web Service<br/>Docker image]
        end
        subgraph WorkerTier["Worker Tier"]
            OCRW[OCR Worker<br/>Tesseract bundled]
            NOTW[Notification Worker<br/>scheduled scans]
            KBW[KB Ingestion Worker<br/>chunk + embed]
        end
        PG[(PostgreSQL 16<br/>+ pgvector HNSW)]
        REDIS[(Redis<br/>cache · queues · sessions)]
        S3[(S3 / Object Store<br/>encrypted docs)]
    end

    subgraph AIExt["External AI Providers"]
        GEM[Gemini 2.5 API]
        OAI[OpenAI API]
        GV[Google Vision OCR]
    end

    CIT --> CDN
    OFF --> CDN
    CDN --> NEXTAPP
    NEXTAPP -- "REST + SSE (HTTPS)" --> LB
    LB --> FAPI
    FAPI --> PG
    FAPI --> REDIS
    FAPI --> S3
    FAPI --> GEM
    FAPI --> OAI
    FAPI --> GV
    REDIS -- queue jobs --> OCRW
    REDIS --> NOTW
    REDIS --> KBW
    OCRW --> GV
    OCRW --> S3
    OCRW --> PG
    NOTW --> PG
    KBW --> PG
```

**Notes**

- The frontend calls the backend only via `NEXT_PUBLIC_API_URL`; CORS locked to the Vercel domain(s).
- Web (API) tier and worker tier share the same Docker image with different entrypoints (`uvicorn` vs `arq`/`celery`-style worker), keeping environments identical.
- All secrets via Render/AWS environment variables; never in the repo.

---

## 3. AI Architecture

### 3.1 LLM Orchestration

A single **AI facade** hides vendors behind one interface. Routing policy:

| Task | Model | Why |
|---|---|---|
| Answer generation (RAG) | Gemini 2.5 Flash | Long context, cost, Indic quality |
| Field extraction / JSON mode | Gemini 2.5 or OpenAI GPT (JSON mode) | Structured output reliability |
| Query rewrite, classification | Small / fast model or local classifier | Latency & cost |
| Translation agent | Gemini 2.5 + glossary | Indic nuance |
| Embeddings | Sentence Transformers (multilingual, self-hosted) | Free, private, no per-call cost |

Reliability: retry with exponential backoff (3x), circuit breaker per vendor, automatic failover Gemini → OpenAI, and deterministic (non-LLM) fallbacks for eligibility decisions.

### 3.2 Multi-Agent Graph

```mermaid
flowchart TB
    IN[User Query / Task<br/>text · voice transcript · document event] --> ROUTER{Supervisor<br/>Intent Router}

    ROUTER -- "general / scheme info" --> KA[Knowledge Agent<br/>RAG retrieval + cited answer]
    ROUTER -- "eligibility" --> EA[Eligibility Agent<br/>profile extraction + explanation]
    ROUTER -- "document uploaded" --> DA[Document Agent<br/>OCR fields → profile merge]
    ROUTER -- "language != en" --> TA[Translation Agent<br/>glossary-based localization]
    ROUTER -- "deadline / status event" --> NA[Notification Agent<br/>draft localized alerts]
    ROUTER -- "ambiguity / onboarding" --> CA[Citizen Agent<br/>guided Q&A, profiling]

    KA --> TOOLS[(Shared Tools:<br/>retriever · scheme_db · profile · form_mapper)]
    EA --> TOOLS
    DA --> TOOLS
    CA --> TOOLS

    KA --> SYN{Synthesizer}
    EA --> SYN
    DA --> SYN
    CA --> SYN
    NA --> OUT2[Notification Worker → channels]
    TA -. translates .-> SYN

    SYN --> SAFETY{Output Guardrail<br/>PII scrub · citation check · tone}
    SAFETY -- pass --> RESP[Streamed Response to Citizen]
    SAFETY -- fail --> RETRY[Regenerate / fallback template]
    RETRY --> SYN
```

**Orchestration model:** a supervisor/router pattern (implemented with a LangChain-based graph). Each agent is a role-scoped node with: a system prompt, an allowed tool list, and a typed output schema. Agents never talk to the DB directly — they go through service-layer tools, preserving the layered architecture. Shared conversational state (profile attributes, last retrievals) is carried in a per-session context object cached in Redis.

---

## 4. RAG Pipeline

The knowledge base turns thousands of government PDF pages into cited, trustworthy answers.

### 4.1 Pipeline Overview

```mermaid
flowchart LR
    subgraph Ingest["1. Ingestion (offline, worker)"]
        SRC[Gov PDFs / pages<br/>admin upload + crawl] --> DEDUP[Dedup by content hash]
        DEDUP --> OCRQ{Text layer present?}
        OCRQ -- no --> OCRA[OCR: Vision → Tesseract]
        OCRQ -- yes --> CLEAN
        OCRA --> CLEAN[Text cleanup<br/>normalize, fix hyphenation]
    end
    subgraph Chunk["2. Chunking"]
        CLEAN --> SPLIT[Recursive splitter<br/>~800 tokens, 100 overlap<br/>section-aware]
        SPLIT --> META[Attach metadata:<br/>scheme, dept, state, date]
    end
    subgraph Embed["3. Embedding & Indexing"]
        META --> EMB[Sentence Transformers<br/>multilingual Indic model]
        EMB --> IDX[(Vector index:<br/>FAISS dev / pgvector HNSW prod)]
        META --> BM25[(BM25 keyword index)]
    end
    subgraph Query["4. Online query path"]
        Q[User query] --> RW[Query rewrite<br/>(LLM, history-aware)]
        RW --> ANN[ANN vector search<br/>top-20 cosine]
        RW --> KW[BM25 search top-20]
        ANN --> MERGE[Reciprocal-rank fusion]
        KW --> MERGE
        MERGE --> RR[Cross-encoder rerank<br/>top-5]
        RR --> CTX[Context assembly<br/>token budget + dedup]
        CTX --> GEN[Gemini 2.5 generation<br/>citations required]
        GEN --> GUARD[Citation & safety check]
        GUARD --> ANS[Answer + sources]
    end
```

### 4.2 Stage Details

| Stage | Design decisions |
|---|---|
| **Ingestion** | Content-hash dedup avoids re-embedding revised circulars; sources tracked for citations and freshness (re-crawl cadence per department). |
| **Chunking** | Section-aware recursive splitting keeps eligibility tables intact; tables serialized row-wise so each criterion is retrievable. Overlap prevents boundary clause loss. |
| **Embedding** | One multilingual model for all 11 languages so a Hindi query can retrieve English PDFs; batch embedding on the worker; embedding stored as `vector(384/768)` column. |
| **Indexing** | pgvector HNSW (`m=16, ef_construction=64`) in prod; FAISS flat index in dev for zero-infra local runs. Same retriever interface for both. |
| **Hybrid retrieval** | Vector alone misses exact scheme codes/names; BM25 alone misses paraphrase. RRF fusion gives both. |
| **Reranking** | Cross-encoder reranks fused top-40 → top-5; biggest quality win per ms spent. |
| **Generation** | Prompt enforces: answer only from context, cite chunk IDs, say "not found in official documents" when unsupported, respond in the user's language. |

---

## 5. OCR Pipeline

Strategy: **Google Vision primary, Tesseract fallback**, chosen per document at runtime.

```mermaid
flowchart TD
    UP[Document uploaded<br/>image / PDF page] --> PRE[Preprocess:<br/>deskew · denoise · binarize ·<br/>resize to Vision-optimal DPI]
    PRE --> TRYV{Google Vision API}
    TRYV -- "success" --> CONFV{Mean confidence ≥ threshold?}
    CONFV -- yes --> TXT[Raw text]
    CONFV -- no --> FALL
    TRYV -- "error / quota / offline" --> FALL[Fallback: Tesseract local<br/>lang packs: hin, tam, tel, ben,<br/>mar, guj, kan, mal, pan, asm + eng]
    FALL --> CONFT{Text quality OK?}
    CONFT -- no --> MANUAL[Queue manual review<br/>notify user to retake photo]
    CONFT -- yes --> TXT
    TXT --> EXTRACT[LLM structured extraction<br/>doc-type JSON schema<br/>e.g. Aadhaar / PAN / income cert]
    EXTRACT --> VALIDATE[Validation rules:<br/>checksums (Aadhaar Verhoeff),<br/>date sanity, mask sensitive IDs]
    VALIDATE --> FIELDS[Typed fields + per-field confidence]
    FIELDS --> USERCONF[User confirmation screen]
    USERCONF -- confirm --> PROFILE[Merge into citizen profile]
    USERCONF -- edit --> PROFILE
```

**Selection rationale**

| | Google Vision | Tesseract |
|---|---|---|
| Indic accuracy | High | Medium (font-dependent) |
| Cost | Per-call | Free |
| Latency | Network-bound | CPU-bound (worker) |
| Offline/quota failure | N/A | Works |
| Role | Primary | Fallback + dev/test |

Documents are encrypted at rest; extracted sensitive identifiers are masked (e.g., Aadhaar shown as `XXXX-XXXX-1234`) and never sent to the LLM in full.

---

## 6. Authentication Flow

JWT-based auth with short-lived **access tokens** and rotating **refresh tokens**.

- Access token: 15 min, HS256, carries `sub`, `role` (`citizen|officer|admin`), `jti`.
- Refresh token: 7 days, stored in Redis keyed by `jti` → enables instant revocation and rotation (old refresh invalid on every use).
- Frontend keeps access token in memory; refresh token in `httpOnly`, `Secure`, `SameSite=strict` cookie.

```mermaid
sequenceDiagram
    actor U as User
    participant FE as Next.js Frontend
    participant API as FastAPI
    participant AUTH as Auth Service
    participant R as Redis
    participant DB as PostgreSQL

    U->>FE: Login (phone+OTP / email+password)
    FE->>API: POST /auth/login
    API->>AUTH: verify credentials
    AUTH->>DB: fetch user, bcrypt compare
    AUTH->>AUTH: sign access(15m) + refresh(7d)
    AUTH->>R: SET refresh jti (TTL 7d)
    AUTH-->>API: token pair
    API-->>FE: 200 (refresh in httpOnly cookie)
    FE->>API: API calls with Bearer access token
    API->>API: verify signature + expiry + jti blacklist

    Note over FE,API: ~15 minutes later
    FE->>API: request with expired access token
    API-->>FE: 401 token_expired
    FE->>API: POST /auth/refresh (cookie)
    API->>AUTH: rotate
    AUTH->>R: check jti exists → DEL old, SET new
    AUTH->>AUTH: sign fresh pair
    AUTH-->>API: new tokens
    API-->>FE: 200 new pair (silent re-auth)

    U->>FE: Logout
    FE->>API: POST /auth/logout
    API->>R: blacklist access jti (TTL=15m), DEL refresh
    API-->>FE: 204
```

**Hardening:** rate limiting on `/auth/*`, OTP throttling, bcrypt cost 12, all auth endpoints behind HTTPS only, role claims re-checked per request by FastAPI dependency guards.

---

## 7. Notification Architecture

```mermaid
flowchart TB
    subgraph Triggers["Trigger Sources"]
        CHAT[Chat events<br/>eligibility results]
        DOC[Document events<br/>processed / needs review]
        APP[Application status changes]
        CRON[Scheduled scans<br/>deadline reminders]
    end

    subgraph Core["Notification Service"]
        PREF[Preference Filter<br/>channel · language · quiet hours]
        NA[Notification Agent<br/>drafts localized message]
        DEDUP[Dedup & throttle<br/>Redis]
    end

    subgraph Channels["Delivery Channels"]
        INAPP[In-App<br/>SSE + bell inbox]
        EMAIL[Email gateway]
        SMS[SMS gateway]
    end

    DB[(notifications table)] --> INAPP
    Triggers --> PREF --> NA --> DEDUP
    DEDUP --> INAPP
    DEDUP --> EMAIL
    DEDUP --> SMS
    DEDUP --> DB
```

Design: events are enqueued in Redis; a worker fans out. The Notification Agent personalizes and localizes content (10 Indic languages) using the user's preferred language; deterministic templates are the fallback if the LLM is unavailable. Deadline reminders are produced by a periodic scan of scheme deadlines against saved eligibility results and draft applications.

---

## 8. Modular Monolith vs Microservices

### 8.1 Why a modular monolith (for this project)

| Factor | Modular monolith (chosen) | Microservices |
|---|---|---|
| Hackathon velocity | One repo, one deploy, no inter-service debug | Slow bootstrap |
| Infra cost | 1 web service + 1 worker + managed DB | N services, service mesh, per-service DBs |
| Team size | 1 small team | Needs ownership boundaries |
| Transactional integrity | Local transactions (eligibility + profile + result) | Distributed sagas |
| Deploy risk | Single pipeline, atomic | Coordinated versioning |
| Operational maturity | Prometheus/Grafana/Sentry sufficient | Tracing, mesh, on-call rotation |

The monolith is **not** a big ball of mud: modules communicate only through service interfaces and events, share nothing but the DB schema, and the AI layer is already a hard internal boundary.

### 8.2 Future microservice split

Extraction order when scale demands it (highest load / isolation value first):

1. **AI Service** (RAG + LLM orchestration) — GPU-friendly scaling, independent of business logic. Already a separate layer; lift-and-shift.
2. **OCR/Document Service** — CPU-heavy workers; split with a queue contract.
3. **Notification Service** — naturally asynchronous, event-fed.
4. **Voice Service** — Whisper inference isolation.
5. Chat/Eligibility remain in the core monolith (they are read-mostly and share transactions).

```mermaid
flowchart LR
    subgraph Now["Phase 0 — Today: Modular Monolith"]
        M[FastAPI App<br/>all modules + AI layer]
    end
    subgraph P1["Phase 1"]
        M2[Core Monolith] <-->|REST/gRPC| AI1[AI/RAG Service]
        M2 <-->|queue| OCR1[OCR Service]
    end
    subgraph P2["Phase 2"]
        CORE[Core: chat · eligibility · forms] <--> AI2[AI/RAG Service]
        CORE <--> OCR2[OCR Service]
        CORE <--events--> NOTI[Notification Service]
        CORE <--> VOI[Voice Service]
    end
    M --> P1 --> P2
```

---

## 9. Deployment Strategy

### 9.1 Environments

| Env | Frontend | Backend | Data | Purpose |
|---|---|---|---|---|
| **local** | `next dev` | `uvicorn --reload` + Docker Compose (Postgres, Redis, Tesseract) | Local containers, FAISS | Development |
| **preview** | Vercel per-PR URL | Render preview service on PR | Separate DB | Stakeholder review |
| **staging** | `staging.janmitra.ai` | Render staging service | Managed PG (staging schema) | Integration, load tests |
| **production** | `janmitra.ai` | Render/AWS, 2+ instances, autoscale | Managed PG + pgvector, Redis | Live |

### 9.2 CI/CD pipeline (GitHub Actions)

```mermaid
flowchart LR
    PR[Pull Request] --> LINT[Lint: ruff · eslint · tsc]
    LINT --> TEST[Tests: pytest · vitest/playwright]
    TEST --> BUILD[Build Docker images]
    BUILD --> PREVIEWD[Deploy previews<br/>Vercel PR + Render preview]
    PR --> MERGE[Merge to main]
    MERGE --> MIGR[Alembic migration check]
    MIGR --> DEPLOYSTG[Auto-deploy staging]
    DEPLOYSTG --> SMOKE[Smoke + health checks]
    SMOKE --> GATE{Manual approval}
    GATE -- approve --> DEPLOYPROD[Production deploy]
    GATE -- reject --> ROLLB[Rollback / fix]
    DEPLOYPROD --> CANARY[Canary 10% traffic]
    CANARY --> FULL[Full rollout]
    CANARY -- "error budget burn" --> ROLLB
```

### 9.3 Blue-green / canary notes

- **Vercel** gives instant immutable deploys and one-click rollback for the frontend; old deployment stays warm — effectively blue-green by default.
- **Render/AWS backend:** run two services (`green` new, `blue` current) behind the load balancer; shift traffic 10% → 50% → 100% (canary), watching Prometheus error-rate and p95 latency; promote or roll back by weight change. Database migrations must be **backward-compatible** (expand/contract pattern: add nullable columns first, never rename in the same release) so both versions run simultaneously.
- **Workers:** deploy new workers first (drain old queues), then web tier — consumers are always compatible with in-flight jobs.

---

## 10. Observability

- **Prometheus** scrapes FastAPI metrics: request rate, latency histograms, LLM call duration/cost counters, OCR fallback rate, queue depth.
- **Grafana** dashboards: citizen funnel (query → eligibility → apply), AI quality proxies (citation coverage, "not found" rate), infra health.
- **Sentry** for frontend + backend exception tracking with release tagging.
- Alerting: p95 chat latency > 8s, LLM provider error rate > 5%, OCR queue depth > 500, refresh-token failures spike (possible token abuse).

---

*End of Technical Architecture — JanMitra AI.*
