# 🇮🇳 JanMitra AI

<!-- TODO: replace with real banner (1280x640 recommended) -->
![JanMitra AI Banner](docs/assets/banner-placeholder.png)

> ### Your AI Companion for Government Services
> *Making Government Services Accessible, Intelligent & Inclusive for Every Citizen*

[![Status](https://img.shields.io/badge/Status-Hackathon%20MVP-orange)]()
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![Next.js](https://img.shields.io/badge/Next.js-15-black?logo=next.js)](https://nextjs.org)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react)](https://react.dev)
[![FastAPI](https://img.shields.io/badge/FastAPI-Python%203.12-009688?logo=fastapi)](https://fastapi.tiangolo.com)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-pgvector-4169E1?logo=postgresql)](https://github.com/pgvector/pgvector)
[![CI](https://github.com/YOUR_ORG/JanMitra-AI/actions/workflows/ci.yml/badge.svg)](https://github.com/YOUR_ORG/JanMitra-AI/actions)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)]()

---

## 📌 The Problem

India runs **1,500+ government schemes** — but the citizens who need them most face three walls:

- 🤷 **Discovery gap** — Citizens don't know which schemes they qualify for (PM Kisan, PMAY, Ayushman Bharat, Mudra Loans…).
- 🌀 **Confusing portals** — Government websites are hard to navigate, inconsistent, and often down.
- 🗣️ **Language exclusion** — Poor regional language support locks out millions whose first language is Hindi, Tamil, Bengali, Marathi, Telugu and more.

## ✨ The Solution

**JanMitra AI** is an AI-powered Digital Public Infrastructure (DPI) assistant. A farmer can simply ask:

> *"I'm a farmer from Uttar Pradesh. Which schemes can I apply for?"*
> *"Explain PMAY in Hindi."*

### 🧩 Modules

| | Feature | Description |
|---|---|---|
| 💬 | **RAG AI Chat Assistant** | Ask anything about schemes; answers grounded in official documents |
| 🎯 | **Smart Eligibility Engine** | Personalized recommendations → PM Kisan, PMAY, Ayushman Bharat, Mudra Loan |
| 📄 | **AI Document Analyzer** | OCR extraction from Aadhaar, PAN, income & caste certificates |
| 🎤 | **Voice Assistant** | Hands-free interaction in **10 Indic languages** |
| 🌐 | **Translation** | Instant scheme-content translation across Indic languages |
| 📝 | **Form-Filling Assistant** | Auto-fill application forms from your profile & documents |
| 📊 | **Officer Analytics Dashboard** | Government officers get district/scheme-level insights |
| 🔔 | **Notification Center** | Deadline & scheme-update alerts |
| 📚 | **AI Knowledge Base** | Government PDFs → OCR → embeddings → vector database |
| 🤖 | **Multi-Agent AI** | Specialized agents (eligibility, documents, language) orchestrated together |

## 📸 Demo

<!-- TODO: add screenshots -->
| Landing Page | AI Chat (Hindi) | Eligibility Engine | Officer Dashboard |
|:---:|:---:|:---:|:---:|
| ![Landing](docs/assets/screenshot-landing.png) | ![Chat](docs/assets/screenshot-chat.png) | ![Eligibility](docs/assets/screenshot-eligibility.png) | ![Dashboard](docs/assets/screenshot-dashboard.png) |

## 🏗️ Architecture

```mermaid
flowchart TB
    subgraph Client
        UI[Next.js 15 Frontend<br/>React 19 · Tailwind · shadcn/ui]
    end

    subgraph Backend[FastAPI Backend]
        API[REST API + JWT Auth]
        ELIG[Eligibility Engine]
        NOTIF[Notification Center]
        ANALYTICS[Officer Analytics]
    end

    subgraph AIEngine[AI Engine · Multi-Agent]
        RAG[RAG Pipeline<br/>LangChain + Gemini 2.5]
        OCR[Document OCR<br/>Tesseract / Google Vision]
        VOICE[Whisper STT + Indic TTS]
        TRANS[Translation Agent]
    end

    subgraph Data
        PG[(PostgreSQL + pgvector)]
        REDIS[(Redis Cache)]
        FAISS[(FAISS Index)]
    end

    UI --> API
    API --> RAG
    API --> ELIG
    API --> OCR
    RAG --> PG
    RAG --> FAISS
    RAG --> REDIS
    VOICE --> RAG
    ELIG --> PG
    ANALYTICS --> PG
```

## 🛠️ Tech Stack

| Layer | Technologies |
|---|---|
| **Frontend** | Next.js 15, React 19, TypeScript, Tailwind CSS, shadcn/ui, Framer Motion |
| **Backend** | FastAPI, Python 3.12, SQLAlchemy, JWT (OAuth2) |
| **AI / ML** | LangChain, Google Gemini 2.5, Sentence Transformers, FAISS, Whisper |
| **OCR** | Tesseract, Google Vision API |
| **Databases** | PostgreSQL + pgvector, Redis |
| **DevOps** | Docker, Docker Compose, GitHub Actions, Vercel (frontend), Render (backend) |

## 🚀 Quick Start

### Option A — Docker (recommended)

```bash
git clone https://github.com/YOUR_ORG/JanMitra-AI.git
cd JanMitra-AI
docker compose up --build
docker compose exec backend python scripts/seed.py   # demo users + 26 schemes
```

- Frontend: http://localhost:3000
- Backend API: http://localhost:8000/docs

### Option B — Local development (zero-config: SQLite + offline AI fallbacks)

```bash
git clone https://github.com/YOUR_ORG/JanMitra-AI.git
cd JanMitra-AI

# 1. Backend (from the repo root — PYTHONPATH exposes the ai_engine package)
pip install -r backend/requirements.txt
PYTHONPATH=ai-engine python -m uvicorn backend.app.main:app --reload --port 8000
# Windows PowerShell:  $env:PYTHONPATH="ai-engine"; python -m uvicorn backend.app.main:app --reload --port 8000

# 2. Frontend (new terminal)
cd frontend && npm install && npm run dev
```

Or on Windows just double-launch everything: `scripts\dev.bat` (Git Bash/macOS/Linux: `bash scripts/dev.sh seed`).

**Demo accounts** (created by auto-seed / `python scripts/seed.py`, OTP is `123456`):

| Role | Email | Password |
|---|---|---|
| Citizen (farmer profile) | `demo@janmitra.ai` | `Demo@123` |
| Admin | `admin@janmitra.ai` | `Admin@123` |
| Officer | `officer@janmitra.ai` | `Officer@123` |

Everything works with **no API keys**: the AI layer falls back to a deterministic
mock LLM over retrieved context, a zero-dependency hashing embedder, demo OCR for
the sample documents, and an offline dictionary translator. Add `GEMINI_API_KEY`
or `OPENAI_API_KEY` (see `ai-engine/.env.example`) to switch to real models.

## 🔐 Environment Variables

| Variable | Description | Used By |
|---|---|---|
| `DATABASE_URL` | SQLite (dev default) or PostgreSQL connection string | Backend |
| `REDIS_URL` | Redis connection string | Backend, AI Engine |
| `GEMINI_API_KEY` | Google Gemini 2.5 API key | AI Engine |
| `GOOGLE_VISION_KEY` | Google Vision OCR credentials | AI Engine |
| `SECRET_KEY` | JWT signing secret | Backend |
| `NEXT_PUBLIC_API_URL` | Backend base URL | Frontend |
| `Tesseract_CMD` | Optional Tesseract binary path | AI Engine |

## 📚 API Documentation

Full REST API reference: [`docs/06_API_Documentation.md`](docs/06_API_Documentation.md). Interactive Swagger docs are auto-served at `/docs` when the backend is running.

## 📁 Project Structure

```
JanMitra-AI/
├── frontend/        # Next.js 15 app (React 19, Tailwind, shadcn/ui)
├── backend/         # FastAPI service (auth, eligibility, notifications)
├── ai-engine/       # RAG pipeline, OCR, voice, translation agents
├── vector-db/       # FAISS index + pgvector schema & tooling
├── database/        # SQL migrations & seed data
├── docs/            # Project documentation
├── deployment/      # Vercel / Render configs & guides
├── docker/          # Dockerfiles & docker-compose
├── tests/           # Unit, integration & e2e tests
├── datasets/        # Scheme PDFs, OCR corpora, eval sets
├── scripts/         # Setup, ingestion & utility scripts
└── README.md
```

Detailed annotated structure: [`docs/20_Folder_Structure.md`](docs/20_Folder_Structure.md)

## 🗺️ Roadmap

- [x] Core RAG chat + knowledge base ingestion
- [x] Eligibility engine (PM Kisan, PMAY, Ayushman Bharat, Mudra)
- [x] Document OCR + voice assistant (10 Indic languages)
- [x] Officer analytics dashboard
- [ ] WhatsApp / IVR channel for feature phones
- [ ] Official API integrations (PM Kisan DBT, DigiLocker)
- [ ] State-level localization rollout (all 22 scheduled languages)
- [ ] Offline-first PWA for low-connectivity districts

## 👥 Team

| Member | Role |
|---|---|
| Team Member 1 | Full-stack & AI lead |
| Team Member 2 | Backend & data |
| Team Member 3 | Frontend & design |
| Team Member 4 | AI/NLP & evaluation |
| Team Member 5 | QA & DevOps |

*Built at a hackathon by a team of 2–5 in 10–14 days.*

## 📄 License

Released under the [MIT License](LICENSE).
