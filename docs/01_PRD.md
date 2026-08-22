# JanMitra AI — Product Requirements Document

| Field | Value |
|---|---|
| Product Name | JanMitra AI — AI-Powered Digital Public Infrastructure Assistant |
| Document ID | JM-PRD-001 |
| Version | 1.0 |
| Date | 2026-08-21 |
| Status | Approved for Development |
| Project Type | Hackathon Build (10–14 days, team of 2–5) |
| Owner | JanMitra AI Core Team |

---

## Table of Contents

1. [Vision](#1-vision)
2. [Executive Summary](#2-executive-summary)
3. [Problem Statement](#3-problem-statement)
4. [Objectives](#4-objectives)
5. [Stakeholders](#5-stakeholders)
6. [User Personas](#6-user-personas)
7. [User Journey](#7-user-journey)
8. [Functional Requirements](#8-functional-requirements)
9. [Non-Functional Requirements](#9-non-functional-requirements)
10. [Success Metrics](#10-success-metrics)
11. [KPIs](#11-kpis)
12. [Risks and Mitigation](#12-risks-and-mitigation)
13. [Roadmap](#13-roadmap)
14. [Future Scope](#14-future-scope)
15. [Appendix](#15-appendix)

---

## 1. Vision

**"Every Indian citizen — regardless of literacy, language, age, or geography — should be able to discover, understand, and access every government scheme they are entitled to, with nothing more than their voice."**

India runs 1,500+ central and state government welfare schemes worth lakhs of crores annually. Yet a large share of eligible citizens never claim their entitlements — not because they don't qualify, but because they don't know the schemes exist, can't navigate government portals, can't understand eligibility rules, and can't complete application paperwork. JanMitra AI exists to close this **last-mile access gap** using conversational AI, voice, and document intelligence.

### Vision Pillars

| Pillar | Description |
|---|---|
| Accessibility-first | Voice and regional-language interfaces designed for low-literacy and elderly users |
| Trustworthy AI | RAG-grounded answers sourced from official government documents, never hallucinated policy |
| Zero-navigation | Citizens state their need in plain language; the system does the searching, matching, and form-filling |
| Citizen + Government | One platform that empowers citizens *and* reduces load on government offices |

---

## 2. Executive Summary

JanMitra AI is an AI-powered Digital Public Infrastructure (DPI) assistant that lets citizens access 1,500+ Indian government schemes through natural language chat, voice, and document upload. It combines nine core modules — an AI Government Chat Assistant (RAG), a Smart Eligibility Engine, an AI Document Analyzer, a multilingual Voice Assistant (10 Indic languages), a Translation layer, a Smart Form Filling Assistant, a Government Officer Dashboard, a Notification Center, and an AI Knowledge Base built from government PDFs.

The system is architected as a multi-agent pipeline (Citizen, Eligibility, Document, Translation, Knowledge, Notification agents) on a modern stack: Next.js 15 / React 19 frontend, FastAPI (Python 3.12) backend, PostgreSQL + pgvector + Redis data layer, LangChain + Gemini 2.5/OpenAI + Sentence Transformers AI layer, Tesseract/Google Vision OCR, and Whisper speech processing.

**What it means in practice:** a farmer in rural Uttar Pradesh speaks into his phone in Hindi — "Kaun se scheme mere liye hai?" — and within seconds receives a spoken list of schemes he qualifies for (PM-Kisan, PMAY-G, Ayushman Bharat), why he qualifies, which documents are missing, and a guided path to apply. A district officer, meanwhile, sees aggregated, anonymized analytics on what citizens are struggling with.

**Hackathon scope:** a working, demoable end-to-end product in 10–14 days covering the top ~50 schemes in the knowledge base, chat + eligibility + document + voice + form-fill + dashboard flows, and a deployment on Vercel + Render.

---

## 3. Problem Statement

### 3.1 The Citizen-Side Problem

| # | Problem | Evidence / Impact |
|---|---|---|
| P1 | **Discovery failure** — citizens don't know which of 1,500+ schemes they qualify for | Billions in welfare benefits go unclaimed every year; entitlement awareness is the single largest dropout point |
| P2 | **Fragmented information** — scheme details are scattered across dozens of portals, PDFs, and state sites | No single place answers "what can I get and how do I apply?" |
| P3 | **Poor usability of government sites** — deep navigation, jargon, English-heavy UI, broken links | Rural and elderly users effectively locked out |
| P4 | **Confusing forms and eligibility rules** — income thresholds, category rules, document chains | Applications rejected for avoidable errors; repeated office visits |
| P5 | **Weak regional-language support** — most content is English or shallow Hindi translations | 95%+ of Indians speak a non-English primary language |
| P6 | **Elderly and low-literacy exclusion** — text-first digital design excludes those who need welfare most | Pension, health, and housing schemes undersubscribed among target groups |
| P7 | **Missed deadlines and expired documents** — no proactive reminders | Scheme windows close; certificates lapse unnoticed |

### 3.2 The Government-Side Problem

| # | Problem | Impact |
|---|---|---|
| G1 | Offices flooded with repetitive queries ("which documents do I need?") | Officer time consumed by answerable-by-AI questions |
| G2 | No visibility into citizen pain points at district/state level | Policy blind spots; no data to improve outreach |
| G3 | Application quality is poor — incomplete forms, wrong documents | Processing delays, rejection cycles |

### 3.3 Problem Statement (Formal)

> Indian citizens — particularly rural, elderly, low-literacy, and non-English-speaking — cannot effectively discover, understand, or complete applications for government schemes they are eligible for, because scheme information is fragmented, portals are hard to navigate, forms are complex, and regional-language support is poor. This causes massive under-claiming of entitlements and floods government offices with repetitive queries. **There is no accessible, multilingual, AI-guided, single entry point to India's welfare system.**

### 3.4 How JanMitra AI Solves It

| Problem | JanMitra AI Capability |
|---|---|
| P1 Discovery | Smart Eligibility Engine: profile in → matched schemes out, with reasons |
| P2 Fragmentation | AI Knowledge Base unifies scheme PDFs into one searchable vector store |
| P3 Hard portals | Conversational chat replaces navigation; step-by-step guidance |
| P4 Confusing forms | Smart Form Filling Assistant: conversational Q&A → auto-generated application |
| P5 Language | 10 Indic languages via Translation Agent + multilingual UI |
| P6 Exclusion | Voice Assistant: speak → AI → spoken reply; large text, simple UX |
| P7 Deadlines | Notification Center: new schemes, deadlines, document expiry reminders |
| G1 Officer load | Chat + FAQ automation deflects repetitive queries |
| G2 No visibility | Officer Dashboard: searched schemes, issues by district, response times, AI confidence |
| G3 Bad applications | Document Analyzer verifies completeness pre-submission |

---

## 4. Objectives

### 4.1 Product Objectives (Hackathon, 14 days)

| ID | Objective | Measure |
|---|---|---|
| OBJ-1 | Ship a working end-to-end demo: chat → eligibility → documents → form fill → voice | Live deployed URL, all flows demoable |
| OBJ-2 | Knowledge base covering 50+ major schemes (PM-Kisan, PMAY, Ayushman Bharat, Mudra, Sukanya Samriddhi, PM Awas, pensions, scholarships) | ≥50 scheme documents ingested, retrievable |
| OBJ-3 | RAG-grounded answers with sources | ≥85% answer accuracy on curated eval set; source cited on every answer |
| OBJ-4 | Eligibility matching with explanations | Top-10 scheme recommendations with reasons, documents, links, deadlines |
| OBJ-5 | Voice round-trip in at least 3 languages (target 10) | Voice→text→AI→voice ≤10s round trip |
| OBJ-6 | OCR document analysis for 5 document types | Aadhaar, PAN, income, caste, land records extracted with field-level confidence |
| OBJ-7 | Officer dashboard with live analytics | ≥6 widget types fed by real usage data |
| OBJ-8 | Deployed and monitored | Vercel + Render deployment, Sentry + Prometheus wired |

### 4.2 Business / Impact Objectives

| ID | Objective |
|---|---|
| BIZ-1 | Demonstrate a scalable DPI layer that could integrate with India Stack (Aadhaar, DigiLocker, UPI) post-hackathon |
| BIZ-2 | Establish a reusable multi-agent architecture adaptable to any government (state, central) knowledge domain |
| BIZ-3 | Position for incubation / govt innovation partnerships (e.g., Digital India, state e-Governance missions) |

---

## 5. Stakeholders

| Stakeholder | Role | Interest | Influence |
|---|---|---|---|
| Citizens (primary users) | Discover and access schemes | Simple, trustworthy, multilingual access | High (voice of demand) |
| Rural citizens / farmers | Scheme beneficiaries (PM-Kisan, PMAY, etc.) | Voice-first, regional language | High |
| Elderly & low-literacy users | Pension, health schemes | Accessible UX, voice | High |
| Students | Scholarships, education loans | Fast eligibility checks | Medium |
| Government officers | Scheme administrators | Reduced query load, better analytics | High |
| Dept. admins / IT cells | System custodians | Knowledge base freshness, security | High |
| Hackathon judges | Evaluators | Completeness, innovation, impact, demo quality | High (short-term) |
| Dev team (2–5) | Builders | Scoped, achievable milestones | High |
| Civil-society orgs / CSCs (Common Service Centres) | Assisted-use channels | Tool to help beneficiaries at scale | Medium |

---

## 6. User Personas

### 6.1 Persona 1 — Ramesh, 52, Rural Farmer (Primary)

| Attribute | Detail |
|---|---|
| Profile | Smallholder farmer, Uttar Pradesh; 2 acres; Hindi speaker; basic phone literacy |
| Devices | Budget Android phone, patchy 2G/4G |
| Goals | Find out which schemes he qualifies for (PM-Kisan, PMAY-G, crop insurance); apply without travelling to block office |
| Pain points | Can't read English portals; doesn't know schemes exist; afraid of making form errors |
| Needs from JanMitra | Voice input in Hindi, simple spoken answers, document checklist, step-by-step apply guidance |
| Success | Discovers 3+ eligible schemes in first session; starts a PM-Kisan-related application |

### 6.2 Persona 2 — Kamala, 68, Elderly Pension Seeker (Primary)

| Attribute | Detail |
|---|---|
| Profile | Widow, Tamil Nadu; Tamil speaker; low literacy; lives alone |
| Devices | Basic smartphone gifted by son |
| Goals | Old-age/widow pension status, Ayushman Bharat card |
| Pain points | Can't type; small text; complex websites; repeated office visits |
| Needs | Large-text UI, full voice round-trip in Tamil, reminders for document renewal |
| Success | Completes a pension eligibility check entirely by voice |

### 6.3 Persona 3 — Ananya, 20, Student (Primary)

| Attribute | Detail |
|---|---|
| Profile | College student, Maharashtra; comfortable with apps; Marathi/English bilingual |
| Goals | Scholarships (NSP), education loans, internship schemes |
| Pain points | Doesn't know which of dozens of scholarships apply to her; deadline anxiety |
| Needs | Fast eligibility form, deadline notifications, English-Marathi toggle |
| Success | Gets a ranked scholarship list + saved deadline reminders in one session |

### 6.4 Persona 4 — Officer Deshmukh, 41, Government Officer (Secondary)

| Attribute | Detail |
|---|---|
| Profile | Block-level scheme administrator, handles citizen queries daily |
| Goals | Reduce repetitive counter queries; understand citizen pain points; track pending applications |
| Pain points | 70% of queries are the same five questions; no data on what citizens struggle with |
| Needs | Dashboard: top searched schemes, issue themes by district, response times, AI confidence, chat analytics |
| Success | Uses weekly dashboard to plan an outreach camp; sees query deflection |

### 6.5 Persona 5 — System Admin, Dept. IT Cell (Secondary)

| Attribute | Detail |
|---|---|
| Profile | Manages the deployment for a department |
| Goals | Upload new scheme PDFs, keep knowledge base current, manage users/roles, monitor health |
| Pain points | Content staleness; security of citizen documents |
| Needs | Knowledge base ingestion pipeline, role management, monitoring, audit logs |
| Success | Ingests a new circular PDF and it becomes searchable within minutes |

---

## 7. User Journey

### 7.1 End-to-End Citizen Journey (Happy Path)

```mermaid
flowchart TD
    A[Landing Page / Language Selection] --> B[Choose mode: Chat / Voice]
    B --> C{What does citizen need?}
    C -->|Ask a question| D[AI Chat Assistant - RAG]
    D --> E[Grounded answer + sources + next steps]
    C -->|What am I eligible for?| F[Eligibility Engine]
    F --> G[Profile inputs: age, income, state, occupation...]
    G --> H[Matched schemes + reasons + docs + deadlines]
    C -->|Upload documents| I[Document Analyzer]
    I --> J[OCR extraction + completeness check]
    J --> K[Missing document list]
    E --> L[Smart Form Filling]
    H --> L
    K --> L
    L --> M[Conversational Q&A]
    M --> N[Auto-generated application + checklist]
    N --> O[Notifications: deadlines, status]
    O --> P[Applied / visits office or portal with complete file]
```

### 7.2 Journey Stages (Ramesh, farmer)

| Stage | Touchpoint | Experience | Emotion |
|---|---|---|---|
| 1. Arrive | Landing page, picks Hindi + voice mode | Simple, big buttons | Curious, cautious |
| 2. Ask | Speaks: "Mujhe kya scheme mil sakti hai?" | Whisper STT → Citizen Agent → Eligibility Agent | Relief at being understood |
| 3. Profile | Answers 8 simple questions (age, income, land) | One question at a time, spoken | Engaged |
| 4. Results | Hears 4 matched schemes with reasons | "Aap PM-Kisan ke liye eligible hain kyunki..." | Trust, surprise |
| 5. Documents | Uploads Aadhaar photo; told income cert missing | OCR works, clear gap list | Motivated |
| 6. Apply | Form-filling chat fills PM-Kisan application | Auto-filled form preview | Confidence |
| 7. Follow-up | Notification: income certificate deadline reminder | Returns, completes file | Loyal advocate |

### 7.3 Officer Journey

1. Logs into Officer Dashboard (role-based JWT auth).
2. Views KPI cards: top searched schemes, query volumes, districts, avg AI response time, AI confidence distribution, pending applications.
3. Drills into "citizen issues" themes to spot confusion clusters (e.g., PMAY documents).
4. Exports analytics; plans outreach.

---

## 8. Functional Requirements

Requirement IDs: `FR-<module>.<n>`. Priority: **M** = Must (hackathon), **S** = Should, **C** = Could (post-hackathon).

### 8.1 Module 1 — AI Government Chat Assistant (FR-1.x)

RAG-powered conversational assistant over the scheme knowledge base.

| ID | Requirement | Priority | Acceptance Criteria |
|---|---|---|---|
| FR-1.1 | Natural-language chat interface with message history | M | Multi-turn conversation persisted per session; renders markdown answers |
| FR-1.2 | Scheme search via RAG (vector + keyword hybrid) | M | Top-k retrieved chunks feed the LLM; answers cite scheme names |
| FR-1.3 | FAQ answering | M | Curated FAQ set answered with ≥85% accuracy on eval set |
| FR-1.4 | Policy explanation in simple language | M | Jargon-free, reading-level-appropriate explanation with source link |
| FR-1.5 | Step-by-step guidance ("how do I apply for X?") | M | Numbered steps with required documents and links |
| FR-1.6 | Form assistance (in-chat field help) | S | Answers "what do I enter in field Y?" from form metadata |
| FR-1.7 | Source attribution on every answer | M | Each answer shows scheme/source document it was grounded in |
| FR-1.8 | Conversation memory (last N turns + Redis session cache) | M | Contextual follow-ups ("what about my state?") work |
| FR-1.9 | Streaming responses | S | Tokens stream to UI; TTFB < 2s |
| FR-1.10 | Agent handoff: chat → eligibility / document / form flows | M | Intent router dispatches to correct agent |
| FR-1.11 | Fallback: "I don't know" when retrieval confidence is low | M | No hallucinated policy; suggests official portal link |
| FR-1.12 | Feedback thumbs-up/down per answer | S | Logged for analytics |

### 8.2 Module 2 — Smart Eligibility Engine (FR-2.x)

| ID | Requirement | Priority | Acceptance Criteria |
|---|---|---|---|
| FR-2.1 | Structured profile input: age, gender, income, occupation, state, category (SC/ST/OBC/Gen/EWS), education, disability, farmer/student status | M | All 10 inputs captured via form or conversation |
| FR-2.2 | Conversational profile capture ("profiling chat") | S | Eligibility Agent asks missing fields one at a time |
| FR-2.3 | Rule + AI hybrid matching against scheme eligibility rules | M | Structured rules first; LLM assists ambiguous rules; e.g., farmer + land → PM-Kisan flagged |
| FR-2.4 | Ranked scheme results with match reasons | M | Each result: name, why eligible, benefits, docs needed, official link, deadline |
| FR-2.5 | Support flagship schemes out of the box: PM-Kisan, PMAY, Ayushman Bharat, Mudra Loan (+ pensions, scholarships) | M | Coded eligibility rules for ≥10 flagship schemes |
| FR-2.6 | Near-miss results ("you'd qualify if income < X") | S | Shows unmet criteria for borderline schemes |
| FR-2.7 | State-aware filtering | M | Central + user's state schemes only |
| FR-2.8 | Save eligibility profile (per user, GDPR-style consent) | S | Re-run matching when new schemes are ingested |
| FR-2.9 | Explainability log (which rule fired) | S | Stored per result for audit |

### 8.3 Module 3 — AI Document Analyzer (FR-3.x)

| ID | Requirement | Priority | Acceptance Criteria |
|---|---|---|---|
| FR-3.1 | Upload images/PDFs of: Aadhaar, PAN, income certificate, caste certificate, land records | M | Drag-drop + camera capture; ≤10 MB files |
| FR-3.2 | OCR extraction (Tesseract; Google Vision optional upgrade) | M | Key fields extracted: name, ID number, DOB, issuing authority, date |
| FR-3.3 | Document type classification | M | Correct type detected for 5 supported classes |
| FR-3.4 | Completeness verification | M | Required fields present/absent flagged per doc type |
| FR-3.5 | Missing-document detection for a target scheme | M | Given scheme requirements + uploaded set → gap list |
| FR-3.6 | Field-level confidence scores | S | Each extracted field shows confidence; low confidence flagged for review |
| FR-3.7 | Expiry detection (e.g., income cert older than N months) | S | Notification Center notified |
| FR-3.8 | Secure handling: encrypted storage, auto-delete option, masked display | M | Aadhaar number masked in UI; files not served publicly |
| FR-3.9 | Handoff to Form Filling (extracted data pre-fills application) | S | Extracted name/DOB/ID populate matching form fields |

### 8.4 Module 4 — Voice Assistant (FR-4.x)

| ID | Requirement | Priority | Acceptance Criteria |
|---|---|---|---|
| FR-4.1 | Speech-to-text via Whisper for 10 Indic languages: Hindi, English, Tamil, Punjabi, Marathi, Gujarati, Bengali, Kannada, Telugu, Malayalam | M (3 langs) / S (10) | Selected language recognized with usable accuracy |
| FR-4.2 | Full voice round-trip: Voice → AI → Voice | M | User speaks, hears spoken answer |
| FR-4.3 | Text-to-speech response playback | M | Play/replay button per answer |
| FR-4.4 | Push-to-talk + auto-detect modes | S | Works on mobile browsers |
| FR-4.5 | Language selection UI (10 languages) | M | Persisted per user |
| FR-4.6 | Voice + eligibility + form-fill integration | S | Complete eligibility check possible entirely by voice |
| FR-4.7 | Round-trip latency | S | ≤10s for a typical Q&A cycle on 4G |

### 8.5 Module 5 — Multilingual Translation (FR-5.x)

| ID | Requirement | Priority | Acceptance Criteria |
|---|---|---|---|
| FR-5.1 | Translate AI answers/UI content into 10 supported languages | M | Translation Agent translates LLM output before display |
| FR-5.2 | Language toggle across all citizen-facing screens | M | Instant switch, persisted |
| FR-5.3 | Translate scheme documents (summaries) on demand | S | Long PDF → translated summary |
| FR-5.4 | Transliteration support (type in Roman, read native script) | C | Post-hackathon |
| FR-5.5 | Glossary of government terms per language | S | Consistent translations of scheme names/terms |

### 8.6 Module 6 — Smart Form Filling Assistant (FR-6.x)

| ID | Requirement | Priority | Acceptance Criteria |
|---|---|---|---|
| FR-6.1 | Conversational Q&A to collect application fields | M | One question at a time, in user's language |
| FR-6.2 | Auto-generate filled application preview | M | Structured form/document rendered from collected answers |
| FR-6.3 | Pre-fill from eligibility profile + extracted documents | S | No repeated questions for known fields |
| FR-6.4 | Downloadable/printable output (PDF) | S | Citizen can take completed form to office |
| FR-6.5 | Validation with plain-language error correction | S | e.g., invalid PIN → re-asked conversationally |
| FR-6.6 | Progress save and resume | S | Draft persisted server-side |

### 8.7 Module 7 — Government Officer Dashboard (FR-7.x)

| ID | Requirement | Priority | Acceptance Criteria |
|---|---|---|---|
| FR-7.1 | Role-based access (officer, admin) via JWT | M | Citizens cannot access dashboard routes |
| FR-7.2 | KPI cards: total chats, top searched schemes, active users | M | Live from usage tables |
| FR-7.3 | Citizen issue themes (aggregated, anonymized) | M | Top intents/pain-point clusters list |
| FR-7.4 | District/state breakdown | S | Usage heatmap/table by district |
| FR-7.5 | Response time metrics (avg AI latency, percentiles) | M | From Prometheus/metrics table |
| FR-7.6 | Pending applications tracker | S | Status board of form-fill sessions |
| FR-7.7 | AI confidence analytics | S | Confidence distribution histogram |
| FR-7.8 | Chat analytics (language mix, session lengths, feedback) | S | Charts from chat logs |
| FR-7.9 | Data export (CSV) | C | Post-hackathon |

### 8.8 Module 8 — Notification Center (FR-8.x)

| ID | Requirement | Priority | Acceptance Criteria |
|---|---|---|---|
| FR-8.1 | In-app notification feed | M | New schemes, deadlines, expiry, status changes |
| FR-8.2 | New-scheme alerts matched to saved eligibility profiles | S | Notification Agent re-runs matching on ingest |
| FR-8.3 | Deadline reminders (configurable lead time) | S | e.g., T-7 and T-1 day |
| FR-8.4 | Document expiry alerts | S | From FR-3.7 |
| FR-8.5 | Email / WhatsApp / SMS channels | C | Post-hackathon |
| FR-8.6 | Read/unread state and preferences | S | Per-user toggles |

### 8.9 Module 9 — AI Knowledge Base (FR-9.x)

| ID | Requirement | Priority | Acceptance Criteria |
|---|---|---|---|
| FR-9.1 | Ingestion pipeline: gov PDFs → OCR (for scanned) → chunking → embeddings → vector DB | M | Admin uploads PDF; becomes searchable |
| FR-9.2 | Vector store: FAISS (dev) / pgvector (prod) | M | Same retrieval interface over both |
| FR-9.3 | Embedding models: Sentence Transformers / multilingual HF models | M | Hindi + English retrieval works |
| FR-9.4 | Hybrid retrieval (vector + BM25/keyword) with reranking | S | Better recall on scheme names/IDs |
| FR-9.5 | Knowledge base admin: upload, list, delete, re-index documents | M | Admin UI or API |
| FR-9.6 | Metadata: scheme, ministry, state, date, version | S | Enables filtered retrieval |
| FR-9.7 | Freshness: detect superseded documents | C | Post-hackathon |

### 8.10 Cross-Cutting (FR-0.x)

| ID | Requirement | Priority |
|---|---|---|
| FR-0.1 | Auth: phone/email signup, JWT sessions, roles (citizen/officer/admin) | M |
| FR-0.2 | Multi-agent orchestration: Citizen (router), Eligibility, Document, Translation, Knowledge, Notification agents | M |
| FR-0.3 | API: FastAPI, OpenAPI docs, versioned `/api/v1` | M |
| FR-0.4 | Analytics event logging (chats, searches, eligibility runs) | M |
| FR-0.5 | Responsive, accessible UI (WCAG 2.1 AA targets: contrast, large text mode) | M |
| FR-0.6 | Admin seed script for 50+ schemes | M |

---

## 9. Non-Functional Requirements

| ID | Category | Requirement | Target |
|---|---|---|---|
| NFR-1 | Performance | Chat first-token latency | < 2s (P50), < 4s (P95) |
| NFR-2 | Performance | Eligibility result time | < 5s |
| NFR-3 | Performance | OCR processing (per doc) | < 15s |
| NFR-4 | Performance | Voice round-trip | ≤10s |
| NFR-5 | Performance | Retrieval (top-k) | < 500ms |
| NFR-6 | Scalability | Concurrent users (demo) | 100+ with Redis caching and async endpoints |
| NFR-7 | Availability | Uptime during evaluation window | 99% (Vercel + Render) |
| NFR-8 | Security | Transport + auth | HTTPS everywhere; JWT expiry + refresh; hashed passwords (bcrypt/argon2) |
| NFR-9 | Security | Document privacy | Encrypted at rest, masked PII in UI, access-controlled URLs, no PII in logs |
| NFR-10 | Privacy | Data minimization & DPDP Act alignment | Consent capture, auto-delete option, purpose-limited storage |
| NFR-11 | Reliability | Error handling | Graceful degradation (LLM down → cached FAQ; OCR fail → manual entry) |
| NFR-12 | Observability | Monitoring | Prometheus metrics, Grafana dashboards, Sentry error tracking |
| NFR-13 | Accuracy | RAG groundedness | ≥85% on eval set; 0 tolerance for fabricated eligibility criteria in Must flows |
| NFR-14 | Usability | Accessibility | Large-text mode, voice-first paths, icon-labeled buttons, WCAG AA contrast |
| NFR-15 | Maintainability | Code quality | TypeScript strict, Python linted (ruff), tests for eligibility rules and API |
| NFR-16 | Portability | Deployability | Docker Compose one-command local run; CI via GitHub Actions |
| NFR-17 | Cost | API cost control | Response caching in Redis; model fallback chain; token budgets |
| NFR-18 | i18n | Language coverage | 10 languages in UI strings; RTL-ready architecture (C) |

---

## 10. Success Metrics

| Category | Metric | Hackathon Target |
|---|---|---|
| Functional completeness | Must-have FRs implemented | 100% of M priorities |
| Answer quality | Eval-set accuracy (chat) | ≥85% |
| Eligibility | Correct matches on 20-seed test profiles | ≥90% of expected schemes surfaced |
| OCR | Field extraction accuracy on clean scans | ≥90% for Aadhaar/PAN |
| Voice | Successful voice round-trips (3+ languages) | 8/10 test utterances |
| Demo stability | Error-free judging demo | ≥1 full run of all flows |
| Adoption (stretch) | Test users completing eligibility check | ≥10 external testers |
| Officer value | Dashboard shows live data for all sessions | Yes, real-time |

---

## 11. KPIs

### Citizen KPIs

| KPI | Definition | Target (3-month post-launch) |
|---|---|---|
| Eligibility completion rate | % of started eligibility checks completed | > 60% |
| Avg eligible schemes discovered per check | Mean matched schemes per profile | ≥ 3 |
| Voice usage share | % of sessions using voice input | > 30% |
| Non-English share | % of sessions in non-English languages | > 50% |
| Form-fill completion rate | % of started form sessions producing output | > 40% |
| Answer helpfulness | Thumbs-up / total feedback | > 80% |
| 7-day retention | Return users within 7 days | > 25% |

### Government KPIs

| KPI | Definition | Target |
|---|---|---|
| Query deflection | Repetitive FAQ queries resolved by AI without office visit | > 50% |
| Application completeness | % of AI-assisted applications with complete documents | > 90% |
| Dashboard adoption | Weekly active officers | 10+ per pilot district |
| Avg response time | AI answer latency P50 | < 2s |

### System KPIs

| KPI | Target |
|---|---|
| Uptime | 99%+ |
| Grounded-answer rate (with source) | 100% of chat answers |
| Cost per session | < ₹5 (INR) |
| OCR + LLM error rate | < 2% |

---

## 12. Risks and Mitigation

| ID | Risk | Probability | Impact | Mitigation |
|---|---|---|---|---|
| R1 | LLM hallucination of scheme facts/eligibility | High | Critical | Strict RAG grounding, prompt constraints, source citation, low-confidence fallback (FR-1.11), curated rule engine for flagship schemes |
| R2 | Hackathon scope creep (9 modules, 14 days) | High | High | MoSCoW priorities; M-only demo path; timeboxed spikes; daily scope check |
| R3 | OCR quality on low-quality scans / Indic scripts | High | Medium | Image preprocessing, Google Vision fallback, confidence flags, manual-entry fallback |
| R4 | Whisper accuracy on accented/dialect speech | Medium | High | Language hinting, push-to-talk, confirm-transcript step, text fallback |
| R5 | Government data staleness / broken sources | Medium | High | Seed curated 50-scheme corpus; version metadata; admin re-ingest |
| R6 | Privacy breach of uploaded identity documents | Medium | Critical | Encryption at rest, masked PII, access control, auto-delete, no PII in logs, DPDP-aligned consent |
| R7 | API cost overrun (Gemini/OpenAI/Whisper) | Medium | Medium | Redis caching, token budgets, free-tier quotas, model fallback |
| R8 | Team capacity (2–5 people, parallel streams) | Medium | High | Clear WBS per role (see 11_Project_Management.md), pair on blockers, daily standups |
| R9 | Deployment/env failures close to deadline | Medium | High | Deploy from day 1 (CI/CD), staging environment, Docker parity |
| R10 | Indic-language embedding quality for retrieval | Medium | Medium | Multilingual embedding models, hybrid keyword retrieval, translated FAQ corpus |
| R11 | Latency spikes ruin demo | Low | High | Canned-answer cache for demo path, pre-warmed models, streaming |
| R12 | Legal/compliance concerns re: Aadhaar handling | Medium | High | Mask numbers, store only derived fields where possible, explicit consent, local-processing option in future |
| R13 | Key-person dependency (one AI engineer owns RAG) | Medium | Medium | Pair programming rotation, documented architecture (docs/), ADRs |

---

## 13. Roadmap

```mermaid
timeline
    title JanMitra AI Roadmap (Hackathon + Beyond)
    section Days 1-2 (M1 Planning)
        PRD & scope freeze : Personas, FRs, tech stack
        Architecture design : Multi-agent diagram, DB schema
    section Days 3-4 (M2 UI/UX)
        Design system : Figma hi-fi screens
        Prototype flows : Chat, eligibility, dashboard
    section Days 5-7 (M3 Database & Backend + M4 AI Core)
        Backend APIs : FastAPI, auth, models
        Knowledge base : PDF ingest, embeddings, FAISS
        RAG chat pipeline : Agents, prompts, eval set
    section Days 8-10 (M5 Frontend)
        All citizen screens : Chat, eligibility, docs, forms
        Officer dashboard : Charts, KPI cards
    section Days 11-12 (M6 Integration)
        E2E wiring : Voice, OCR, translation
        Deploy : Vercel + Render + monitoring
    section Days 13-14 (M7-M8 Testing & Submission)
        Hardening : Evals, bug fixes, load test
        Demo & pitch : Video, deck, submission
    section Post-hackathon
        v1.0 : 1500+ schemes, WhatsApp/SMS, DigiLocker & India Stack integrations, mobile app
```

---

## 14. Future Scope

| Area | Feature | Impact |
|---|---|---|
| Coverage | Scale knowledge base to full 1,500+ central + state schemes with automated crawling and freshness checks | True one-stop DPI |
| India Stack | DigiLocker document fetch, Aadhaar e-KYC, UPI fee payments, ONDC-style consent artifacts | Paperless applications |
| Channels | WhatsApp bot, SMS/IVR for feature phones, Android/iOS apps, CSC kiosk mode | Reach non-smartphone users |
| Application submission | Direct e-filing integration with state portals / API-based submissions | Close the loop end-to-end |
| AI | Fine-tuned Indic embedding models, dialect STT, proactive scheme recommendation engine | Quality at scale |
| Officer tools | Ticket routing, bulk outreach composer, scheme-gap analytics per district | Government value |
| Trust | Model cards, answer audit trails, regional fact-checking network | Public trust |
| Scale | Kubernetes, multi-region, caching layers, SOC2/ISO audits, DPDP compliance certification | Production DPI |

---

## 15. Appendix

### 15.1 Tech Stack Summary

| Layer | Technologies |
|---|---|
| Frontend | Next.js 15, React 19, TypeScript, Tailwind CSS, shadcn/ui, Framer Motion, React Query, Zustand |
| Backend | FastAPI, Python 3.12, SQLAlchemy, Alembic, JWT |
| Data | PostgreSQL + pgvector, Redis |
| AI | LangChain, Gemini 2.5 / OpenAI, Sentence Transformers, Hugging Face, FAISS (dev) / pgvector (prod) |
| OCR / Speech | Tesseract, Google Vision (optional), Whisper |
| DevOps | Docker, GitHub Actions, Vercel, Render/AWS |
| Monitoring | Prometheus, Grafana, Sentry |

### 15.2 Multi-Agent Architecture Overview

| Agent | Responsibility |
|---|---|
| Citizen Agent | Router/intent detection, conversation management, response synthesis |
| Eligibility Agent | Profile capture, rule + AI matching, explanations |
| Document Agent | OCR orchestration, completeness checks, gap detection |
| Translation Agent | Multilingual output, glossary consistency |
| Knowledge Agent | Retrieval over vector DB, knowledge base maintenance |
| Notification Agent | Deadline/expiry/new-scheme event handling |

### 15.3 Glossary

- **DPI** — Digital Public Infrastructure. **RAG** — Retrieval-Augmented Generation. **DigiLocker** — Government document wallet. **DPDP** — Digital Personal Data Protection Act 2023. **CSC** — Common Service Centre. **PM-KISAN / PMAY / PM-JAY (Ayushman Bharat) / PMMY (Mudra)** — flagship schemes.

### 15.4 Requirement Traceability

All FRs map to sprints and WBS tasks in `docs/11_Project_Management.md`. Change control: any scope change post-freeze requires team vote and must not displace an M-priority FR.

---

*End of PRD — JanMitra AI v1.0*
