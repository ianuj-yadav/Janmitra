# JanMitra AI — UML Documentation

**Version:** 1.0 | **Date:** 2026-08-21

All diagrams are Mermaid and render directly on GitHub/GitLab.

**Contents:** Use Case · Activity (eligibility, chat) · Sequence (auth, chat RAG, OCR upload, voice) · Class · Component · Deployment · State (user account, application, document) · ER · Data Flow (DFD Level 0, 1, 2).

---

## 1. Use Case Diagram

```mermaid
flowchart LR
    subgraph Actors
        CIT[Citizen]
        OFF[Government Officer]
        ADM[Administrator]
        SYS[Notification Scheduler<br/>(system actor)]
    end

    subgraph JanMitraAI["JanMitra AI"]
        UC1((Register / Login<br/>JWT))
        UC2((Ask AI Chat Assistant<br/>about schemes))
        UC3((Speak Query<br/>in 10 Indic languages))
        UC4((Upload Document<br/>for OCR analysis))
        UC5((Check Scheme<br/>Eligibility))
        UC6((Auto-fill Application<br/>Form))
        UC7((Receive Notifications<br/>deadlines / status))
        UC8((Manage Profile<br/>& Language))
        UC9((View Analytics<br/>Dashboard))
        UC10((Review Application<br/>Queue))
        UC11((Ingest Government PDFs<br/>into Knowledge Base))
        UC12((Manage Schemes<br/>& Rules))
    end

    CIT --> UC1
    CIT --> UC2
    CIT --> UC3
    CIT --> UC4
    CIT --> UC5
    CIT --> UC6
    CIT --> UC7
    CIT --> UC8
    OFF --> UC1
    OFF --> UC9
    OFF --> UC10
    ADM --> UC1
    ADM --> UC11
    ADM --> UC12
    SYS --> UC7

    UC5 -.include.-> UC8
    UC6 -.include.-> UC5
    UC3 -.include.-> UC2
    UC2 -.include.-> UC1
    UC4 -.extend.-> UC8
```

---

## 2. Activity Diagrams

### 2.1 Eligibility Check

```mermaid
flowchart TD
    S([Citizen requests eligibility check]) --> A{Profile<br/>complete?}
    A -- "No" --> B[Ask clarifying questions<br/>via chat or document upload]
    B --> C[Update citizen profile]
    C --> A
    A -- "Yes" --> D[Load active schemes<br/>+ eligibility rule trees]
    D --> E[Evaluate each scheme's rules<br/>against profile<br/>deterministic engine]
    E --> F{Any data missing<br/>for a scheme?}
    F -- "Yes" --> G[Mark scheme "needs more info"]
    F -- "No" --> H[Classify eligible /<br/>not eligible with failed rules]
    G --> I[Eligibility Agent explains<br/>results in user's language]
    H --> I
    I --> J[Persist eligibility result]
    J --> K[Display ranked schemes<br/>+ reasons + apply buttons]
    K --> L{User applies?}
    L -- "Yes" --> M([Launch Smart Form Filling])
    L -- "No" --> N([End])
    M --> N
```

### 2.2 Chat Interaction (RAG)

```mermaid
flowchart TD
    S([Citizen sends message]) --> L{Input mode}
    L -- "Voice" --> V[Whisper STT → transcript]
    L -- "Text" --> T[Message text]
    V --> N[Detect / apply language]
    T --> N
    N --> O[Supervisor agent<br/>routes intent]
    O --> P{Intent type}
    P -- "Scheme info" --> Q[Knowledge Agent:<br/>rewrite query]
    P -- "Eligibility" --> Q2[Eligibility Agent flow<br/>see 2.1]
    P -- "Small talk / help" --> Q3[Citizen Agent:<br/>guided reply]
    Q --> R[Hybrid retrieval<br/>vector ANN + BM25]
    R --> RR[Rerank to top-5 chunks]
    RR --> G[LLM generation<br/>with citations]
    Q3 --> G2[LLM generation]
    G --> CK{Citation &<br/>safety check pass?}
    CK -- "No" --> RG[Regenerate /<br/>fallback template] --> G
    CK -- "Yes" --> TR[Translate to<br/>user language<br/>if needed]
    G2 --> TR
    Q2 --> TR
    TR --> ST[Stream answer to UI]
    ST --> SAVE[Persist chat message<br/>+ citations]
    SAVE --> E([End])
```

---

## 3. Sequence Diagrams

### 3.1 Authentication (JWT access + refresh)

```mermaid
sequenceDiagram
    actor U as User
    participant FE as Frontend (Next.js)
    participant API as FastAPI Auth Router
    participant AUTH as Auth Service
    participant DB as PostgreSQL
    participant R as Redis

    U->>FE: Register/Login (phone OTP / password)
    FE->>API: POST /api/v1/auth/login
    API->>AUTH: authenticate()
    AUTH->>DB: verify user (bcrypt)
    AUTH-->>API: access_token(15m) + refresh_token(7d)
    API->>R: store refresh jti
    API-->>FE: 200 tokens (refresh in httpOnly cookie)
    Note over FE: Access token in memory only
    U->>FE: Uses app
    FE->>API: Bearer access_token on each call
    API->>API: verify signature, expiry, blacklist
    alt token expired
        API-->>FE: 401 token_expired
        FE->>API: POST /auth/refresh
        API->>AUTH: rotate jti
        AUTH->>R: validate & rotate
        AUTH-->>API: new token pair
        API-->>FE: 200 new tokens
    end
    U->>FE: Logout
    FE->>API: POST /auth/logout
    API->>R: blacklist access jti, delete refresh
    API-->>FE: 204
```

### 3.2 Chat with RAG

```mermaid
sequenceDiagram
    actor C as Citizen
    participant FE as Frontend
    participant API as Chat Router
    participant SVC as ChatService
    participant ORC as Agent Orchestrator
    participant RET as Hybrid Retriever
    participant RR as Reranker
    participant LLM as Gemini 2.5
    participant TR as Translation Agent
    participant DB as PostgreSQL
    participant R as Redis

    C->>FE: "What documents do I need for PM Awas Yojana?"
    FE->>API: POST /api/v1/chat (JWT, session, lang)
    API->>SVC: handle_chat()
    SVC->>R: get conversation history
    SVC->>ORC: dispatch intent
    ORC->>ORC: rewrite query (history-aware)
    ORC->>RET: retrieve(query, k=20)
    RET->>DB: pgvector ANN + BM25
    RET-->>ORC: fused candidates (top-40)
    ORC->>RR: rerank
    RR-->>ORC: top-5 chunks
    ORC->>LLM: generate(context + prompt)
    LLM-->>ORC: streamed answer + citations
    ORC->>TR: translate(answer, lang)
    TR-->>ORC: localized answer
    ORC-->>SVC: final stream
    SVC->>DB: persist messages
    SVC-->>API: SSE stream
    API-->>FE: tokens
    FE-->>C: Answer with source links
```

### 3.3 Document Upload / OCR

```mermaid
sequenceDiagram
    actor C as Citizen
    participant FE as Frontend
    participant API as Document Router
    participant SVC as DocumentService
    participant S3 as Object Store
    participant Q as Redis Queue
    participant W as OCR Worker
    participant GV as Google Vision
    participant TC as Tesseract
    participant LLM as LLM Extractor
    participant DB as PostgreSQL

    C->>FE: uploads income certificate scan
    FE->>API: POST /api/v1/documents (multipart)
    API->>SVC: create()
    SVC->>SVC: validate MIME/size
    SVC->>S3: store encrypted
    SVC->>DB: Document(status=QUEUED)
    SVC->>Q: enqueue OCR job
    SVC-->>FE: 202 document_id
    Q->>W: dequeue
    W->>GV: detect_text()
    alt Vision OK
        GV-->>W: text + confidence
    else Vision fails
        W->>TC: OCR (Indic packs)
        TC-->>W: text
    end
    W->>LLM: extract fields per schema
    LLM-->>W: {income, name, issuer...} + confidence
    W->>DB: Document(status=PROCESSED)
    FE->>API: GET /documents/{id}
    API-->>FE: extracted fields
    FE-->>C: confirm/edit fields
    C->>FE: confirms
    FE->>API: PATCH /documents/{id}/confirm
    API->>DB: merge into profile
```

### 3.4 Voice Query

```mermaid
sequenceDiagram
    actor C as Citizen
    participant FE as Frontend (Mic)
    participant API as Voice Router
    participant SVC as VoiceService
    participant WH as Whisper STT
    participant CHAT as ChatService (RAG)
    participant TR as Translation Agent
    participant TTS as TTS

    C->>FE: taps mic, speaks (Tamil)
    FE->>API: POST /api/v1/voice/transcribe (audio)
    API->>SVC: handle()
    SVC->>WH: transcribe(lang_hint=ta)
    WH-->>SVC: Tamil transcript
    SVC->>TR: normalize/translate
    TR-->>SVC: query
    SVC->>CHAT: full RAG pipeline
    CHAT-->>SVC: answer + citations
    SVC->>TR: translate → Tamil
    TR-->>SVC: Tamil answer
    SVC->>TTS: synthesize(Tamil)
    TTS-->>SVC: audio
    SVC-->>API: transcript + text + audio
    API-->>FE: payload
    FE-->>C: plays audio, shows transcript & answer
```

---

## 4. Class Diagram

```mermaid
classDiagram
    class User {
        +UUID id
        +string phone
        +string email
        +string password_hash
        +UserRole role
        +string preferred_language
        +login() TokenPair
        +logout()
    }
    class CitizenProfile {
        +UUID user_id
        +int age
        +string gender
        +string state
        +decimal annual_income
        +string social_category
        +string occupation
        +bool disability
        +bool rural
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
        +bool active
    }
    class EligibilityResult {
        +UUID id
        +UUID user_id
        +json eligible
        +json failed_reasons
        +float confidence
        +datetime checked_at
    }
    class Document {
        +UUID id
        +UUID user_id
        +DocumentType doc_type
        +DocStatus status
        +json extracted_fields
        +float ocr_confidence
        +string ocr_engine
        +confirm()
    }
    class ChatSession {
        +UUID id
        +UUID user_id
        +string language
    }
    class ChatMessage {
        +UUID id
        +UUID session_id
        +string role
        +string content
        +json citations
    }
    class Application {
        +UUID id
        +UUID user_id
        +UUID scheme_id
        +AppStatus status
        +json form_data
        +submit()
    }
    class Notification {
        +UUID id
        +UUID user_id
        +string title
        +string body
        +string language
        +bool read
        +markRead()
    }
    class KnowledgeChunk {
        +UUID id
        +string content
        +vector embedding
        +json metadata
    }
    class AgentBase {
        <<abstract>>
        +run(task) AgentResult
    }
    class Orchestrator {
        +route(intent) Agent
        +execute(ctx) Response
    }

    User "1" --> "0..1" CitizenProfile
    User "1" --> "*" ChatSession
    User "1" --> "*" Document
    User "1" --> "*" Application
    User "1" --> "*" Notification
    User "1" --> "*" EligibilityResult
    ChatSession "1" --> "*" ChatMessage
    Application "*" --> "1" Scheme
    KnowledgeChunk }o--|| Scheme : tagged
    Orchestrator o-- AgentBase : routes
    AgentBase <|-- KnowledgeAgent
    AgentBase <|-- EligibilityAgent
    AgentBase <|-- DocumentAgent
    AgentBase <|-- TranslationAgent
    AgentBase <|-- NotificationAgent
    AgentBase <|-- CitizenAgent
```

---

## 5. Component Diagram

```mermaid
flowchart TB
    subgraph FE["Frontend (Vercel)"]
        PWA[Next.js 15 PWA<br/>chat · voice · docs · forms · dashboard]
    end
    subgraph BE["Backend (Render/AWS)"]
        AUTHC[Auth Component]
        CHATC[Chat Component]
        ELIGC[Eligibility Component]
        DOCC[Document Component]
        VOICEC[Voice Component]
        FORMC[Form Filling Component]
        NOTIFC[Notification Component]
        OFFC[Officer Analytics Component]
    end
    subgraph AI["AI Layer"]
        ORCH[Agent Orchestrator]
        RAGC[RAG Pipeline]
        OCRC[OCR Engine<br/>Vision + Tesseract]
        SPEECH[Whisper + TTS]
        EMB[Embeddings]
    end
    subgraph DATA["Data"]
        PG[(PostgreSQL + pgvector)]
        RD[(Redis)]
        OBJ[(Object Store)]
    end
    subgraph EXT["External"]
        GEM[Gemini 2.5 / OpenAI]
        GV[Google Vision]
        MAIL[Email/SMS]
    end

    PWA --> AUTHC
    PWA --> CHATC
    PWA --> ELIGC
    PWA --> DOCC
    PWA --> VOICEC
    PWA --> FORMC
    PWA --> NOTIFC
    PWA --> OFFC
    CHATC --> ORCH
    ELIGC --> ORCH
    DOCC --> OCRC
    VOICEC --> SPEECH
    ORCH --> RAGC
    RAGC --> EMB
    RAGC --> PG
    ORCH --> GEM
    OCRC --> GV
    NOTIFC --> MAIL
    AUTHC --> PG
    CHATC --> RD
    DOCC --> OBJ
```

---

## 6. Deployment Diagram

```mermaid
flowchart TB
    subgraph Dev["Developer Machine"]
        LAP[ Laptop<br/>Docker Compose:<br/>Next dev · FastAPI · PG · Redis · Tesseract ]
    end
    subgraph CI["GitHub Actions"]
        GHA[build · test · deploy]
    end
    subgraph Vercel["Vercel Cloud"]
        CDN[Edge CDN]
        NEXT[Next.js Production Build]
        PREV[PR Preview Deployments]
    end
    subgraph RenderAWS["Render / AWS"]
        LB[Load Balancer + TLS]
        F1[FastAPI Instance 1]
        F2[FastAPI Instance 2]
        OCRW[OCR / Notification /<br/>KB Workers]
        PGD[(Managed PostgreSQL<br/>+ pgvector)]
        RDD[(Managed Redis)]
        S3D[(S3 Object Store)]
    end
    subgraph Third["Third-Party AI"]
        GE[Gemini 2.5]
        GV2[Google Vision]
        OA[OpenAI]
    end
    subgraph Obs["Observability"]
        PRM[Prometheus]
        GRF[Grafana]
        SEN[Sentry]
    end

    Dev --> GHA
    GHA --> Vercel
    GHA --> RenderAWS
    CDN --> NEXT
    CDN --> PREV
    LB --> F1
    LB --> F2
    F1 --> PGD
    F1 --> RDD
    F2 --> PGD
    OCRW --> PGD
    OCRW --> S3D
    F1 --> GE
    F1 --> OA
    OCRW --> GV2
    F1 -.metrics.-> PRM
    GRF --> PRM
    SEN -.errors.-> F1
```

---

## 7. State Diagrams

### 7.1 User Account States

```mermaid
stateDiagram-v2
    [*] --> Guest: visits app
    Guest --> RegistrationPending: submits phone/OTP
    RegistrationPending --> Active: OTP verified / credentials set
    RegistrationPending --> Guest: abandons signup
    Active --> Active: normal usage
    Active --> ProfileIncomplete: profile completeness < threshold
    ProfileIncomplete --> Active: profile/document confirmed
    Active --> TokenExpired: access token expires (15m)
    TokenExpired --> Active: refresh token rotated
    TokenExpired --> Locked: repeated refresh failures
    Active --> Suspended: policy violation / admin action
    Locked --> Active: re-auth succeeds
    Suspended --> Active: admin reinstates
    Active --> Deactivated: user requests deletion
    Suspended --> Deleted: retention window elapsed
    Deactivated --> Deleted: retention window elapsed
    Deleted --> [*]
```

### 7.2 Application States

```mermaid
stateDiagram-v2
    [*] --> Draft: citizen starts form
    Draft --> AutoFilled: Smart Form Filling populates fields
    AutoFilled --> Draft: citizen edits
    AutoFilled --> PendingDocuments: checklist incomplete
    PendingDocuments --> ReadyToSubmit: all documents confirmed
    Draft --> ReadyToSubmit: checklist complete
    ReadyToSubmit --> Submitted: citizen submits
    Submitted --> UnderReview: officer picks up
    UnderReview --> InfoRequested: officer asks clarification
    InfoRequested --> UnderReview: citizen responds
    UnderReview --> Approved
    UnderReview --> Rejected
    Approved --> BeneficiaryDisbursed
    Submitted --> Withdrawn: citizen withdraws
    Rejected --> [*]
    BeneficiaryDisbursed --> [*]
    Withdrawn --> [*]
```

### 7.3 Document States

```mermaid
stateDiagram-v2
    [*] --> Uploaded: file received
    Uploaded --> ValidationFailed: bad MIME/size/malware
    Uploaded --> Queued: checks passed
    Queued --> Processing: worker dequeues
    Processing --> OcrFallback: Vision failed → Tesseract
    OcrFallback --> Processed
    Processing --> NeedsReview: low confidence
    NeedsReview --> Processed: user corrects fields
    Processed --> Confirmed: user confirms
    Confirmed --> Expired: document validity lapses
    Confirmed --> [*]: merged into profile
    NeedsReview --> Rejected: user discards
    ValidationFailed --> [*]
    Rejected --> [*]
    Expired --> [*]
```

---

## 8. ER Diagram

```mermaid
erDiagram
    USERS ||--o| CITIZEN_PROFILES : has
    USERS ||--o{ CHAT_SESSIONS : owns
    CHAT_SESSIONS ||--o{ CHAT_MESSAGES : contains
    USERS ||--o{ DOCUMENTS : uploads
    USERS ||--o{ APPLICATIONS : submits
    USERS ||--o{ NOTIFICATIONS : receives
    USERS ||--o{ ELIGIBILITY_RESULTS : generates
    SCHEMES ||--o{ APPLICATIONS : "applied via"
    SCHEMES ||--o{ SCHEME_TRANSLATIONS : localized
    SCHEMES ||--o{ ELIGIBILITY_RULES : defines
    KNOWLEDGE_SOURCES ||--o{ KNOWLEDGE_CHUNKS : chunked
    SCHEMES ||--o{ KNOWLEDGE_CHUNKS : tags
    ELIGIBILITY_RESULTS }o--o{ SCHEMES : references

    USERS {
        uuid id PK
        string phone UK
        string email UK
        string password_hash
        enum role "citizen|officer|admin"
        string preferred_language
        timestamptz created_at
    }
    CITIZEN_PROFILES {
        uuid user_id FK,PK
        int age
        string gender
        string state
        string district
        decimal annual_income
        string social_category
        string occupation
        boolean disability
        boolean rural
        jsonb extra_attributes
    }
    CHAT_SESSIONS {
        uuid id PK
        uuid user_id FK
        string language
        timestamptz started_at
    }
    CHAT_MESSAGES {
        uuid id PK
        uuid session_id FK
        string role "user|assistant|system"
        text content
        jsonb citations
        timestamptz created_at
    }
    DOCUMENTS {
        uuid id PK
        uuid user_id FK
        string doc_type
        string storage_key
        string status "queued|processing|processed|confirmed|rejected|expired"
        jsonb extracted_fields
        float ocr_confidence
        string ocr_engine "vision|tesseract"
        timestamptz created_at
    }
    SCHEMES {
        uuid id PK
        string name
        string department
        string state
        jsonb eligibility_rules
        jsonb benefits
        jsonb documents_required
        boolean active
    }
    SCHEME_TRANSLATIONS {
        uuid id PK
        uuid scheme_id FK
        string language
        text name
        text description
    }
    ELIGIBILITY_RULES {
        uuid id PK
        uuid scheme_id FK
        jsonb rule_tree
    }
    APPLICATIONS {
        uuid id PK
        uuid user_id FK
        uuid scheme_id FK
        string status "draft|submitted|under_review|approved|rejected|withdrawn"
        jsonb form_data
        timestamptz submitted_at
    }
    NOTIFICATIONS {
        uuid id PK
        uuid user_id FK
        string type
        string title
        text body
        string language
        boolean read
        timestamptz created_at
    }
    ELIGIBILITY_RESULTS {
        uuid id PK
        uuid user_id FK
        jsonb eligible
        jsonb failed_reasons
        float confidence
        timestamptz checked_at
    }
    KNOWLEDGE_SOURCES {
        uuid id PK
        string title
        string source_url
        string content_hash
        timestamptz ingested_at
    }
    KNOWLEDGE_CHUNKS {
        uuid id PK
        uuid source_id FK
        uuid scheme_id FK "nullable"
        text content
        vector embedding "pgvector"
        jsonb metadata
    }
```

---

## 9. Data Flow Diagrams

### 9.1 DFD Level 0 (Context Diagram)

```mermaid
flowchart LR
    CIT["Citizen<br/>(external entity)"]
    OFF["Government Officer<br/>(external entity)"]
    ADM["Administrator<br/>(external entity)"]
    GOV["Gov Departments / PDFs<br/>(external data source)"]
    AIP["AI Providers<br/>Gemini / Vision / Whisper<br/>(external entity)"]

    P(("0<br/>JanMitra AI<br/>System"))

    CIT -- "queries, voice, documents,<br/>profile data" --> P
    P -- "answers, eligibility results,<br/>filled forms, notifications" --> CIT
    OFF -- "analytics requests" --> P
    P -- "dashboards, application queue" --> OFF
    ADM -- "scheme & rule management,<br/>PDF uploads" --> P
    P -- "confirmation, reports" --> ADM
    GOV -- "scheme PDFs / pages" --> P
    P -- "prompts / audio / images" --> AIP
    AIP -- "answers, embeddings,<br/>OCR text, transcripts" --> P
```

### 9.2 DFD Level 1

```mermaid
flowchart TB
    CIT["Citizen"]
    OFF["Officer"]
    ADM["Admin"]
    GOV["Gov PDFs"]
    AIP["AI Providers"]

    P1(("1.0<br/>Authentication &<br/>Profile Management"))
    P2(("2.0<br/>AI Chat &<br/>Voice Assistant"))
    P3(("3.0<br/>Document<br/>Analysis (OCR)"))
    P4(("4.0<br/>Eligibility<br/>Engine"))
    P5(("5.0<br/>Form Filling &<br/>Applications"))
    P6(("6.0<br/>Knowledge Base<br/>Ingestion"))
    P7(("7.0<br/>Notification<br/>Center"))
    P8(("8.0<br/>Officer<br/>Analytics"))

    D1[("D1: Users &<br/>Profiles")]
    D2[("D2: Chat<br/>Sessions")]
    D3[("D3: Documents<br/>& Fields")]
    D4[("D4: Schemes &<br/>Rules")]
    D5[("D5: Knowledge<br/>Chunks + Vectors")]
    D6[("D6: Applications")]
    D7[("D7: Notifications")]
    D8[("D8: Eligibility<br/>Results")]

    CIT -- "credentials" --> P1
    P1 <--> D1
    P1 -- "tokens" --> CIT

    CIT -- "text/voice query" --> P2
    P2 -- "prompts" --> AIP
    AIP -- "answers / transcripts" --> P2
    P2 <--> D2
    P2 -- "retrieval" --> D5
    P2 -- "answer stream" --> CIT

    CIT -- "document upload" --> P3
    P3 -- "images" --> AIP
    AIP -- "OCR text" --> P3
    P3 <--> D3
    P3 -- "extracted fields" --> CIT
    P3 -- "confirmed fields" --> D1

    CIT -- "eligibility request" --> P4
    P4 <-- "profile" --> D1
    P4 <-- "schemes/rules" --> D4
    P4 --> D8
    P4 -- "results + reasons" --> CIT

    CIT -- "apply request" --> P5
    P5 <-- "profile + doc fields" --> D3
    P5 <-- "scheme form schema" --> D4
    P5 --> D6
    P5 -- "filled form + checklist" --> CIT

    ADM -- "PDF upload" --> P6
    GOV -- "crawled PDFs" --> P6
    P6 -- "chunks + embeddings" --> D5

    P7 <-- "deadlines/status" --> D6
    P7 <-- "eligibility" --> D8
    P7 --> D7
    P7 -- "in-app/email/SMS" --> CIT

    OFF -- "analytics query" --> P8
    P8 <-- "anonymized data" --> D2
    P8 <-- "applications" --> D6
    P8 -- "dashboards" --> OFF
```

### 9.3 DFD Level 2 — Process 2.0 (AI Chat & Voice Assistant)

```mermaid
flowchart TB
    CIT["Citizen"]
    AIP["AI Providers"]

    P21(("2.1<br/>Speech<br/>Transcription"))
    P22(("2.2<br/>Language Detection<br/>& Translation"))
    P23(("2.3<br/>Intent Routing<br/>(Supervisor)"))
    P24(("2.4<br/>Query Rewrite<br/>& Retrieval"))
    P25(("2.5<br/>Reranking &<br/>Context Assembly"))
    P26(("2.6<br/>Answer<br/>Generation"))
    P27(("2.7<br/>Output Translation<br/>& TTS"))

    D2[("D2: Chat Sessions")]
    D5[("D5: Knowledge<br/>Chunk Vectors")]
    D8[("D8: Eligibility<br/>Results")]
    DTEMP[("D9: Retrieval<br/>Cache (Redis)")]

    CIT -- "audio" --> P21
    P21 -- "audio" --> AIP
    AIP -- "transcript" --> P21
    CIT -- "text query" --> P22
    P21 -- "transcript" --> P22
    P22 -- "normalized query (EN intent)" --> P23
    P22 <--> D2
    P23 -- "knowledge intent" --> P24
    P23 -- "eligibility intent" --> P4x(("4.0 Eligibility Engine"))
    P4x --> D8
    P24 <--> DTEMP
    P24 -- "vector + keyword query" --> D5
    D5 -- "top-40 candidates" --> P25
    P25 -- "top-5 context" --> P26
    P26 -- "prompt" --> AIP
    AIP -- "answer + citations (stream)" --> P26
    P26 --> D2
    P26 -- "answer" --> P27
    P27 -- "translate/synthesize" --> AIP
    AIP -- "localized text / audio" --> P27
    P27 -- "final answer + audio" --> CIT
```

### 9.4 DFD Level 2 — Process 3.0 (Document Analysis / OCR)

```mermaid
flowchart TB
    CIT["Citizen"]
    AIP["AI Providers"]

    P31(("3.1<br/>Upload<br/>Validation"))
    P32(("3.2<br/>Encrypted<br/>Storage"))
    P33(("3.3<br/>OCR Engine<br/>Vision → Tesseract"))
    P34(("3.4<br/>Field Extraction<br/>(LLM schema)"))
    P35(("3.5<br/>Field Validation<br/>& Masking"))
    P36(("3.6<br/>User Confirmation<br/>& Profile Merge"))

    D3[("D3: Documents<br/>& Fields")]
    DOBJ[("D10: Object<br/>Store")]
    D1[("D1: Users &<br/>Profiles")]
    DQ[("D11: OCR Job<br/>Queue (Redis)")]

    CIT -- "file upload" --> P31
    P31 -- "invalid" --> CIT
    P31 -- "valid file" --> P32
    P32 --> DOBJ
    P32 -- "Document(QUEUED)" --> D3
    P32 -- "job" --> DQ
    DQ -- "job" --> P33
    P33 -- "image" --> AIP
    AIP -- "OCR text" --> P33
    P33 -- "fallback text (Tesseract)" --> P33
    P33 -- "raw text" --> P34
    P34 -- "text + schema" --> AIP
    AIP -- "typed fields + confidence" --> P35
    P35 -- "validated fields" --> D3
    P35 -- "low confidence" --> P36
    D3 -- "fields" --> P36
    P36 -- "fields for review" --> CIT
    CIT -- "confirm/edit" --> P36
    P36 --> D1
    P36 -- "trigger re-check" --> D8[("D8: Eligibility<br/>Results")]
```

---

*End of UML Documentation — JanMitra AI.*
