# JanMitra AI — Project Management Plan

| Field | Value |
|---|---|
| Document ID | JM-PM-011 |
| Version | 1.0 |
| Date | 2026-08-21 |
| Methodology | Agile Scrum (compressed, hackathon-adapted) |
| Duration | 14 days (Aug 21 – Sep 3, 2026) |
| Team Size | 4 (scalable 2–5) |
| Related Docs | `docs/01_PRD.md` |

---

## Table of Contents

1. [Governance & Cadence](#1-governance--cadence)
2. [Milestones](#2-milestones)
3. [Sprint Plan](#3-sprint-plan)
4. [Work Breakdown Structure (WBS)](#4-work-breakdown-structure-wbs)
5. [Gantt Chart](#5-gantt-chart)
6. [Risk Matrix](#6-risk-matrix)
7. [Resource Allocation](#7-resource-allocation)
8. [Definition of Done & Quality Gates](#8-definition-of-done--quality-gates)

---

## 1. Governance & Cadence

| Ceremony | Frequency | Duration | Purpose |
|---|---|---|---|
| Sprint Planning | Every sprint start (Days 1, 4, 8, 11) | 45 min | Commit sprint backlog from prioritized FRs |
| Daily Standup | Daily, 9:30 AM | 15 min | Yesterday / today / blockers |
| Backlog Refinement | Mid-sprint, as needed | 20 min | Re-scope based on velocity reality |
| Sprint Review + Demo | Sprint end | 30 min | Live demo of increment; stakeholder/judge view |
| Sprint Retrospective | Sprint end | 20 min | What worked / what to change |
| Risk Review | Every 2 days | 10 min | Update risk matrix, trigger mitigations |

**Tooling:** GitHub Projects (board: Backlog → Sprint → In Progress → Review → Done), GitHub repo with feature branches + PR reviews, Discord/WhatsApp for async.

**Definition of Ready:** user story has FR ID, acceptance criteria, estimate (S/M/L), owner.
**Definition of Done:** merged to `main`, deployed to staging, acceptance criteria verified, no Sentry errors.

---

## 2. Milestones

| Milestone | Name | Dates | Exit Criteria (Deliverables) | Success Measure |
|---|---|---|---|---|
| **M1** | Planning | Day 1–2 | PRD approved (docs/01_PRD.md), architecture diagrams, DB schema, agent design, tech spike results (Whisper/Tesseract/Gemini API trials), repo + CI scaffold | Team aligned; all spikes pass |
| **M2** | UI/UX | Day 2–4 | Design system (colors, typography, components), hi-fi Figma for 10+ screens (landing, chat, eligibility, documents, form, dashboard, notifications), clickable prototype | Prototype walkthrough complete |
| **M3** | Database & Backend | Day 4–7 | PostgreSQL schema + Alembic migrations, FastAPI skeleton with auth (JWT, roles), core REST APIs (schemes, eligibility, documents, chats), Redis cache, Docker Compose | APIs callable via OpenAPI docs |
| **M4** | AI Core | Day 5–8 (parallel) | PDF ingestion pipeline, embeddings + FAISS/pgvector, RAG chat (Citizen + Knowledge agents), eligibility rules engine, eval set (50 Q&A), Whisper STT/TTS, Tesseract OCR | ≥85% eval accuracy; E2E chat works |
| **M5** | Frontend | Day 8–10 | All citizen screens + officer dashboard implemented in Next.js, wired to real APIs, responsive + accessible | All M-priority FR screens demoable |
| **M6** | Integration | Day 11–12 | Voice round-trip, document upload→OCR→form prefill, translation, notifications, deployed on Vercel + Render, monitoring (Sentry/Prometheus) live | Full user journey works on deployed URL |
| **M7** | Testing | Day 13 | Unit tests (eligibility rules, API), E2E happy paths, accuracy re-run, performance check, security pass (auth, file access), bug bash | No critical bugs; targets in PRD §10 met |
| **M8** | Submission | Day 14 | Pitch deck, 3-min demo video, README, deployed links, submission pack | Submitted before deadline |

**Milestone dependency chain:** M1 → M2 → (M3 ∥ M4) → M5 → M6 → M7 → M8.

---

## 3. Sprint Plan

Four compressed sprints (1-week Scrum adapted to hackathon cadence). Each sprint delivers a demoable increment.

### Sprint 0 — Foundation (Day 1–2) → M1, starts M2

**Sprint Goal:** Lock scope and architecture; prove all risky tech works.
**Capacity:** 4 members × 2 days = 8 person-days.

| Story | FR Link | Owner | Est |
|---|---|---|---|
| Write PRD, personas, FR list | PRD §8 | TL / PM | M |
| Architecture + multi-agent design doc | PRD §15.2 | BE + AI | M |
| DB schema + migration plan | FR-0.3, FR-9.6 | BE | M |
| Tech spikes: Gemini API, Whisper (Hindi), Tesseract (Aadhaar), pgvector | M4 enabler | AI | L |
| Repo scaffold, CI (lint/test), Docker skeleton | NFR-16 | FE or BE | S |
| Design system + wireframes start | M2 | FE + Design | M |

**Demo:** architecture walkthrough + working spike scripts (speech in/out, OCR sample, RAG smoke test).

### Sprint 1 — Core Systems (Day 3–5) → completes M2, M3, starts M4

**Sprint Goal:** Design finalized; backend skeleton + auth + core APIs live; knowledge base ingesting.
**Capacity:** 12 person-days.

| Story | FR Link | Owner | Est |
|---|---|---|---|
| Hi-fi Figma: all primary screens; prototype | M2 | FE + Design | L |
| Auth: signup/login, JWT, roles (citizen/officer/admin) | FR-0.1 | BE | M |
| Scheme + user + chat data models, Alembic migrations | FR-0.3 | BE | M |
| Ingestion pipeline: PDF → OCR → chunk → embed → FAISS | FR-9.1–9.3 | AI | L |
| Seed 50 schemes script + metadata | FR-0.6 | BE + AI | M |
| RAG chat v1 (Citizen + Knowledge agents, sources) | FR-1.1–1.4, 1.7 | AI | L |
| Eval set authoring (50 Q&A) | NFR-13 | AI + TL | M |
| Frontend app shell, routing, auth screens, chat UI (mock) | FR-1.1 UI | FE | M |

**Demo:** admin uploads a scheme PDF → ask a question in chat → grounded answer with source.

### Sprint 2 — Feature Complete (Day 6–9) → completes M3, M4, M5

**Sprint Goal:** All Must-have citizen features working end-to-end on staging.
**Capacity:** 16 person-days.

| Story | FR Link | Owner | Est |
|---|---|---|---|
| Eligibility engine: rules for 10+ flagship schemes + explanations | FR-2.1–2.5 | AI + BE | L |
| Conversational profiling + intent routing across agents | FR-2.2, FR-0.2 | AI | M |
| Document analyzer: upload, OCR, classification, completeness, gaps | FR-3.1–3.5, 3.8 | AI | L |
| Voice: Whisper STT + TTS round-trip (Hindi, English, +1) | FR-4.1–4.3, 4.5 | AI + FE | L |
| Translation agent + UI language toggle | FR-5.1–5.2 | AI | M |
| Chat API + streaming to frontend | FR-1.9 | BE + FE | S |
| Citizen screens: eligibility, documents, form-fill, notifications | FR-2.x–8.x UI | FE | L |
| Smart form filling: Q&A → generated application | FR-6.1–6.3 | AI + BE | M |
| Notification center (in-app feed) | FR-8.1–8.2 | BE | S |
| Officer dashboard: KPI cards, charts, issue themes | FR-7.1–7.3, 7.5 | FE + BE | M |

**Demo:** full persona journey (Ramesh, voice, Hindi) from PRD §7.2 on staging.

### Sprint 3 — Integrate, Harden, Ship (Day 10–14) → M6, M7, M8

**Sprint Goal:** Production deployment, quality, and submission.
**Capacity:** 20 person-days (includes buffer).

| Story | FR Link | Owner | Est |
|---|---|---|---|
| E2E integration: voice→chat→eligibility→docs→form→notify | M6 | All | L |
| Deploy: Vercel (FE), Render (BE+DB), envs, CORS, secrets | NFR-7 | BE | M |
| Monitoring: Sentry, Prometheus metrics, Grafana board | NFR-12 | BE | M |
| Officer dashboard: remaining widgets (districts, pending, confidence) | FR-7.4, 7.6–7.8 | FE | M |
| 10-language coverage; 3 fully tested | FR-4.1, 5.1 | AI | M |
| Tests: eligibility unit tests, API tests, E2E happy paths | NFR-15 | BE + FE | M |
| Eval re-run + prompt tuning; latency optimization (cache) | NFR-1, 13 | AI | M |
| Accessibility + responsive pass; large-text mode | FR-0.5 | FE | S |
| Security pass: file access control, PII masking, logs | NFR-8–10 | BE | M |
| Bug bash + fixes (all hands) | M7 | All | L |
| Pitch deck, demo video, README, submission | M8 | TL + PM | M |
| Demo rehearsal ×2 (incl. offline fallback) | M8 | All | S |

**Demo:** judging-ready deployed product + recorded video backup.

---

## 4. Work Breakdown Structure (WBS)

```
1. JanMitra AI (Program)
├── 1.1 Planning (M1)
│   ├── 1.1.1 PRD & scope
│   ├── 1.1.2 Architecture & agent design
│   ├── 1.1.3 DB schema
│   ├── 1.1.4 Tech spikes
│   └── 1.1.5 Repo/CI scaffold
├── 1.2 UI/UX (M2)
│   ├── 1.2.1 Design system
│   ├── 1.2.2 Wireframes → hi-fi (10+ screens)
│   └── 1.2.3 Clickable prototype
├── 1.3 Database & Backend (M3)
│   ├── 1.3.1 Models + migrations (users, schemes, chats, docs, notifications, analytics)
│   ├── 1.3.2 Auth & RBAC (JWT)
│   ├── 1.3.3 REST APIs (/api/v1: schemes, eligibility, documents, chats, notifications, analytics)
│   ├── 1.3.4 Redis caching
│   └── 1.3.5 Seed data (50+ schemes)
├── 1.4 AI Core (M4)
│   ├── 1.4.1 Knowledge base pipeline (OCR → chunk → embed → FAISS/pgvector)
│   ├── 1.4.2 RAG chat (Citizen + Knowledge agents)
│   ├── 1.4.3 Eligibility rules engine
│   ├── 1.4.4 Document analyzer (OCR, classification, completeness)
│   ├── 1.4.5 Voice (Whisper STT + TTS, 10 languages)
│   ├── 1.4.6 Translation agent
│   ├── 1.4.7 Form-filling conversational flow
│   └── 1.4.8 Eval set + accuracy runs
├── 1.5 Frontend (M5)
│   ├── 1.5.1 App shell, routing, auth screens
│   ├── 1.5.2 Chat UI (streaming, sources, feedback)
│   ├── 1.5.3 Eligibility wizard + results
│   ├── 1.5.4 Document upload & analysis UI
│   ├── 1.5.5 Voice interface
│   ├── 1.5.6 Form-fill flow + PDF preview
│   ├── 1.5.7 Notifications UI
│   └── 1.5.8 Officer dashboard
├── 1.6 Integration (M6)
│   ├── 1.6.1 E2E journey wiring
│   ├── 1.6.2 Deployment (Vercel, Render, Docker)
│   └── 1.6.3 Monitoring (Sentry, Prometheus, Grafana)
├── 1.7 Testing (M7)
│   ├── 1.7.1 Unit + API tests
│   ├── 1.7.2 E2E scenarios
│   ├── 1.7.3 Accuracy & performance validation
│   ├── 1.7.4 Security & privacy pass
│   └── 1.7.5 Bug bash
└── 1.8 Submission (M8)
    ├── 1.8.1 Pitch deck
    ├── 1.8.2 Demo video
    ├── 1.8.3 README & docs
    └── 1.8.4 Submission & rehearsal
```

---

## 5. Gantt Chart

```mermaid
gantt
    title JanMitra AI — 14-Day Hackathon Gantt
    dateFormat YYYY-MM-DD
    axisFormat %b %d
    todayMarker off

    section M1 Planning
    PRD & scope                :done, t1, 2026-08-21, 2d
    Architecture & agents      :done, t2, 2026-08-21, 2d
    Tech spikes                :done, t3, 2026-08-21, 2d
    Repo & CI scaffold         :done, t4, 2026-08-22, 1d

    section M2 UI/UX
    Design system              :t5, 2026-08-22, 1d
    Hi-fi screens & prototype  :t6, 2026-08-23, 2d

    section M3 Backend
    Models & migrations        :t7, 2026-08-25, 2d
    Auth & RBAC                :t8, 2026-08-25, 1d
    Core APIs + Redis          :t9, 2026-08-26, 2d
    Seed data                  :t10, 2026-08-27, 1d

    section M4 AI Core
    Knowledge pipeline         :t11, 2026-08-25, 2d
    RAG chat                   :t12, 2026-08-26, 3d
    Eligibility engine         :t13, 2026-08-28, 2d
    Document analyzer (OCR)    :t14, 2026-08-28, 2d
    Voice (STT/TTS)            :t15, 2026-08-29, 2d
    Translation & form-fill    :t16, 2026-08-30, 2d

    section M5 Frontend
    App shell & auth UI        :t17, 2026-08-27, 1d
    Chat UI                    :t18, 2026-08-28, 2d
    Citizen screens            :t19, 2026-08-29, 2d
    Officer dashboard          :t20, 2026-08-31, 1d

    section M6 Integration
    E2E wiring & deploy        :t21, 2026-09-01, 2d
    Monitoring                 :t22, 2026-09-01, 1d

    section M7 Testing
    Tests & accuracy runs      :t23, 2026-09-02, 2d
    Security & bug bash        :t24, 2026-09-03, 1d

    section M8 Submission
    Deck, video, submission    :crit, t25, 2026-09-02, 2d

    section Milestones
    M1 Planning done           :milestone, m1, 2026-08-22, 0d
    M2 UI/UX done              :milestone, m2, 2026-08-24, 0d
    M3 Backend done            :milestone, m3, 2026-08-28, 0d
    M4 AI Core done            :milestone, m4, 2026-08-31, 0d
    M5 Frontend done           :milestone, m5, 2026-08-31, 0d
    M6 Integration done        :milestone, m6, 2026-09-02, 0d
    M7 Testing done            :milestone, m7, 2026-09-03, 0d
    M8 Submitted               :milestone, m8, 2026-09-03, 0d
```

---

## 6. Risk Matrix

Probability and Impact scored 1 (Low) – 5 (High). Score = P × I.

| ID | Risk | P | I | Score | Level | Mitigation | Owner | Trigger/Contingency |
|---|---|---|---|---|---|---|---|---|
| R1 | LLM hallucination of scheme facts | 4 | 5 | 20 | **Critical** | Strict RAG grounding + source citation; rule engine for flagship schemes; low-confidence fallback | AI Lead | Eval accuracy < 80% → cut S-priority FRs, focus prompt tuning |
| R2 | Scope creep / 9 modules not done | 4 | 4 | 16 | **High** | MoSCoW; M-only demo path; daily scope check at standup | TL | Sprint slip > 1 day → drop C/S items formally |
| R3 | OCR fails on poor scans / Indic | 4 | 3 | 12 | High | Preprocessing; Google Vision fallback; manual entry path | AI Lead | Accuracy < 70% → manual-entry fallback UI |
| R4 | Speech accuracy (dialects) | 3 | 4 | 12 | High | Language hinting; transcript confirmation; text fallback | AI Lead | Fail rate > 30% → demo voice in best-supported languages only |
| R5 | Stale/broken government data | 3 | 4 | 12 | High | Curated 50-scheme seed corpus; version metadata | PM | Curate manually; cite sources in UI |
| R6 | Privacy breach of identity docs | 3 | 5 | 15 | **High** | Encryption, masking, access control, consent, no PII in logs | BE Lead | Any incident → incident review before demo |
| R7 | AI API cost overrun | 3 | 3 | 9 | Medium | Redis caching, token budgets, free tiers, fallback models | BE Lead | Budget alert → reduce eval runs, cache demos |
| R8 | Team capacity / illness | 3 | 4 | 12 | High | WBS ownership, pairing, 20% buffer in Sprint 3 | TL | Loss of member → drop to M-only scope |
| R9 | Deploy failure near deadline | 3 | 4 | 12 | High | Deploy from Day 4; Docker parity; staging = prod config | BE Lead | Staging broken → local demo + recorded video |
| R10 | Indic embedding retrieval quality | 3 | 3 | 9 | Medium | Multilingual models; hybrid keyword retrieval | AI Lead | Poor recall → translated FAQ + keyword-first |
| R11 | Demo latency/failure on stage | 2 | 4 | 8 | Medium | Cached demo path, pre-warmed models, backup video | TL | Live fail → play video, narrate |
| R12 | Key-person dependency | 3 | 3 | 9 | Medium | Pairing rotation, documented architecture | TL | Doc all agent code in README |
| R13 | Voice latency too high | 2 | 3 | 6 | Medium | Smaller Whisper model, streaming TTS | AI Lead | > 10s → text-first demo with voice clip |
| R14 | Integration hell (FE↔BE↔AI) | 3 | 4 | 12 | High | Contract-first OpenAPI; integration day early in Sprint 2 | BE Lead | Contract drift → freeze API on Day 8 |

### Risk Heat Map (Probability × Impact)

| | **Impact 1 (Low)** | **Impact 2** | **Impact 3 (Medium)** | **Impact 4 (High)** | **Impact 5 (Critical)** |
|---|---|---|---|---|---|
| **P 5 (Very High)** | — | — | — | — | — |
| **P 4 (High)** | — | — | R3 | R2 | **R1** |
| **P 3 (Medium)** | — | — | R7, R10, R12 | R4, R5, R6, R8, R9, R14 | — |
| **P 2 (Low)** | — | — | R13 | R11 | — |
| **P 1 (Very Low)** | — | — | — | — | — |

**Action rule:** Score ≥ 12 → active mitigation with named owner, reviewed every 2 days. Score 8–11 → monitored. Score < 8 → accepted.

---

## 7. Resource Allocation

### 7.1 Team Composition (4 members)

| Role | Member | Focus Areas | Primary Deliverables |
|---|---|---|---|
| **Tech Lead / Product Manager (TL/PM)** | Member A | Scope, PRD, coordination, pitch, officer dashboard, demos | PRD, sprint plans, deck, video, submission |
| **AI/ML Engineer (AI Lead)** | Member B | RAG pipeline, agents, eligibility engine, Whisper, translation, evals | Knowledge base, chat brain, eligibility rules, voice |
| **Backend Engineer (BE Lead)** | Member C | FastAPI, DB, auth, APIs, Redis, deployment, monitoring, security | APIs, schema, deployment, Sentry/Prometheus |
| **Frontend Engineer (FE Lead)** | Member D | Next.js UI, design system, accessibility, voice UI, dashboard UI | All citizen screens, dashboard, responsive/a11y pass |

*If team of 2:* TL/PM merges into FE; AI Lead merges into BE. Drop FR-7.4+, FR-8.3+, all S/C voice extras.
*If team of 5:* add a second AI engineer (document analyzer + OCR specialization) to parallelize M4.

### 7.2 Allocation by Milestone (person-day effort, per member)

| Milestone | TL/PM (A) | AI Lead (B) | BE Lead (C) | FE Lead (D) |
|---|---|---|---|---|
| M1 Planning | 1.5 | 1 | 1 | 0.5 |
| M2 UI/UX | 0.5 | — | — | 1.5 |
| M3 Backend | 0.25 | 0.5 | 2.5 | — |
| M4 AI Core | 0.5 | 4 | 1 | — |
| M5 Frontend | 0.25 | — | 0.5 | 3.5 |
| M6 Integration | 0.5 | 0.5 | 1.5 | 1.5 |
| M7 Testing | 1 | 1 | 1 | 1 |
| M8 Submission | 2 | 0.25 | 0.25 | 0.5 |
| **Total (of 14)** | **6.5** | **7.25** | **7.75** | **8.5** |

*(Remaining capacity is deliberate buffer for bug fixes, pairing on blockers, and demo rehearsal.)*

### 7.3 Ownership Matrix (RACI, condensed)

| Workstream | A (TL/PM) | B (AI) | C (BE) | D (FE) |
|---|---|---|---|---|
| PRD / scope / risks | **R** | C | C | C |
| Knowledge base + RAG | C | **R** | C | I |
| Eligibility engine | C | **R** | C | I |
| Document analyzer / OCR | I | **R** | C | I |
| Voice + translation | I | **R** | C | C |
| APIs, DB, auth, deploy | C | C | **R** | I |
| Citizen UI / design system | C | I | C | **R** |
| Officer dashboard | C | I | C | **R** |
| Monitoring / security | I | C | **R** | I |
| Testing / evals | C | **R** | R | R |
| Deck, video, submission | **R** | C | C | C |

*R = Responsible, A accountable (implicit via Lead roles), C = Consulted, I = Informed.*

### 7.4 Tooling & Environments

| Need | Tool |
|---|---|
| Board / backlog | GitHub Projects |
| Code / reviews | GitHub (feature branches, ≥1 approval) |
| Design | Figma |
| Comms | Discord + WhatsApp |
| CI/CD | GitHub Actions |
| Environments | Local (Docker Compose) → Staging (Render) → Prod (Vercel + Render) |
| Secrets | GitHub Environments / Render env vars (never committed) |

---

## 8. Definition of Done & Quality Gates

### Quality Gates per Milestone

| Gate | Criteria |
|---|---|
| M1 exit | Spikes green; PRD approved; schema reviewed |
| M2 exit | Prototype covers all M-priority screens |
| M3 exit | All core APIs return correct data via OpenAPI test; auth blocks unauthorized roles |
| M4 exit | Eval accuracy ≥ 85%; voice round-trip works in ≥1 Indic language; OCR extracts Aadhaar/PAN fields |
| M5 exit | All M screens render real data on staging; Lighthouse a11y ≥ 90 |
| M6 exit | Full PRD §7.2 journey succeeds on public URL; zero Sentry criticals |
| M7 exit | Unit tests pass; no critical/high bugs open; latency targets met or accepted |
| M8 exit | Submitted; backup video recorded |

### Shared Definition of Done (every story)

1. Code merged via reviewed PR to `main`.
2. Deployed to staging automatically.
3. Acceptance criteria verified by a non-owner.
4. No new errors in Sentry; metrics emit where applicable.
5. FR ID marked Done on the board.

### Escalation Path

Blocker > 4 hours → raise in standup channel → pair-solve within same day → if unresolved, TL re-scopes (drop S/C, protect M).

---

*End of Project Management Plan — JanMitra AI v1.0*
