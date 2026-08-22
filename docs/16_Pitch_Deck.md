# JanMitra AI — 18-Slide Pitch Deck Outline

> Companion to `docs/16_Pitch_Deck.md`. Each section below is one slide: title, on-slide content, and speaker notes. Total delivery time: ~7 minutes (10 with demo).

---

## Slide 1 — Title

**JanMitra AI — Your AI Companion for Government Services**

- Tagline: *Making Government Services Accessible, Intelligent & Inclusive for Every Citizen*
- Team name, members, hackathon name & date
- Logo + India/DPI-themed hero visual

**Speaker notes:** "Namaste. We are Team X, and over the last two weeks we built JanMitra AI — an AI companion that helps every Indian citizen discover, understand, and apply for the government schemes they are entitled to."

---

## Slide 2 — The Problem

- 1,500+ government schemes exist — most citizens can name fewer than 5
- Citizens don't know **what they qualify for**
- Government portals are confusing, fragmented, English-first
- Result: benefits fail to reach the people they were designed for

**Speaker notes:** "India has built one of the world's largest welfare states. But the delivery layer is broken: the average farmer, student, or daily-wage worker has no realistic way to discover what they're entitled to."

---

## Slide 3 — Problem Scale (Stats)

- 1,500+ central & state schemes (Govt. of India scheme directories)
- 22 scheduled languages; most scheme content is English/Hindi only
- Crores of eligible beneficiaries un-enrolled (e.g., PM-Kisan exclusion gaps reported in audits)
- Citizens rely on middlemen and CSC agents — paying for free information

**Speaker notes:** "This is not a niche problem. Every exclusion is a family that loses income, insurance, or housing. And the current workaround is paying touts for information that should be free."

---

## Slide 4 — Our Solution

**JanMitra AI** — one conversational interface for all government services:

- Ask in plain language (or by voice, in 10 Indic languages)
- Get **eligible schemes matched to your profile** — instantly
- Understand any scheme explained simply, in your language
- Upload documents once; we read them (OCR) and fill forms for you

**Speaker notes:** "Our farmer from Uttar Pradesh just asks: 'Which schemes can I apply for?' — and JanMitra does the rest. No portals, no forms archaeology, no middlemen."

---

## Slide 5 — Live Demo Flow

- Landing → Register → Ask in Hindi → Eligibility results → Upload Aadhaar → OCR → Voice → Dashboard
- 90-second screen recording (backup) cued and ready

**Speaker notes:** "Let me show you in 90 seconds." (Run the demo or play recording; narrate the same beats as `docs/17_Demo_Script.md`.)

---

## Slide 6 — Product Tour (Modules)

- 💬 RAG Chat Assistant — grounded answers with sources
- 🎯 Eligibility Engine — PM Kisan, PMAY, Ayushman Bharat, Mudra
- 📄 Document Analyzer — Aadhaar/PAN/income/caste OCR
- 🎤 Voice Assistant + 🌐 Translation — 10 Indic languages
- 📝 Form-Filling Assistant
- 📊 Officer Analytics Dashboard · 🔔 Notification Center

**Speaker notes:** "Six citizen-facing modules and one government-facing module. Each solves one step of the citizen journey: discover → understand → verify → apply → track."

---

## Slide 7 — How It Works (Architecture)

- Simple diagram: Frontend (Next.js 15) → FastAPI backend → AI Engine (multi-agent: RAG, eligibility, OCR, voice) → PostgreSQL + pgvector / Redis / FAISS
- Emphasize: fully containerized, deployable on Vercel + Render

**Speaker notes:** "Clean separation: a React 19 frontend, a FastAPI service layer, and an AI engine built on LangChain and Gemini 2.5. Everything runs in Docker, so a state IT cell can deploy it on any cloud or MeghRaj."

---

## Slide 8 — AI Pipeline (RAG)

- Government PDFs → OCR → chunking → Sentence-Transformer embeddings → pgvector/FAISS
- Query → hybrid retrieval (BM25 + vector) → Gemini 2.5 grounded answer **with citations**
- Multi-agent router: eligibility agent, document agent, language agent

**Speaker notes:** "We don't hallucinate scheme rules. Every answer is retrieved from official scheme documents and cited. If the knowledge base doesn't contain the answer, the assistant says so."

---

## Slide 9 — Multilingual & Voice Inclusivity

- Voice in / voice out in **10 Indic languages** (Whisper STT, Indic TTS)
- Ask in Hindi, get a grounded Hindi answer — not a machine-translated English afterthought
- Designed for low literacy: speak, don't type

**Speaker notes:** "Inclusivity isn't a feature for us, it's the product. A citizen who cannot read Hindi or English can still speak to JanMitra and hear the answer back."

---

## Slide 10 — For Government: Officer Dashboard & Impact

- Scheme-level funnel: discovered → checked eligibility → applied
- District/demographic heatmaps of demand
- Shows where exclusion is happening — data-driven policy feedback

**Speaker notes:** "The government side is our wedge: officers currently fly blind on why enrollment stalls. JanMitra shows them the funnel drop-offs per district, per scheme, in real time."

---

## Slide 11 — Competitive Landscape

| | UMANG | DigiLocker | MyGov | **JanMitra AI** |
|---|---|---|---|---|
| Scheme discovery | Directory only | — | News | **AI eligibility match** |
| Personalization | ✗ | ✗ | ✗ | ✓ profile-based |
| Regional languages | Limited | Limited | Partial | **10, voice-first** |
| Document AI | ✗ | Storage only | ✗ | **OCR + auto-fill** |
| Grounded Q&A | ✗ | ✗ | ✗ | **RAG with citations** |

**Speaker notes:** "UMANG is a launcher, DigiLocker is a locker, MyGov is a forum. None of them tells a citizen what they qualify for. We complement them — and can plug into both via APIs."

---

## Slide 12 — What Makes Us Unique

1. **Eligibility-first AI** — not search, but "what am I entitled to?"
2. **Grounded, cited answers** — RAG over official documents, no hallucination
3. **Voice-native Indic experience** — built for the last mile
4. **Document AI** — OCR of Aadhaar/PAN/certs → auto form-fill
5. **Two-sided** — citizens AND officers on one DPI layer

**Speaker notes:** "Others digitize paperwork. We digitize understanding."

---

## Slide 13 — Business Model

- **B2G SaaS**: state-government licensing (per-state, per-year)
- Tiered pricing: citizen volume + officer seats + analytics module
- Integration contracts: UMANG / DigiLocker / state portals
- Citizen access always **free**

**Speaker notes:** "Citizens never pay — that's non-negotiable. Revenue comes from state IT departments licensing JanMitra as their citizen-assistance and analytics layer."

---

## Slide 14 — Market Size

- **TAM**: 140 crore Indians; every household touches 5+ schemes
- **SAM**: state e-governance / DPI budgets (NeGD, state IT cells, CSC network)
- **SOM (3 yr)**: 3–5 state deployments
- Global tailwind: DPI exports (India Stack) to Global South

**Speaker notes:** "The paying customer is concentrated — roughly 36 states/UTs and a handful of central portals — which makes a B2G sales motion tractable for a small team."

---

## Slide 15 — Traction / Demo Results

- Working MVP in 14 days: all 9 modules live
- Knowledge base: 4 flagship schemes indexed end-to-end (PM-Kisan, PMAY, Ayushman Bharat, Mudra)
- Illustrative evaluation numbers (see `docs/18_Research_Paper.md`): high retrieval accuracy & answer faithfulness on internal eval set
- Demo feedback sessions with citizens/officers (if conducted)

**Speaker notes:** "This isn't a mockup. Every screen you'll see is running code with a live vector database behind it." *(Mark metrics as internal/illustrative until formally evaluated.)*

---

## Slide 16 — Roadmap & Future Scope

- **0–3 mo:** WhatsApp & IVR channel, 10 → 22 languages
- **3–6 mo:** official API integrations (DigiLocker pull, PM-Kisan DBT status)
- **6–12 mo:** 3–5 state pilots, offline-first PWA
- **12 mo+:** DPI export to Global South; open-source the knowledge-base tooling

**Speaker notes:** "We deliberately shipped the hard AI core first. Channels and integrations are now additive, not foundational."

---

## Slide 17 — Team

- Member 1 — Full-stack & AI lead (architecture, RAG)
- Member 2 — Backend & data (FastAPI, pgvector)
- Member 3 — Frontend & design (Next.js, accessibility)
- Member 4 — AI/NLP & evaluation (Whisper, Indic NLP)
- Member 5 — QA & DevOps (Docker, CI/CD)

**Speaker notes:** "Two-week sprint, small team, every member shipped production code. We each own a layer end-to-end."

---

## Slide 18 — The Ask

- Pilot partnership: one state / one department to run a 90-day field pilot
- Mentors in e-governance procurement (GeM / NeGD pathways)
- Prize/incubation support to fund pilot infrastructure
- **Contact:** team email · repo · live demo link

**Speaker notes:** "We're not asking for users — citizens will come. We're asking for one government partner to let us prove impact at district scale. Thank you — Dhanyavaad."
