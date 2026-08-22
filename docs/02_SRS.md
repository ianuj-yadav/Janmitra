# JanMitra AI — Software Requirements Specification (SRS)

| Field | Value |
|---|---|
| Document ID | JM-SRS-001 |
| Version | 1.0 |
| Date | 2026-08-21 |
| Status | Approved (Baseline) |
| Prepared By | JanMitra AI Team |
| Approved By | Project Lead |

## Revision History

| Version | Date | Author | Description |
|---|---|---|---|
| 0.1 | 2026-08-10 | Team | Initial draft outline |
| 0.5 | 2026-08-15 | Team | Functional requirements added |
| 1.0 | 2026-08-21 | Team | Complete IEEE-format SRS, use cases, NFRs |

---

## Table of Contents

1. Introduction
2. Overall Description
3. Specific / Functional Requirements
4. External Interface Requirements
5. Non-Functional Requirements (Performance, Security, Reliability, Availability, Scalability)
6. Use Case Specifications
7. Data Requirements
8. Acceptance Criteria
9. Appendices

---

# 1. Introduction

## 1.1 Purpose

This Software Requirements Specification (SRS) describes the functional and non-functional requirements for **JanMitra AI**, an AI-powered Digital Public Infrastructure (DPI) assistant that helps Indian citizens discover, understand, and apply for government schemes and services. The document is intended for:

- Developers and engineers implementing the system
- QA engineers designing test plans (see companion document `10_Testing.md`)
- Project mentors, hackathon judges, and evaluators
- Future maintainers and contributors

It follows IEEE Std 830-1998 recommended practice for SRS documents.

## 1.2 Scope

JanMitra AI provides a unified, multilingual, AI-driven interface to **1,500+ Indian government schemes** (central and state) via web (and mobile-responsive PWA). The system is NOT an official government portal and does not submit applications directly to government departments; it guides citizens, verifies readiness (documents and eligibility), and links to official application channels.

**In scope:**

1. **AI Government Chat Assistant** — RAG-powered chat for scheme discovery, FAQs, policy explanation, step-by-step guidance, and form assistance.
2. **Smart Eligibility Engine** — matches citizen profiles (age, gender, income, occupation, state, social category, education, disability, farmer/student status) to eligible schemes (e.g., PM-Kisan, PMAY, Ayushman Bharat, Mudra Loan) with reasons, required documents, links, and deadlines.
3. **AI Document Analyzer** — OCR extraction and validation of Aadhaar, PAN, income, caste, and land record documents; completeness verification and missing-document detection.
4. **Voice Assistant** — speech-to-text (Whisper) to AI to speech pipeline in 10 languages: Hindi, English, Tamil, Punjabi, Marathi, Gujarati, Bengali, Kannada, Telugu, Malayalam.
5. **Multilingual Translation** — translation of UI content and AI responses across supported languages.
6. **Smart Form Filling Assistant** — AI-assisted population of scheme application forms from extracted document data.
7. **Government Officer Dashboard** — analytics: most-searched schemes, citizen issues by district, response times, pending applications, AI confidence scores.
8. **Notification Center** — deadline reminders, scheme updates, application status alerts (in-app; email optional).
9. **AI Knowledge Base** — ingestion pipeline: government PDFs → OCR → chunking → embeddings → vector DB (FAISS dev / pgvector prod) → AI search.
10. **Multi-agent AI orchestration** — Citizen, Eligibility, Document, Translation, Knowledge, and Notification agents.
11. **Authentication and user management** — JWT with refresh tokens, role-based access (citizen, officer, admin).

**Out of scope (v1):**

- Direct integration with official government APIs (e.g., UIDAI, PM-Kisan DB) for data verification
- Payment processing
- Native mobile apps (responsive web/PWA only)
- Offline mode
- Legal or binding advice; final eligibility is always determined by the government authority

## 1.3 Definitions, Acronyms, and Abbreviations

| Term | Definition |
|---|---|
| Aadhaar | 12-digit unique identity number issued by UIDAI, India |
| DPI | Digital Public Infrastructure |
| DPDP Act | Digital Personal Data Protection Act, 2023 (India) |
| RAG | Retrieval-Augmented Generation |
| LLM | Large Language Model (Gemini 2.5 / OpenAI) |
| OCR | Optical Character Recognition |
| Embedding | Dense vector representation of text for semantic search |
| Vector DB | Database storing embeddings (FAISS in dev, pgvector in prod) |
| Whisper | OpenAI speech-to-text model |
| JWT | JSON Web Token |
| RBAC | Role-Based Access Control |
| STT / TTS | Speech-to-Text / Text-to-Speech |
| PM-Kisan | PM Kisan Samman Nidhi scheme |
| PMAY | Pradhan Mantri Awas Yojana |
| Agent | Autonomous AI component handling a domain task (Citizen, Eligibility, Document, Translation, Knowledge, Notification) |
| NFR | Non-Functional Requirement |
| FR | Functional Requirement |
| PWA | Progressive Web App |

## 1.4 References

1. IEEE Std 830-1998 — Recommended Practice for Software Requirements Specifications
2. Digital Personal Data Protection Act, 2023 (India)
3. Aadhaar Act, 2016 and UIDAI sharing/handling guidelines
4. Project Brief: JanMitra AI (hackathon brief, 10–14 day delivery)
5. Companion documents: `01_Project_Overview.md`, `03_Architecture.md`, `10_Testing.md`
6. FastAPI, Next.js 15, LangChain, pgvector official documentation

## 1.5 Overview

Section 2 gives an overall description of the product, users, environment, assumptions, and dependencies. Section 3 details functional requirements per module with unique identifiers. Sections 4–5 cover interface and non-functional requirements. Section 6 contains detailed use cases. Sections 7–9 cover data, acceptance criteria, and appendices.

---

# 2. Overall Description

## 2.1 Product Perspective

JanMitra AI is a new, self-contained web product built as a hackathon project (10–14 days, team of 2–5). It wraps government scheme information (sourced from public PDFs and portals) in an AI-first conversational experience. It complements — not replaces — portals like indiangovernment scheme portals, CSCs (Common Service Centres), and Umang.

**System context:**

```
Citizen (browser/mobile) ──┐
Officer (browser) ─────────┤
                           ▼
              Next.js 15 Frontend (Vercel)
                           │  HTTPS / REST + WebSocket
                           ▼
                    FastAPI Backend
        ┌──────────────┬────┴─────┬───────────────┐
        ▼              ▼          ▼               ▼
  AI Services      PostgreSQL   Redis        External APIs
  (LangChain,      + pgvector  (cache/queues) (Gemini/OpenAI,
  agents, Whisper,                             Whisper, Vision)
  Tesseract OCR)
```

**Multi-agent architecture:** an orchestrator routes user intents to specialized agents — Citizen (conversation), Eligibility (rules engine), Document (OCR/verification), Translation (multilingual), Knowledge (RAG retrieval), Notification (alerts).

## 2.2 Product Features (Summary)

| # | Feature | Summary |
|---|---|---|
| F1 | AI Government Chat Assistant | Natural-language scheme Q&A with RAG citations |
| F2 | Smart Eligibility Engine | Profile → matching schemes with reasons, docs, deadlines |
| F3 | AI Document Analyzer | OCR, field extraction, completeness/missing-doc checks |
| F4 | Voice Assistant | 10-language voice query → AI answer → voice reply |
| F5 | Multilingual Translation | UI + AI response translation |
| F6 | Smart Form Filling | Auto-populate forms from extracted data |
| F7 | Officer Dashboard | Analytics and monitoring widgets |
| F8 | Notification Center | Reminders, updates, alerts |
| F9 | AI Knowledge Base | PDF ingestion → embeddings → semantic search |
| F10 | Auth & User Management | Register, login, JWT + refresh, RBAC, profile |

## 2.3 User Classes and Characteristics

| User Class | Description | Technical Skill | Frequency |
|---|---|---|---|
| Citizen (primary) | Any resident of India seeking scheme info; rural/urban, low digital literacy, multilingual | Low | Daily |
| Government Officer | Dept. officer monitoring citizen issues, districts, pending items | Medium | Weekly |
| Admin (system) | Manages users, knowledge base ingestion, scheme data | High | Occasional |
| Guest / Anonymous visitor | Can browse and chat with limits (rate-limited, no saved history) | Low | One-off |

## 2.4 Operating Environment

- **Client:** Modern browsers (Chrome 110+, Firefox 110+, Edge, Safari 16+), Android/iOS mobile browsers; 3G/4G/wifi networks assumed, with graceful degradation.
- **Server:** Dockerized FastAPI (Python 3.12) on Render/AWS; Next.js 15 frontend on Vercel.
- **Data stores:** PostgreSQL 16 + pgvector; Redis 7.
- **External services:** Google Gemini 2.5 / OpenAI APIs, Whisper STT, optional Google Vision OCR, SMTP/email provider.
- **Dev tooling:** GitHub Actions CI, Prometheus/Grafana monitoring, Sentry error tracking.

## 2.5 Design and Implementation Constraints

- Hackathon timeline: 10–14 days; prioritize MVP modules (Chat, Eligibility, OCR, Voice).
- AI costs and rate limits of external LLM APIs; must cache aggressively (Redis).
- Free-tier constraints on Vercel/Render (cold starts, connection limits).
- Aadhaar data handling constraints per UIDAI/DPDP (see 5.2).
- Language support limited to the 10 listed Indic languages in v1.

## 2.6 Assumptions

1. Scheme data can be legally collected from public government PDFs/portals.
2. Users have internet access; no offline support required.
3. External AI APIs (Gemini/OpenAI/Whisper) have acceptable uptime (>99%).
4. Citizens provide truthful profile inputs; JanMitra's eligibility results are advisory only.
5. The 1,500+ scheme catalog is seeded from curated public datasets and expanded by admin ingestion.
6. Officer accounts are provisioned by admins (no self-signup for officers).

## 2.7 Dependencies

- Availability and quotas of Gemini 2.5 / OpenAI APIs.
- Tesseract language packs (Hindi + English) / optional Google Vision credentials.
- Whisper model hosting (API or self-hosted).
- Vercel and Render/AWS free/paid tiers.
- PostgreSQL + pgvector extension availability.

---

# 3. Specific / Functional Requirements

Requirements are uniquely numbered `FR-XXX`. Priority: **M** (Must, MVP), **S** (Should), **C** (Could).

## 3.1 Authentication & User Management (AUTH)

- **FR-001 (M)** The system shall allow user registration with name, phone number (or email), password, preferred language, and state. Phone/email uniqueness shall be enforced.
- **FR-002 (M)** The system shall authenticate users with phone/email + password and issue a short-lived JWT access token (15 min) and a long-lived refresh token (7 days), stored securely (httpOnly cookie or secure storage).
- **FR-003 (M)** The system shall rotate refresh tokens on use and revoke them on logout ("refresh token rotation").
- **FR-004 (M)** The system shall reject expired or tampered access tokens with HTTP 401 and allow silent refresh.
- **FR-005 (M)** The system shall enforce RBAC with roles: `citizen`, `officer`, `admin`; protected endpoints shall return 403 for insufficient role.
- **FR-006 (S)** The system shall support password reset via OTP sent to registered phone/email.
- **FR-007 (M)** Guests shall be permitted limited chat (e.g., 10 queries/day) with rate limiting before requiring registration.
- **FR-008 (M)** Users shall be able to view and update their profile (name, state, language preference, demographic fields used by eligibility).
- **FR-009 (C)** Users shall be able to delete their account and all personal data (DPDP right to erasure).

## 3.2 Scheme Catalog & Search (SCM)

- **FR-101 (M)** The system shall maintain a catalog of government schemes with fields: id, name, name_localized, category, ministry/state, benefits, eligibility rules (structured), required documents list, application link, deadline (if any), and source URL.
- **FR-102 (M)** The system shall provide keyword search and category/state/income filters on the catalog.
- **FR-103 (S)** The system shall support scheme detail pages with all metadata and an "Ask AI about this scheme" action.
- **FR-104 (S)** Admins shall be able to add/edit/deprecate schemes and trigger knowledge base re-ingestion.

## 3.3 AI Government Chat Assistant (CHAT)

- **FR-201 (M)** The system shall accept free-text queries (text input) and respond conversationally, grounded in retrieved knowledge base context (RAG).
- **FR-202 (M)** Responses shall cite scheme names/sources where applicable.
- **FR-203 (M)** The system shall support multi-turn conversation with session context (last N turns or summarized memory).
- **FR-204 (M)** The system shall classify user intent (scheme search, FAQ, policy explanation, guidance, form help, eligibility check, other) and route to the appropriate agent.
- **FR-205 (M)** If the knowledge base lacks relevant context, the assistant shall say so explicitly and avoid fabricated scheme details (hallucination guard).
- **FR-206 (S)** The system shall stream responses token-by-token for perceived performance.
- **FR-207 (M)** Chat history shall be persisted per user and viewable/resumable.
- **FR-208 (S)** Each response shall carry a confidence score shown to users and logged for officer analytics.
- **FR-209 (M)** Profanity/off-topic inputs shall be handled politely with safe fallback responses (input guardrails).

## 3.4 Smart Eligibility Engine (ELIG)

- **FR-301 (M)** The system shall accept a citizen profile: age, gender, annual income, occupation, state, social category (SC/ST/OBC/General/EWS), education, disability status, farmer status, student status.
- **FR-302 (M)** The system shall evaluate the profile against structured scheme eligibility rules and return matched schemes (e.g., PM-Kisan for farmers, PMAY for low-income households, Ayushman Bharat by income/category, Mudra Loan for entrepreneurs).
- **FR-303 (M)** For each match, the system shall return: match status (eligible / potentially eligible / not eligible), human-readable reason(s), required documents, official application link, and deadline.
- **FR-304 (M)** For near-misses, the system shall state the specific unmet criterion (e.g., "income exceeds limit by ₹X").
- **FR-305 (M)** Validation: age 0–120, income ≥ 0, state must be from the Indian states/UT list; invalid inputs shall return field-level errors (HTTP 422).
- **FR-306 (S)** Results shall be saved to the user's profile and diffed on profile change, triggering notifications for newly eligible schemes.
- **FR-307 (C)** The engine shall support conversational eligibility: the chat agent shall be able to ask for missing profile fields one at a time.

## 3.5 AI Document Analyzer (DOC)

- **FR-401 (M)** The system shall accept document uploads (PNG, JPG, PDF; ≤ 10 MB) of types: Aadhaar, PAN card, income certificate, caste certificate, land records.
- **FR-402 (M)** The system shall detect document type automatically and extract key fields via OCR (Tesseract; Google Vision optional): e.g., Aadhaar number (masked), name, DOB, PAN number, income amount, caste/category, land plot details.
- **FR-403 (M)** The system shall validate format-level correctness (e.g., Aadhaar 12 digits with Verhoeff checksum, PAN pattern `AAAAA9999A`) and flag invalid values.
- **FR-404 (M)** The system shall verify completeness: mandatory fields present, image legible, not cropped, and shall report missing documents for a target scheme's checklist.
- **FR-405 (M)** The system shall store only masked/redacted extracts by default (full Aadhaar number never displayed or logged in plaintext).
- **FR-406 (S)** Extracted data shall be usable to auto-fill forms (see FR-501).
- **FR-407 (M)** Unsupported file types or oversized files shall be rejected with clear errors (HTTP 413/415).
- **FR-408 (M)** Users shall be able to view analysis results and delete uploaded documents.

## 3.6 Voice Assistant (VOICE)

- **FR-501 (M)** The system shall accept voice input (recorded audio, webm/wav/mp3) in 10 languages: Hindi, English, Tamil, Punjabi, Marathi, Gujarati, Bengali, Kannada, Telugu, Malayalam.
- **FR-502 (M)** The system shall transcribe speech via Whisper and detect/accept the selected language.
- **FR-503 (M)** The transcribed query shall flow through the same AI pipeline (intent → agent → response), and the answer shall be returned as both text and synthesized speech (TTS).
- **FR-504 (S)** Voice mode shall support push-to-talk; continuous listening is optional.
- **FR-505 (M)** Transcription failures or empty audio shall return a friendly error.
- **FR-506 (S)** Round-trip voice→answer→voice shall complete within 8 seconds for typical queries.

## 3.7 Multilingual Translation (I18N)

- **FR-601 (M)** The UI shall be localized in the 10 supported languages.
- **FR-602 (M)** The Translation agent shall translate AI responses into the user's preferred language, preserving scheme names and official terms.
- **FR-603 (S)** Users shall be able to change language at any time; the choice shall persist per profile.
- **FR-604 (S)** Knowledge base content shall be searchable across languages via multilingual embeddings or query translation to English before retrieval.

## 3.8 Smart Form Filling Assistant (FORM)

- **FR-701 (S)** Given a target scheme, the system shall render its application form and pre-fill fields from the user profile and extracted document data.
- **FR-702 (S)** The system shall guide the user through remaining unfilled fields with contextual AI help (field explanations in the user's language).
- **FR-703 (C)** The system shall generate a downloadable summary (PDF/text) that the citizen can use to apply on the official portal.
- **FR-704 (M)** The system shall NOT auto-submit anything to government portals.

## 3.9 Government Officer Dashboard (ADMIN)

- **FR-801 (M)** Officers shall view aggregate analytics: most-searched schemes, top citizen issues/queries by category, queries mapped to districts/states, average AI response time, pending items, and AI confidence distribution.
- **FR-802 (M)** All analytics shall be aggregated/anonymized; no personal citizen identifiers in dashboards.
- **FR-803 (S)** Officers shall filter analytics by date range, state, and district.
- **FR-804 (S)** Officers shall see a queue of low-confidence queries for review.
- **FR-805 (M)** Admins shall manage users (activate/deactivate, assign roles) and knowledge base ingestion jobs (upload PDF, view indexing status).
- **FR-806 (M)** Dashboard access requires the `officer` or `admin` role.

## 3.10 Notification Center (NOTIF)

- **FR-901 (M)** The system shall maintain an in-app notification center listing: scheme deadline reminders, newly eligible schemes, application checklist completions, and system announcements.
- **FR-902 (S)** Notifications shall be generated by the Notification agent on events (eligibility change, deadline within 7 days) and via scheduled jobs (Redis queue/cron).
- **FR-903 (S)** Users shall be able to mark notifications read and configure preferences (categories, language).
- **FR-904 (C)** Email delivery of critical deadline reminders.

## 3.11 AI Knowledge Base (KB)

- **FR-1001 (M)** Admins shall upload government PDFs/documents; the pipeline shall run OCR (for scanned PDFs) → clean → chunk (~500–1000 tokens with overlap) → embed (Sentence Transformers / LLM embeddings) → store in vector DB.
- **FR-1002 (M)** Ingestion status shall be visible (queued, processing, indexed, failed) with error messages.
- **FR-1003 (M)** Retrieval shall support top-k semantic search with similarity thresholds; retrieved chunks shall feed the RAG prompt.
- **FR-1004 (S)** The Knowledge agent shall support hybrid search (keyword + vector).
- **FR-1005 (M)** Obsolete documents shall be deletable with their embeddings.

## 3.12 Multi-Agent Orchestration (AGT)

- **FR-1101 (M)** An orchestrator shall route classified intents to agents: Citizen, Eligibility, Document, Translation, Knowledge, Notification.
- **FR-1102 (M)** Agent failures shall be isolated: a failing agent returns a graceful fallback, never a raw stack trace to users.
- **FR-1103 (S)** Agent invocations shall be logged with latency and token usage for monitoring.

---

# 4. External Interface Requirements

## 4.1 User Interfaces

- Responsive web UI (desktop + mobile), Next.js 15 App Router, Tailwind + shadcn/ui, Framer Motion transitions.
- Key screens: Landing, Login/Register, Chat (with voice toggle), Eligibility form & results, Document upload & analysis, Notifications, Profile, Officer Dashboard, Admin (schemes, KB ingestion, users).
- Language switcher visible on all screens; all user-facing text localized.
- Accessibility target: WCAG 2.1 AA basics (contrast, keyboard navigation, labels).

## 4.2 Hardware Interfaces

- Microphone and speaker/headphones for voice mode (browser MediaDevices API).
- Camera (optional) for document capture via file input (`capture` attribute).

## 4.3 Software Interfaces

| Interface | Protocol | Description |
|---|---|---|
| Gemini 2.5 / OpenAI | HTTPS REST | LLM generation, embeddings |
| Whisper (API/self-hosted) | HTTPS REST | Speech-to-text |
| TTS service | HTTPS REST | Text-to-speech for voice replies |
| Tesseract / Google Vision | Local lib / REST | OCR |
| PostgreSQL + pgvector | TCP (SQLAlchemy async) | Primary datastore + vectors (prod) |
| FAISS | Local library | Vector search in development |
| Redis | TCP | Cache, rate-limit counters, job queues |
| Email/OTP provider (optional) | HTTPS REST | Password reset, reminders |
| Frontend ↔ Backend | HTTPS REST (JSON) + streaming (SSE) | All app APIs under `/api/v1` |

## 4.4 Communications Interfaces

- All client-server communication over HTTPS/TLS 1.2+.
- Streaming chat via Server-Sent Events.
- CORS restricted to the deployed frontend origins.
- Websocket/SSE not used for voice; audio uploaded as files.

---

# 5. Non-Functional Requirements

## 5.1 Performance

| ID | Requirement |
|---|---|
| NFR-P1 | Chat first token ≤ 1.5 s; full response ≤ 3 s (p95) |
| NFR-P2 | OCR + extraction ≤ 10 s per document (p95) |
| NFR-P3 | Eligibility check ≤ 2 s (p95) |
| NFR-P4 | Voice round trip ≤ 8 s (p95) |
| NFR-P5 | Support 500 concurrent users with error rate < 1% |
| NFR-P6 | Static page load (LCP) ≤ 2.5 s on 4G |
| NFR-P7 | Redis caching for repeated scheme queries; cache hit serves ≤ 200 ms |

## 5.2 Security & Privacy

| ID | Requirement |
|---|---|
| NFR-S1 | JWT access (15 min) + rotating refresh (7 days); tokens signed (HS256/RS256), secrets in env vault |
| NFR-S2 | Passwords hashed with bcrypt/argon2; never stored or logged in plaintext |
| NFR-S3 | Rate limiting per IP/user (e.g., 60 req/min API, 20 LLM queries/min) via Redis |
| NFR-S4 | Input validation on all endpoints (Pydantic); output encoding to prevent XSS; parameterized queries (SQLAlchemy) to prevent SQLi |
| NFR-S5 | DPDP Act 2023 compliance: explicit consent for personal data processing, purpose limitation, right to access/correct/erase (FR-009), data minimization |
| NFR-S6 | Aadhaar handling: mask number (show last 4), store masked extract only, never log full Aadhaar, redact images retained no longer than needed; encryption at rest for document extracts |
| NFR-S7 | TLS everywhere; secure/httpOnly cookies; CSRF protection on cookie-based auth |
| NFR-S8 | RBAC enforced server-side on every protected route; object-level authorization (users access only their own data) |
| NFR-S9 | Secrets management via environment variables/secret manager; none in Git |
| NFR-S10 | Security scan (OWASP ZAP baseline) in CI with no high-severity open findings at release |
| NFR-S11 | Audit log for admin actions (user management, KB changes) |
| NFR-S12 | Uploaded files scanned for type/spoofed content; stored outside web root |

## 5.3 Reliability

- NFR-R1: Mean time between failures ≥ 2 weeks during evaluation window; graceful degradation if the LLM API is unavailable (cached answers + notice).
- NFR-R2: Agent/vector DB errors shall not crash the request; fallback response path required.
- NFR-R3: Automated nightly DB backups; restore tested at least once.

## 5.4 Availability

- NFR-A1: Target 99% uptime during the hackathon evaluation period.
- NFR-A2: Health check endpoints (`/health`, `/health/ready`) for monitoring and zero-downtime-ish redeploys.

## 5.5 Scalability

- NFR-SC1: Stateless API containers scalable horizontally behind load balancer.
- NFR-SC2: Vector search scales via pgvector indexes (HNSW/IVFFlat) in prod; FAISS capped to dev workloads.
- NFR-SC3: Long tasks (OCR, ingestion, TTS) executed via Redis-backed queues, not in request path.
- NFR-SC4: CDN/static caching for frontend assets.

## 5.6 Maintainability & Observability

- Modular monolith with clear module boundaries per feature; typed code (TypeScript, Python type hints).
- Prometheus metrics (request latency, agent latency, token usage, queue depth); Grafana dashboards; Sentry exception tracking.
- Alembic migrations for schema changes; CI runs lint + tests on every PR.

## 5.7 Usability

- Citizen core flows (ask a question, check eligibility) completable in ≤ 3 interactions.
- Simple language, icons, and voice mode for low-literacy users.
- Consistent UI components (shadcn/ui) across pages.

---

# 6. Use Case Specifications

## UC-01: Register New User

| Field | Description |
|---|---|
| ID / Name | UC-01 Register Account |
| Actor | Guest |
| Precondition | App reachable; guest not already logged in |
| Main Flow | 1. Guest clicks "Register". 2. System shows form (name, phone/email, password, state, preferred language). 3. Guest submits. 4. System validates (FR-001) uniqueness & strength. 5. System creates account, issues tokens, redirects to home. |
| Alternate Flows | A1: Duplicate phone/email → inline error "account exists, login instead". A2: Weak password → strength hint. A3: OTP verification (FR-006) if enabled. |
| Postcondition | User record exists; user authenticated; preferred language persisted |
| FRs | FR-001, FR-002 |

## UC-02: Login

| Field | Description |
|---|---|
| ID / Name | UC-02 Login |
| Actor | Registered user (citizen/officer/admin) |
| Precondition | Account exists |
| Main Flow | 1. User opens login. 2. Enters credentials. 3. System verifies (bcrypt). 4. System issues access + refresh tokens. 5. Redirects per role (citizen → home; officer → dashboard). |
| Alternate Flows | A1: Wrong credentials → generic error, attempt counter, lockout after 5 failures for 15 min. A2: Expired access token later → silent refresh; refresh invalid → redirect to login. |
| Postcondition | Session active |
| FRs | FR-002, FR-003, FR-004 |

## UC-03: Chat Query (Scheme Discovery)

| Field | Description |
|---|---|
| ID / Name | UC-03 Ask AI About Schemes |
| Actor | Citizen or Guest |
| Precondition | None (guest rate-limited per FR-007) |
| Main Flow | 1. User types "What schemes exist for widows in Maharashtra?" 2. System classifies intent (scheme search). 3. Knowledge agent retrieves top-k chunks. 4. Citizen agent generates grounded answer with citations. 5. Response streamed and saved to history; confidence logged. |
| Alternate Flows | A1: No relevant context → explicit "I don't have reliable info" fallback (FR-205). A2: Off-topic/unsafe → guardrail response (FR-209). A3: Guest exceeds limit → registration prompt. |
| Postcondition | Answer displayed; conversation persisted (if logged in); analytics event recorded |
| FRs | FR-201–FR-209, FR-1003 |

## UC-04: Check Eligibility

| Field | Description |
|---|---|
| ID / Name | UC-04 Smart Eligibility Check |
| Actor | Citizen |
| Precondition | User on Eligibility page |
| Main Flow | 1. User fills profile form (age, gender, income, occupation, state, category, education, disability, farmer/student). 2. System validates (FR-305). 3. Eligibility agent evaluates rules. 4. System displays matched schemes with status, reasons, documents, links, deadlines. 5. Results saved to profile; notification agent flags new matches (FR-902). |
| Alternate Flows | A1: Invalid input → field errors, no submission. A2: Zero matches → suggestions to broaden inputs + nearest schemes. |
| Postcondition | Eligibility snapshot stored; optional notifications queued |
| FRs | FR-301–FR-306 |

## UC-05: Upload & Analyze Document

| Field | Description |
|---|---|
| ID / Name | UC-05 Document Analysis |
| Actor | Citizen |
| Precondition | User authenticated; target scheme known (optional) |
| Main Flow | 1. User uploads Aadhaar/PAN/income/caste/land record image or PDF. 2. System validates type/size (FR-407). 3. OCR extracts fields (FR-402) and validates formats (FR-403). 4. System shows extracted (masked) fields, completeness verdict, and missing documents for the scheme checklist (FR-404). |
| Alternate Flows | A1: Illegible image → "retake with better lighting" guidance. A2: Invalid checksum → flagged invalid, not stored as verified. A3: Oversized → clear error. |
| Postcondition | Analysis result stored (masked); usable for form pre-fill |
| FRs | FR-401–FR-408 |

## UC-06: Voice Query

| Field | Description |
|---|---|
| ID / Name | UC-06 Voice Assistant Query |
| Actor | Citizen |
| Precondition | Microphone permission granted; language selected |
| Main Flow | 1. User taps mic and speaks (e.g., Hindi). 2. Audio sent to Whisper → transcript (FR-502). 3. Transcript routed through AI pipeline. 4. Answer translated to user language and spoken via TTS; text also shown (FR-503). |
| Alternate Flows | A1: Empty/untranscribable audio → friendly retry prompt (FR-505). A2: Mic denied → instructions to enable. |
| Postcondition | Query answered in user's language; latency ≤ 8 s target |
| FRs | FR-501–FR-506, FR-602 |

## UC-07: Officer Views Analytics

| Field | Description |
|---|---|
| ID / Name | UC-07 Officer Dashboard Analytics |
| Actor | Government Officer |
| Precondition | Authenticated with `officer` role |
| Main Flow | 1. Officer opens Dashboard. 2. System verifies role (FR-806). 3. System displays: top searched schemes, issues by category, district heatmap/list, avg response time, pending applications, AI confidence distribution (FR-801). 4. Officer filters by date/state/district (FR-803). 5. Officer reviews low-confidence queries (FR-804). |
| Alternate Flows | A1: Non-officer role → 403 page. A2: No data yet → empty-state guidance. |
| Postcondition | None (read-only) |
| FRs | FR-801–FR-806 |

## UC-08: Receive Deadline Notification

| Field | Description |
|---|---|
| ID / Name | UC-08 Notification Delivery |
| Actor | Citizen (Notification agent, scheduler) |
| Precondition | User has eligibility results or followed schemes |
| Main Flow | 1. Scheduled job scans deadlines. 2. Notification agent creates reminders for deadlines within 7 days (FR-902). 3. User sees unread badge, opens Notification Center, marks read. 4. If newly eligible schemes detected on profile change, notification created (FR-306). |
| Alternate Flows | A1: User disabled category in preferences → suppressed. A2: Email opt-in → email sent (FR-904). |
| Postcondition | Notification list updated; read state persisted |
| FRs | FR-901–FR-904 |

## UC-09: Admin Ingests Knowledge Base PDF

| Field | Description |
|---|---|
| ID / Name | UC-09 KB Ingestion |
| Actor | Admin |
| Precondition | `admin` role; source PDF available |
| Main Flow | 1. Admin uploads PDF in Admin → Knowledge Base. 2. Pipeline queues job: OCR → chunk → embed → index (FR-1001). 3. Admin watches status (FR-1002). 4. On success, new content searchable in chat. |
| Alternate Flows | A1: Corrupt/unreadable PDF → job marked failed with reason. A2: Duplicate upload → dedupe warning. |
| Postcondition | Vectors indexed; content retrievable |
| FRs | FR-1001–FR-1005, FR-805 |

## UC-10: Smart Form Fill

| Field | Description |
|---|---|
| ID / Name | UC-10 Form Filling Assistant |
| Actor | Citizen |
| Precondition | Profile complete; documents analyzed |
| Main Flow | 1. User selects a scheme and "Fill form". 2. System pre-fills from profile + document extracts (FR-701). 3. AI explains remaining fields (FR-702). 4. User downloads summary (FR-703). |
| Alternate Flows | A1: Conflicting data between docs → user prompted to resolve. |
| Postcondition | Completed form summary generated; nothing auto-submitted (FR-704) |
| FRs | FR-701–FR-704, FR-406 |

---

# 7. Data Requirements

## 7.1 Key Entities

- **User** — id, name, phone/email (unique), password_hash, role, preferred_language, state, created_at, consent_flags
- **CitizenProfile** — user_id, age/dob, gender, income, occupation, category, education, disability, is_farmer, is_student
- **Scheme** — id, name, category, ministry, benefits, eligibility_rules (JSON), documents (JSON), link, deadline, source
- **ChatSession / ChatMessage** — id, user_id, messages, intent, confidence, timestamps
- **DocumentAnalysis** — id, user_id, doc_type, masked_extract (JSON), verdict, created_at
- **EligibilityResult** — id, user_id, snapshot of profile, matches (JSON), created_at
- **Notification** — id, user_id, type, payload, read_at
- **KBDocument / KBChunk** — id, source, status, chunk text, embedding (vector)
- **AnalyticsEvent** — id, event type, scheme_id, state/district, latency, confidence, timestamp

## 7.2 Data Retention & Privacy

- Personal data retained only with consent; deletion honored within 7 days (DPDP).
- Aadhaar: masked extracts only; original images deleted after processing unless user opts to retain; never exported to logs/analytics.
- Analytics events store no direct identifiers.

---

# 8. Acceptance Criteria

The system is accepted when the following are demonstrated:

1. **Auth:** Registration, login, token refresh, logout, and RBAC (citizen/officer/admin) all function per FR-001–FR-005; locked routes return 401/403 correctly.
2. **Chat:** A user asks 5 diverse scheme questions (≥ 2 in Hindi) and receives grounded, cited answers within 3 s (p95); unsupported questions trigger the honest fallback (FR-205).
3. **Eligibility:** For 3 seeded personas (small farmer, low-income urban student, rural woman entrepreneur), the engine returns the expected scheme sets (PM-Kisan / scholarships+PMAY / Mudra) with correct reasons, documents, and links; invalid inputs return 422 field errors.
4. **Documents:** Uploads of a sample Aadhaar, PAN, and income certificate are correctly typed, extracted (masked), validated, and a missing-document checklist is produced; oversized/wrong-type files rejected.
5. **Voice:** A spoken Hindi query returns a spoken Hindi answer within 8 s; empty audio yields a friendly error.
6. **Localization:** UI and AI answers render in all 10 languages when the language is switched.
7. **Officer Dashboard:** Displays real aggregates from seeded events; inaccessible to citizens.
8. **Notifications:** Deadline and new-eligibility events appear in the Notification Center.
9. **KB:** Admin ingests a government PDF end-to-end (status transitions visible) and its content becomes retrievable in chat.
10. **Performance:** Load test passes 500 concurrent users with < 1% errors and latency targets met (NFR-P1–P5).
11. **Security:** ZAP baseline scan shows no high-severity issues; rate limiting works; Aadhaar masking verified in DB and logs; DPDP consent + deletion flow works.
12. **Quality gates:** ≥ 80% unit test coverage on eligibility engine and auth; CI green on release build.

---

# 9. Appendices

## Appendix A: Eligibility Rule Examples

| Scheme | Sample Rules |
|---|---|
| PM-Kisan | is_farmer = true; landholding criteria; age ≥ 18; exclusions (income tax payers) |
| PMAY | income below threshold by category (EWS/LIG/MIG); no pucca house ownership |
| Ayushman Bharat | income/category/seafarer-family rules per SECC/state lists |
| Mudra Loan | age 18–65; business/entrepreneur intent; loan category by amount |

## Appendix B: Supported Languages

Hindi (hi), English (en), Tamil (ta), Punjabi (pa), Marathi (mr), Gujarati (gu), Bengali (bn), Kannada (kn), Telugu (te), Malayalam (ml).

## Appendix C: Traceability Summary

| Module | FRs | Use Cases |
|---|---|---|
| Auth | FR-001–009 | UC-01, UC-02 |
| Schemes | FR-101–104 | UC-03 |
| Chat | FR-201–209 | UC-03 |
| Eligibility | FR-301–307 | UC-04 |
| Documents | FR-401–408 | UC-05 |
| Voice | FR-501–506 | UC-06 |
| i18n | FR-601–604 | UC-06 |
| Forms | FR-701–704 | UC-10 |
| Admin/Dashboard | FR-801–806 | UC-07 |
| Notifications | FR-901–904 | UC-08 |
| Knowledge Base | FR-1001–1005 | UC-09 |
| Agents | FR-1101–1103 | All |
