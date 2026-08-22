# JanMitra AI — Software Design Document (SDD)

**Version:** 1.0 | **Date:** 2026-08-21 | **Status:** Hackathon Release

---

## Table of Contents

1. [Introduction](#1-introduction)
2. [Design Goals & Principles](#2-design-goals--principles)
3. [High-Level Architecture](#3-high-level-architecture)
4. [Layered Architecture Overview](#4-layered-architecture-overview)
5. [Low-Level Design — Modules](#5-low-level-design--modules)
6. [Component Diagram](#6-component-diagram)
7. [Sequence Diagrams](#7-sequence-diagrams)
8. [Activity Diagrams](#8-activity-diagrams)
9. [Class Diagram](#9-class-diagram)
10. [Package Diagram](#10-package-diagram)
11. [Deployment Diagram](#11-deployment-diagram)
12. [Layer Descriptions](#12-layer-descriptions)

---

## 1. Introduction

### 1.1 Purpose

This Software Design Document describes the software design of **JanMitra AI**, an AI-powered Digital Public Infrastructure (DPI) assistant that enables Indian citizens to discover, understand, and apply for 1,500+ government schemes through natural language, voice (10 Indic languages), and document upload.

### 1.2 Scope

The SDD covers:

- High-level and low-level architecture of all nine functional modules
- The multi-agent AI layer (Citizen, Eligibility, Document, Translation, Knowledge, Notification agents)
- The RAG-based AI Knowledge Base pipeline
- Layered modular-monolith design (API → Service → Repository → DB, AI layer as a separate service)
- UML artefacts: component, sequence, activity, class, package, and deployment diagrams

### 1.3 Definitions

| Term | Meaning |
|---|---|
| RAG | Retrieval-Augmented Generation |
| DPI | Digital Public Infrastructure |
| OCR | Optical Character Recognition |
| Vector DB | pgvector / FAISS embedding store |
| Agent | LLM-driven reasoning unit with tools and a scoped role |

---

## 2. Design Goals & Principles

1. **Citizen-first simplicity** — complex AI hidden behind chat, voice, and document UX.
2. **Modular monolith** — single deployable FastAPI app with strict layering; module boundaries designed for a future microservice split.
3. **Layered separation** — API → Service → Repository → DB; AI engine is a separate internal service layer so LLM vendors can be swapped (Gemini 2.5 / OpenAI).
4. **Multilingual by default** — every user-facing string and AI output passes through the Translation layer.
5. **Offline-friendly degradation** — Tesseract OCR as local fallback for Google Vision; FAISS locally in dev, pgvector in prod.
6. **Security & privacy** — JWT auth, no PII in prompts, documents stored with restricted access.

---

## 3. High-Level Architecture

```mermaid
flowchart TB
    subgraph Client["Client Layer"]
        Citizen["Citizen<br/>(Browser / Mobile PWA)"]
        Officer["Government Officer<br/>(Dashboard)"]
    end

    subgraph Frontend["Frontend — Next.js 15 / React 19"]
        UI["UI App<br/>TypeScript · Tailwind · shadcn/ui<br/>Framer Motion · React Query · Zustand"]
    end

    subgraph Backend["Backend — FastAPI (Python 3.12) Modular Monolith"]
        API["API Layer<br/>(Routers, Schemas, Auth)"]
        SVC["Service Layer<br/>(Business Logic + Multi-Agent Orchestration)"]
        REPO["Repository Layer<br/>(SQLAlchemy)"]
        AUTH["JWT Auth Service"]
        AIL["AI Layer (separate service)"]
    end

    subgraph Data["Data Layer"]
        PG[("PostgreSQL + pgvector")]
        REDIS[("Redis<br/>cache · sessions · queues")]
        OBJ[("Object Store<br/>(uploaded docs)")]
    end

    subgraph AIServices["AI Services"]
        LLM["LLM<br/>Gemini 2.5 / OpenAI"]
        OCR["OCR<br/>Google Vision / Tesseract"]
        EMB["Embeddings<br/>Sentence Transformers"]
        WHISPER["Whisper Speech-to-Text"]
    end

    Citizen --> UI
    Officer --> UI
    UI -- "HTTPS / JSON REST" --> API
    API --> AUTH
    API --> SVC
    SVC --> REPO
    SVC --> AIL
    SVC --> REDIS
    REPO --> PG
    AIL --> LLM
    AIL --> OCR
    AIL --> EMB
    AIL --> WHISPER
    SVC --> OBJ
    EMB --> PG
```

**System flow:** Citizen → Next.js frontend → FastAPI backend → (PostgreSQL + pgvector, Redis, AI engine with LLM/OCR/embeddings, JWT auth service).

---

## 4. Layered Architecture Overview

```mermaid
flowchart LR
    subgraph L1["API Layer (FastAPI routers)"]
        R1[auth_router]
        R2[chat_router]
        R3[eligibility_router]
        R4[document_router]
        R5[voice_router]
        R6[scheme_router]
        R7[notification_router]
        R8[officer_router]
    end
    subgraph L2["Service Layer"]
        S1[ChatService]
        S2[EligibilityService]
        S3[DocumentService]
        S4[TranslationService]
        S5[KnowledgeService]
        S6[NotificationService]
        S7[FormFillingService]
        S8[AgentOrchestrator]
    end
    subgraph L3["Repository Layer (SQLAlchemy)"]
        D1[UserRepo]
        D2[SchemeRepo]
        D3[ChatRepo]
        D4[DocumentRepo]
        D5[ApplicationRepo]
        D6[NotificationRepo]
    end
    subgraph L4["AI Layer"]
        A1[RAG Pipeline]
        A2[OCR Pipeline]
        A3[Speech Pipeline]
        A4[LLM Orchestrator]
        A5[Embedding Service]
    end
    L1 --> L2 --> L3
    L2 --> L4
    L3 --> DB[("PostgreSQL + pgvector")]
```

---

## 5. Low-Level Design — Modules

### 5.1 AI Chat Assistant (RAG)

**Responsibility:** Answer citizen queries about schemes using retrieval over the AI Knowledge Base.

**Design:**

- `POST /api/v1/chat` accepts `{ session_id, message, language }`.
- `ChatService` → `AgentOrchestrator` routes to the **Knowledge Agent**.
- Pipeline: query rewrite → hybrid retrieval (vector + keyword) → rerank → LLM generation with citations → optional translation → stream to client (SSE).
- Conversation history persisted in Redis (hot) and PostgreSQL (durable); last N turns injected as context.

**Key classes:** `ChatController`, `ChatService`, `AgentOrchestrator`, `Retriever`, `Reranker`, `LLMClient`, `ChatSession`, `ChatMessage`.

### 5.2 Smart Eligibility Engine

**Responsibility:** Determine which schemes a citizen qualifies for.

**Design:**

- Citizen profile (age, income, state, category, occupation, gender, domicile, disabilities) captured via guided chat or form.
- Rules engine evaluates structured eligibility predicates stored per scheme (JSON rule trees: AND/OR/compare nodes on profile attributes).
- LLM (Eligibility Agent) assists in extracting profile attributes from free text / documents, and explains *why* a scheme matches or fails — deterministic rules decide eligibility, the LLM only explains.
- Output: ranked eligibility results with confidence, missing-data prompts, and "apply" deep links.

### 5.3 AI Document Analyzer (OCR)

**Responsibility:** Extract structured data from Aadhaar, PAN, income certificates, ration cards, marksheets, etc.

**Design:**

- Upload → virus/MIME check → store in object store → enqueue OCR job (Redis queue, async worker).
- OCR strategy: Google Vision primary (high accuracy, Hindi/Indic scripts); fallback to local Tesseract (with `hin`, `tam`, `tel`, `ben`, etc. traineddata) on API failure/quota.
- Post-processing: regex + LLM field extraction into typed schemas; field-level confidence scores; user confirmation UI before persisting to profile.

### 5.4 Voice Assistant

**Responsibility:** Hands-free access in 10 Indic languages.

**Design:**

- Client captures audio (Web Audio/MediaRecorder), streams to `POST /api/v1/voice/stream`.
- Whisper transcribes (language hint from user preference); transcript routed through the chat pipeline; response text translated to target language and synthesized back (TTS) to the client.
- Barge-in and partial-result handling on the frontend; transcript shown for transparency.

### 5.5 Multilingual Translation

**Responsibility:** Translate all content across 10 Indic languages + English.

**Design:**

- Static UI strings via i18n dictionaries; dynamic AI content via **Translation Agent** (LLM with glossary of government terminology).
- Translation cache in Redis keyed by `(hash(text), src, dst)` to avoid repeat LLM calls.
- Scheme metadata stored with per-language columns / translations table.

### 5.6 Smart Form Filling Assistant

**Responsibility:** Auto-fill government application forms.

**Design:**

- Form schema registry per scheme (field list, validators, evidence requirements).
- Mapper matches profile + extracted document fields → form fields; LLM resolves ambiguous mappings; conflicts flagged to user.
- Generates downloadable filled form (PDF) and a checklist of pending documents.

### 5.7 Government Officer Dashboard

**Responsibility:** Analytics and oversight for officers.

**Design:**

- Role-based access (`citizen`, `officer`, `admin`) enforced by JWT claims.
- Aggregated, anonymized analytics: query volumes, top schemes, eligibility pass rates, language distribution; application review queue.
- React Query-powered dashboards; server-side pagination; no cross-citizen PII exposure without audit log entry.

### 5.8 Notification Center

**Responsibility:** Deadline reminders, scheme updates, application status alerts.

**Design:**

- `NotificationService` fans out to channels: in-app (polling/SSE), email, SMS.
- Scheduled worker (Redis-based beat) scans deadlines and application statuses, generates notifications via the **Notification Agent** (drafts personalized, localized messages).
- Read/unread state, preferences (channel, language, quiet hours) per user.

### 5.9 AI Knowledge Base

**Responsibility:** Government PDFs → searchable vector knowledge.

**Design (pipeline):**

1. **Ingestion** — crawler/admin upload of gov PDFs, dedup by content hash.
2. **OCR** — for scanned PDFs (Vision → Tesseract fallback).
3. **Chunking** — recursive splitting, ~800-token chunks, 100-token overlap; scheme metadata tags attached.
4. **Embedding** — Sentence Transformers (`multiqa` / multilingual Indic model); batch embed.
5. **Indexing** — pgvector HNSW index (prod) / FAISS (dev).
6. **Retriever** — hybrid (cosine ANN + BM25 keyword), cross-encoder reranker, top-k context assembly.

---

## 6. Component Diagram

```mermaid
flowchart TB
    subgraph FE["Frontend App (Next.js)"]
        Pages[Pages / App Router]
        Components[UI Components<br/>shadcn/ui + Framer Motion]
        RQ[React Query Client]
        ZS[Zustand Stores]
    end

    subgraph BE["Backend (FastAPI Modular Monolith)"]
        AuthComp[Auth Component<br/>JWT issue/verify/refresh]
        ChatComp[Chat Component]
        EligComp[Eligibility Component]
        DocComp[Document Component]
        VoiceComp[Voice Component]
        TransComp[Translation Component]
        FormComp[Form Filling Component]
        NotifComp[Notification Component]
        OfficerComp[Officer Analytics Component]
        KBComp[Knowledge Base Component]
    end

    subgraph AIC["AI Layer"]
        Agents[Multi-Agent Orchestrator]
        RAG[RAG Pipeline]
        OCRP[OCR Pipeline]
        Speech[Speech Pipeline]
        EmbSvc[Embedding Service]
    end

    subgraph EXT["External Services"]
        Gemini[Gemini 2.5 API]
        OpenAI[OpenAI API]
        GVision[Google Vision API]
        WhisperSvc[Whisper]
        Mailer[Email/SMS Gateway]
    end

    subgraph DS["Data Stores"]
        PGDB[(PostgreSQL + pgvector)]
        RDB[(Redis)]
        OBJST[(Object Store)]
    end

    Pages --> Components --> RQ
    RQ --> AuthComp
    RQ --> ChatComp
    RQ --> EligComp
    RQ --> DocComp
    RQ --> VoiceComp
    RQ --> NotifComp
    RQ --> OfficerComp
    RQ --> FormComp
    ChatComp --> Agents
    ChatComp --> KBComp
    EligComp --> Agents
    DocComp --> OCRP
    VoiceComp --> Speech
    ChatComp --> TransComp
    NotifComp --> Mailer
    Agents --> RAG
    RAG --> EmbSvc
    RAG --> PGDB
    Agents --> Gemini
    Agents --> OpenAI
    OCRP --> GVision
    Speech --> WhisperSvc
    AuthComp --> PGDB
    ChatComp --> RDB
    DocComp --> OBJST
    NotifComp --> RDB
```

---

## 7. Sequence Diagrams

### 7.1 Chat Query with RAG

```mermaid
sequenceDiagram
    actor C as Citizen
    participant FE as Next.js Frontend
    participant API as FastAPI Chat Router
    participant SVC as ChatService
    participant ORCH as Agent Orchestrator
    participant RET as Retriever (Hybrid)
    participant VDB as pgvector / FAISS
    participant RR as Reranker
    participant LLM as Gemini 2.5 LLM
    participant TR as Translation Agent
    participant DB as PostgreSQL
    participant R as Redis

    C->>FE: Types query ("Am I eligible for PM-Kisan?")
    FE->>API: POST /api/v1/chat (JWT, session_id, message, lang)
    API->>API: Verify JWT
    API->>SVC: handle_chat()
    SVC->>R: Load recent conversation history
    SVC->>ORCH: dispatch(Knowledge Agent)
    ORCH->>ORCH: Query rewrite (LLM, fast)
    ORCH->>RET: retrieve(rewritten_query, k=20)
    RET->>VDB: ANN cosine search (top 20)
    RET->>VDB: BM25 keyword search (top 20)
    RET-->>ORCH: merged candidates
    ORCH->>RR: rerank(query, candidates)
    RR-->>ORCH: top 5 chunks + citations
    ORCH->>LLM: Generate answer (context + history + policy prompt)
    LLM-->>ORCH: Answer with citations (stream tokens)
    ORCH-->>SVC: streamed answer
    SVC->>TR: translate(answer, target_lang)
    TR-->>SVC: localized answer
    SVC->>DB: persist ChatMessage (q + a + citations)
    SVC-->>API: SSE stream
    API-->>FE: SSE: token stream
    FE-->>C: Rendered answer + source links
```

### 7.2 Document Upload / OCR

```mermaid
sequenceDiagram
    actor C as Citizen
    participant FE as Frontend
    participant API as Document Router
    participant SVC as DocumentService
    participant OBJ as Object Store
    participant Q as Redis Queue
    participant W as OCR Worker
    participant GV as Google Vision
    participant TC as Tesseract (fallback)
    participant EX as LLM Field Extractor
    participant DB as PostgreSQL

    C->>FE: Uploads Aadhaar scan (image/PDF)
    FE->>API: POST /api/v1/documents (multipart, JWT)
    API->>SVC: create_document()
    SVC->>SVC: MIME / size / virus validation
    SVC->>OBJ: store file (encrypted)
    SVC->>DB: Document(status=QUEUED)
    SVC->>Q: enqueue OCR job
    SVC-->>FE: 202 Accepted (document_id)
    FE-->>C: "Processing..." spinner
    Q->>W: dequeue job
    W->>GV: detect_text(image)
    alt Vision succeeds
        GV-->>W: raw text + confidence
    else Vision fails / quota exceeded
        W->>TC: local OCR (Indic traineddata)
        TC-->>W: raw text
    end
    W->>EX: extract_fields(text, doc_type schema)
    EX-->>W: {name, dob, aadhaar_masked, ...} + confidence
    W->>DB: Update Document(status=PROCESSED, fields)
    W->>Q: publish completion event
    FE->>API: GET /api/v1/documents/{id} (poll / SSE)
    API-->>FE: extracted fields
    FE-->>C: Review & confirm fields
    C->>FE: Confirms
    FE->>API: PATCH /documents/{id}/confirm
    API->>DB: Fields merged into citizen profile
```

### 7.3 Eligibility Check

```mermaid
sequenceDiagram
    actor C as Citizen
    participant FE as Frontend
    participant API as Eligibility Router
    participant SVC as EligibilityService
    participant EA as Eligibility Agent (LLM)
    participant RE as Rules Engine
    participant DB as PostgreSQL

    C->>FE: "Check my eligibility" (chat or form)
    FE->>API: POST /api/v1/eligibility/check (profile)
    API->>SVC: check_eligibility(user_id)
    SVC->>DB: load citizen profile + documents
    alt profile incomplete
        SVC->>EA: generate_missing_questions(missing attrs)
        EA-->>SVC: clarifying questions (localized)
        SVC-->>FE: 200 questions → ask citizen
        C->>FE: answers
        FE->>API: POST /eligibility/check (updated profile)
        API->>SVC: check_eligibility()
    end
    SVC->>DB: load active schemes + rule trees
    SVC->>RE: evaluate(profile, rules[1500+])
    RE-->>SVC: eligible[], not_eligible[](failed rules)
    SVC->>EA: explain(results, user language)
    EA-->>SVC: human-readable reasons per scheme
    SVC->>DB: persist EligibilityResult
    SVC-->>API: ranked results + reasons
    API-->>FE: 200 results
    FE-->>C: "You qualify for 6 schemes..." with Apply buttons
```

### 7.4 Voice Query

```mermaid
sequenceDiagram
    actor C as Citizen
    participant FE as Frontend (Mic UI)
    participant API as Voice Router
    participant SVC as VoiceService
    participant WH as Whisper STT
    participant CHAT as ChatService (RAG)
    participant TR as Translation Agent
    participant TTS as TTS Engine

    C->>FE: Taps mic, speaks (Hindi)
    FE->>FE: Record audio (MediaRecorder)
    FE->>API: POST /api/v1/voice/transcribe (audio blob, JWT)
    API->>SVC: handle_voice()
    SVC->>WH: transcribe(audio, lang_hint=hi)
    WH-->>SVC: transcript (Hindi)
    SVC->>TR: translate_to_intent_language(transcript)
    TR-->>SVC: normalized query
    SVC->>CHAT: handle_chat(query)
    Note over CHAT: Full RAG pipeline (see 7.1)
    CHAT-->>SVC: answer + citations
    SVC->>TR: translate(answer → Hindi)
    TR-->>SVC: Hindi answer
    SVC->>TTS: synthesize(Hindi answer)
    TTS-->>SVC: audio stream
    SVC-->>API: { transcript, answer_text, audio }
    API-->>FE: 200 payload (or SSE stream)
    FE-->>C: Plays Hindi audio + shows transcript & answer
```

### 7.5 Authentication Flow (JWT)

```mermaid
sequenceDiagram
    actor U as User
    participant FE as Frontend
    participant API as Auth Router
    participant AUTH as Auth Service
    participant DB as PostgreSQL
    participant R as Redis

    U->>FE: Submits phone/OTP or email+password
    FE->>API: POST /api/v1/auth/login
    API->>AUTH: authenticate(credentials)
    AUTH->>DB: verify user + bcrypt hash
    alt valid
        AUTH->>AUTH: sign access_token (15 min, HS256)
        AUTH->>AUTH: sign refresh_token (7 days)
        AUTH->>R: store refresh token (jti, TTL)
        AUTH-->>API: tokens + user profile
        API-->>FE: 200 { access_token, refresh_token }
        FE->>FE: store tokens (httpOnly cookie / memory)
    else invalid
        API-->>FE: 401 Unauthorized
    end
    Note over FE,API: Later — access token expires
    FE->>API: GET /api/v1/chat (expired token)
    API-->>FE: 401 token_expired
    FE->>API: POST /api/v1/auth/refresh (refresh_token)
    API->>AUTH: rotate_refresh(jti)
    AUTH->>R: validate jti, revoke old, issue new pair
    AUTH-->>API: new access + refresh tokens
    API-->>FE: 200 new tokens
    U->>FE: Logout
    FE->>API: POST /api/v1/auth/logout
    API->>R: blacklist access jti, delete refresh
    API-->>FE: 204 No Content
```

---

## 8. Activity Diagrams

### 8.1 End-to-End Citizen Journey

```mermaid
flowchart TD
    A([Start]) --> B[Register / Login]
    B --> C{Profile complete?}
    C -- No --> D[Complete profile or<br/>upload documents]
    D --> E[OCR extracts fields]
    E --> F{User confirms fields?}
    F -- No --> G[Edit fields manually]
    G --> C
    F -- Yes --> C
    C -- Yes --> H{Interaction mode}
    H -- Text --> I[Chat query]
    H -- Voice --> J[Speak query<br/>Whisper STT]
    H -- Document --> K[Upload doc for analysis]
    J --> I
    K --> L[OCR + field extraction]
    L --> I
    I --> M[Agent orchestration + RAG]
    M --> N{Eligibility requested?}
    N -- Yes --> O[Rules engine evaluates schemes]
    O --> P[Show eligible schemes + reasons]
    N -- No --> Q[Show answer + citations]
    P --> R{User applies?}
    R -- Yes --> S[Smart form filling]
    S --> T[Download filled form + checklist]
    T --> U[Notification: deadline reminders]
    R -- No --> Q
    Q --> V{Another query?}
    V -- Yes --> H
    V -- No --> W([End])
    U --> W
```

### 8.2 OCR Document Processing Activity

```mermaid
flowchart TD
    A([Document uploaded]) --> B[Validate MIME / size / malware]
    B -- invalid --> Z1([Reject with error])
    B -- valid --> C[Encrypt & store in object store]
    C --> D[Enqueue OCR job]
    D --> E[Try Google Vision OCR]
    E -- success --> G[Raw text extracted]
    E -- failure/quota --> F[Tesseract local OCR<br/>Indic language packs]
    F --> G
    G --> H{Text quality OK?<br/>confidence check}
    H -- No --> I[Flag for manual review]
    I --> Z2([Await user correction])
    H -- Yes --> J[LLM field extraction<br/>against doc-type schema]
    J --> K[Attach confidence per field]
    K --> L[User confirms/corrects fields]
    L --> M[Merge into citizen profile]
    M --> N[Trigger re-eligibility check]
    N --> O([Done])
```

---

## 9. Class Diagram

Main domain classes of the backend (attributes abbreviated).

```mermaid
classDiagram
    class User {
        +UUID id
        +string phone
        +string email
        +string password_hash
        +UserRole role
        +string preferred_language
        +datetime created_at
        +login() TokenPair
        +refreshToken() TokenPair
        +logout()
    }

    class CitizenProfile {
        +UUID user_id
        +int age
        +string gender
        +string state
        +string district
        +decimal annual_income
        +string social_category
        +string occupation
        +bool disability
        +bool rural
        +dict extra_attributes
        +completeness() float
    }

    class Scheme {
        +UUID id
        +string name
        +string department
        +string state
        +dict eligibility_rules
        +json benefits
        +json documents_required
        +dict translations
        +bool active
        +match(profile) bool
    }

    class EligibilityRule {
        +UUID id
        +UUID scheme_id
        +RuleNode root
        +evaluate(profile) EvalOutcome
    }

    class EligibilityResult {
        +UUID id
        +UUID user_id
        +list eligible_scheme_ids
        +list failed_with_reasons
        +float confidence
        +datetime checked_at
    }

    class Document {
        +UUID id
        +UUID user_id
        +DocumentType doc_type
        +string storage_key
        +DocStatus status
        +dict extracted_fields
        +float ocr_confidence
        +string ocr_engine
        +confirm(fields)
    }

    class ChatSession {
        +UUID id
        +UUID user_id
        +string language
        +datetime started_at
    }

    class ChatMessage {
        +UUID id
        +UUID session_id
        +string role
        +string content
        +list citations
        +datetime created_at
    }

    class Application {
        +UUID id
        +UUID user_id
        +UUID scheme_id
        +AppStatus status
        +json form_data
        +datetime submitted_at
        +submit()
        +withdraw()
    }

    class Notification {
        +UUID id
        +UUID user_id
        +NotificationType type
        +string title
        +string body
        +string language
        +bool read
        +markRead()
    }

    class KnowledgeChunk {
        +UUID id
        +UUID source_doc_id
        +string content
        +vector embedding
        +json metadata
        +string scheme_tag
    }

    class AgentBase {
        <<abstract>>
        +string name
        +list tools
        +run(task) AgentResult
    }

    class CitizenAgent
    class EligibilityAgent
    class DocumentAgent
    class TranslationAgent
    class KnowledgeAgent
    class NotificationAgent

    User "1" --> "0..1" CitizenProfile : has
    User "1" --> "*" ChatSession : owns
    User "1" --> "*" Document : uploads
    User "1" --> "*" Application : submits
    User "1" --> "*" Notification : receives
    User "1" --> "*" EligibilityResult : generates
    ChatSession "1" --> "*" ChatMessage : contains
    Scheme "1" --> "1..*" EligibilityRule : defined by
    Scheme "1" --> "*" Application : target of
    Application "*" --> "1" Scheme : refers
    KnowledgeChunk }o--|| Scheme : tagged
    AgentBase <|-- CitizenAgent
    AgentBase <|-- EligibilityAgent
    AgentBase <|-- DocumentAgent
    AgentBase <|-- TranslationAgent
    AgentBase <|-- KnowledgeAgent
    AgentBase <|-- NotificationAgent
```

---

## 10. Package Diagram

```mermaid
flowchart TB
    subgraph repo["janmitra-ai/"]
        subgraph frontendPkg["frontend/ (Next.js)"]
            app["app/ — routes & pages"]
            components["components/ — shadcn/ui"]
            hooks["hooks/ — React Query hooks"]
            stores["stores/ — Zustand"]
            lib["lib/ — api client, i18n, audio"]
        end
        subgraph backendPkg["backend/ (FastAPI)"]
            subgraph apiPkg["api/"]
                routers["routers/ — auth, chat, eligibility,<br/>documents, voice, schemes, notifications, officer"]
                schemas["schemas/ — Pydantic models"]
                deps["deps/ — auth guards, DI"]
            end
            subgraph servicesPkg["services/"]
                chatSvc["chat_service"]
                eligSvc["eligibility_service"]
                docSvc["document_service"]
                transSvc["translation_service"]
                notifSvc["notification_service"]
                formSvc["form_filling_service"]
                kbSvc["knowledge_service"]
                orchestrator["agents/ — orchestrator + 6 agents"]
            end
            subgraph repositoriesPkg["repositories/"]
                userRepo["user_repo"]
                schemeRepo["scheme_repo"]
                chatRepo["chat_repo"]
                docRepo["document_repo"]
                appRepo["application_repo"]
                notifRepo["notification_repo"]
            end
            subgraph aiPkg["ai/ (AI Layer)"]
                rag["rag/ — ingest, chunk, embed, retrieve, rerank"]
                ocr["ocr/ — vision_client, tesseract_engine"]
                speech["speech/ — whisper, tts"]
                llm["llm/ — gemini, openai, prompts"]
            end
            models["models/ — SQLAlchemy ORM"]
            core["core/ — config, security, logging"]
            workers["workers/ — OCR & notification jobs"]
        end
        dbMig["alembic/ — migrations"]
        docker["docker/ — compose files"]
        cicd[".github/workflows/ — CI/CD"]
    end

    routers --> servicesPkg
    servicesPkg --> repositoriesPkg
    servicesPkg --> aiPkg
    repositoriesPkg --> models
    models --> dbMig
    workers --> servicesPkg
    routers --> core
    frontendPkg -.->|REST/HTTPS| routers
```

---

## 11. Deployment Diagram

```mermaid
flowchart TB
    subgraph UserDevices["User Devices"]
        BR[Browser / PWA]
        MB[Mobile Browser]
    end

    subgraph Vercel["Vercel (Frontend)"]
        EDGE[Edge CDN]
        NEXT[Next.js 15 App<br/>SSR + Static]
    end

    subgraph Render["Render / AWS (Backend)"]
        LB[Load Balancer / TLS]
        API1[FastAPI Instance 1]
        API2[FastAPI Instance 2]
        WRK[Background Workers<br/>OCR · Notifications · KB ingest]
    end

    subgraph DataInfra["Managed Data (Render/AWS)"]
        PGS[(PostgreSQL 16 + pgvector)]
        RDS[(Redis)]
        S3[(Object Store / S3)]
    end

    subgraph ExtAI["External AI APIs"]
        G1[Gemini 2.5]
        G2[OpenAI]
        G3[Google Vision]
    end

    subgraph Obs["Observability"]
        PROM[Prometheus]
        GRAF[Grafana]
        SENTRY[Sentry]
    end

    subgraph CI["GitHub Actions CI/CD"]
        GHA[Build · Test · Deploy]
    end

    BR --> EDGE
    MB --> EDGE
    EDGE --> NEXT
    NEXT -- "REST API" --> LB
    LB --> API1
    LB --> API2
    API1 --> PGS
    API1 --> RDS
    API2 --> PGS
    API2 --> RDS
    WRK --> PGS
    WRK --> RDS
    WRK --> S3
    API1 --> G1
    API2 --> G3
    WRK --> G3
    API1 -.metrics.-> PROM
    GRAF --> PROM
    SENTRY -.errors.-> API1
    GHA --> Vercel
    GHA --> Render
```

---

## 12. Layer Descriptions

### 12.1 API Layer

- **Location:** `backend/app/api/`
- FastAPI routers, one per module (`auth`, `chat`, `eligibility`, `documents`, `voice`, `schemes`, `notifications`, `officer`).
- Responsibilities: request validation (Pydantic schemas), JWT dependency guards, rate limiting, response shaping, OpenAPI docs generation, SSE streaming endpoints.
- **Rules:** no business logic; delegates exclusively to the Service Layer; never touches SQLAlchemy models directly.

### 12.2 Service Layer

- **Location:** `backend/app/services/`
- Implements all business logic: eligibility evaluation orchestration, chat session management, document workflows, translation coordination, form filling, notification fan-out, and officer analytics queries.
- Hosts the **Agent Orchestrator** which routes tasks to the six domain agents (Citizen, Eligibility, Document, Translation, Knowledge, Notification), passing shared context and merging results.
- Manages transactions (unit-of-work), caching policy, and event publishing to Redis queues.

### 12.3 Repository Layer

- **Location:** `backend/app/repositories/`
- One repository per aggregate (User, Scheme, Chat, Document, Application, Notification, KnowledgeChunk).
- Encapsulates all SQLAlchemy queries, including pgvector similarity search (`ORDER BY embedding <=> :q`), pagination, and eager-loading strategies.
- **Rules:** returns ORM models or typed DTOs; no HTTP or LLM concerns; fully unit-testable with an in-memory/SQLite fixture (pgvector stubbed in dev FAISS mode).

### 12.4 AI Layer

- **Location:** `backend/app/ai/` — deliberately isolated as an internal service boundary.
- Sub-pipelines: **RAG** (ingest → chunk → embed → index → retrieve → rerank → generate), **OCR** (Vision primary, Tesseract fallback), **Speech** (Whisper STT, TTS), **LLM orchestration** (Gemini 2.5 primary, OpenAI secondary; prompt templates, token budgeting, retries with backoff).
- Exposes a narrow interface (`generate`, `retrieve`, `extract_fields`, `transcribe`, `translate`) so services remain model-agnostic and vendors can be swapped or mocked in tests.

---

*End of Software Design Document — JanMitra AI.*
