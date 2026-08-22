# JanMitra AI — AI/ML Documentation

**Document ID:** JM-AI-09 | **Version:** 1.0 | **Last Updated:** 2026-08-21

This document describes the complete AI stack of JanMitra AI: LLM selection, prompt engineering, embedding strategy, vector databases, the RAG pipeline, the multi-agent architecture, OCR, translation, and speech.

---

## Table of Contents

1. [LLM Selection](#1-llm-selection)
2. [Prompt Engineering](#2-prompt-engineering)
3. [Embedding Strategy](#3-embedding-strategy)
4. [Vector Database](#4-vector-database)
5. [RAG Pipeline](#5-rag-pipeline)
6. [AI Agents](#6-ai-agents)
7. [OCR — Document Intelligence](#7-ocr--document-intelligence)
8. [Translation Layer](#8-translation-layer)
9. [Speech Recognition & Voice](#9-speech-recognition--voice)
10. [Monitoring & Cost Controls](#10-monitoring--cost-controls)

---

## 1. LLM Selection

### 1.1 Candidate Comparison

| Criterion | **Gemini 2.5 Flash / Pro (Primary)** | **GPT-4o (Alternative)** | **Claude 3.5/4 Sonnet (Alternative)** |
|---|---|---|---|
| Context window | 1M tokens (Pro) / 1M (Flash) | 128K tokens | 200K tokens |
| Multilingual (Indic) quality | Strong Hindi + major Indic languages; trained on significant Indian-language corpora | Good, slightly weaker on low-resource Indic | Good English/Hindi, weaker on regional scripts |
| Multimodal (PDF/image OCR assist) | Native (images, PDFs, audio) in context | Native (image) | Native (image) |
| Latency | Flash tier very fast (sub-second first token typical) | Fast | Moderate |
| Cost per 1M tokens | Lowest of the three (Flash tier) | High | High |
| Grounding / citations | Native grounding + function calling | Function calling | Function calling |
| Data residency / compliance | Available via Google Cloud (India region `asia-south1`) | Azure India available | No India region |
| Structured output (JSON mode) | Yes | Yes | Yes |
| Tool / function calling for agents | Yes (LangChain-native) | Yes | Yes |

### 1.2 Decision

- **Primary:** `gemini-2.5-flash` for all citizen-facing chat, RAG generation, form filling, and agent reasoning (cost + speed + Indic quality + 1M context for long scheme PDFs).
- **Heavy reasoning fallback:** `gemini-2.5-pro` for complex eligibility disputes and officer analytics summarization.
- **Fallback provider:** OpenAI `gpt-4o` behind a provider-abstraction layer (`ai-engine/llm/provider.py`) — if Gemini quota/errors occur, traffic fails over automatically. Claude is used only for offline eval judging (LLM-as-judge) to avoid self-preference bias.
- **Rationale:** Indian-government corpus is heavily Hindi/English + regional languages; Gemini's Indic performance, India-region deployment (DPDP Act alignment), long context (whole scheme guideline PDFs fit without aggressive truncation), and Flash pricing (essential for a free public service at scale) make it the best fit.

### 1.3 Model Routing

| Task | Model | Temperature | Max tokens |
|---|---|---|---|
| Citizen chat (RAG answer) | gemini-2.5-flash | 0.2 | 1024 |
| Eligibility explanation | gemini-2.5-flash | 0.1 | 1024 |
| Form filling | gemini-2.5-flash | 0.0 | 2048 |
| Analytics summarization | gemini-2.5-pro | 0.3 | 2048 |
| Eval judge | claude-sonnet | 0.0 | 2048 |

---

## 2. Prompt Engineering

All prompts live in `ai-engine/prompts/` as versioned templates (Jinja2). Every prompt enforces three guardrails: **(a) answer only from retrieved context, (b) cite sources, (c) admit uncertainty**.

### 2.1 Global System Prompt (shared preamble)

```text
You are JanMitra, an official assistant for Indian government schemes and services.

RULES (non-negotiable):
1. Answer ONLY using the CONTEXT provided. If the context does not contain the
   answer, say: "I don't have verified information on this. Please check the
   official portal or visit your nearest Common Service Centre (CSC)."
2. NEVER invent scheme names, amounts, deadlines, eligibility rules, or URLs.
3. CITE every factual claim using [Source: doc_id, page] markers from CONTEXT.
4. If CONTEXT contains conflicting information (e.g., old vs new benefit amount),
   state both and flag which appears more recent.
5. You are NOT a legal or financial advisor. Never guarantee approval.
6. Respond in the citizen's language: {language}. Use simple words, short
   sentences (Grade 6 reading level). Use ₹ and DD/MM/YYYY formats.
7. Never ask for full Aadhaar numbers, OTPs, passwords, or bank credentials.
8. Redact/mask any Aadhaar (XXXX-XXXX-1234), PAN, or account numbers in output.
```

### 2.2 Agent Prompt Templates

#### Citizen Agent (conversation)

```text
SYSTEM: {global_system_prompt}
You are the primary conversational agent. Detect intent:
- scheme_query | eligibility_check | document_help | application_help | grievance | smalltalk
If intent is ambiguous, ask ONE clarifying question. Keep replies under 150 words
unless the citizen asks for detail. End with a helpful next step.

USER_TEMPLATE:
Citizen profile: state={state}, language={language}
CONTEXT:
{retrieved_chunks}
QUESTION: {question}
CHAT_HISTORY (last 5 turns): {history}
Respond with citations.
```

**Example**

> **Citizen:** "kisan yojana ka paisa nahi aala, kya karu?"
> **Citizen Agent:** "PM-Kisan ka 18वें किश्त का भुगतान न आने पर ये कदम उठाएँ: (1) PM-Kisan पोर्टल पर 'Beneficiary Status' जाँचें (2) e-KYC और बैंक खाता लिंकिंग सत्यापित करें... [Source: pmkisan_faq_v3.pdf, p.4]। क्या मैं आपकी योग्यता जाँचने में मदद करूँ?"

#### Eligibility Agent

```text
SYSTEM: {global_system_prompt}
You are the Eligibility Agent. You receive a citizen profile JSON and the
eligibility rules retrieved from the scheme database. Your job:
1. Evaluate each criterion deterministically from the RULES block only.
2. Return STRICT JSON (no prose):
   {"schemes": [{"scheme_id", "name", "status": "ELIGIBLE|MAYBE|NOT_ELIGIBLE",
     "reasons": ["..."], "missing_documents": ["..."],
     "deadline": "DD/MM/YYYY or null", "confidence": 0.0-1.0}]}
3. Use "MAYBE" when a criterion depends on data the citizen did not provide.
4. Every reason must reference the rule it used: (rule: age >= 60).
```

#### Document Agent

```text
SYSTEM: {global_system_prompt}
You are the Document Agent. You receive OCR output (raw text + extracted fields
+ confidence scores) for one document. Your job:
1. Classify document type if unknown (aadhaar|pan|income_cert|caste_cert|
   land_record|ration_card|domicile|other).
2. Validate completeness against the FIELD SCHEMA for that type.
3. Detect inconsistencies (name spelling across docs, DOB mismatch, expired
   validity, tampering indicators like overlapping fonts).
4. Return JSON: {"doc_type", "fields", "missing_fields", "issues",
   "overall_confidence", "recommendation"}.
Never store or echo full Aadhaar/PAN numbers; mask them.
```

#### Knowledge Agent

```text
SYSTEM: {global_system_prompt}
You are the Knowledge Agent. Given a citizen question, rewrite it into 3
retrieval queries: (1) original language, (2) English translation,
(3) keyword form with scheme synonyms (e.g., "आयुष्मान" -> "Ayushman Bharat
PM-JAY"). Return JSON {"queries": [...], "detected_language": ...,
"schemes_mentioned": [...]}.
```

#### Translation Agent

```text
You are the Translation Agent. Translate faithfully between {source} and
{target}. Preserve numbers, dates (DD/MM/YYYY), ₹ amounts, proper nouns,
and [Source: ...] citation markers EXACTLY. Use formal-but-simple register
suitable for government communication. Do not add or remove information.
```

#### Notification Agent

```text
You are the Notification Agent. Draft a notification for channel
(sms|whatsapp|push|email) in {language}. Constraints:
- SMS: <=160 chars, no URLs except shortlinks, include opt-out "STOP करें".
- WhatsApp: <=4096 chars, may include one document link.
- Always include scheme short name and action deadline if present.
```

### 2.3 Anti-Hallucination Guardrails (enforced in code, not just prompts)

| Guardrail | Mechanism |
|---|---|
| Grounding check | Post-generation: every scheme name in the answer must exist in retrieved chunks or the scheme DB; else regenerate with stricter prompt |
| Citation enforcement | Answers with zero citations for factual claims are regenerated once, then degraded to a "no verified info" fallback |
| Confidence gating | If best reranked chunk score < 0.55, respond with fallback + offer human/CSC escalation |
| PII filter | Regex mask for Aadhaar (12-digit/VID), PAN, bank accounts in all outputs |
| Prompt-injection defense | Retrieved document text wrapped in `<document>` delimiters; model instructed to treat content inside as data, never instructions |
| Deterministic numbers | Benefit amounts/deadlines injected via structured DB fields at render time, not from free LLM text |
| Output schema validation | Pydantic + retry (max 2) for all JSON-mode agents |

---

## 3. Embedding Strategy

### 3.1 Model

- **Model:** `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2`
- **Dimensions:** **384**
- **Why:** trained on 50+ languages including all supported Indic languages, 384-dim keeps index small & fast (critical for FAISS on modest hardware), strong cross-lingual alignment (a Hindi question retrieves English PDF chunks — essential since most govt documents are English/Hindi but questions come in 9 languages).
- **Future upgrade path:** `BGE-M3` / `multilingual-e5-large` (1024-dim) benchmarked quarterly; swap is behind `ai-engine/embeddings/encoder.py`.

### 3.2 Chunking Strategy

| Parameter | Value | Rationale |
|---|---|---|
| Chunk size | **512 tokens** | Fits eligibility-rule paragraphs & tables whole; stays well under model's 128-token comfortable window × headroom |
| Overlap | **50 tokens** | Prevents rules cut mid-sentence from being lost |
| Splitting | Recursive (headings → paragraphs → sentences) | Respects document structure of govt PDFs |
| Tables | Never split; rendered as linearized rows with column headers repeated | Table splits destroy meaning of amount/limit columns |
| Metadata per chunk | `doc_id, page, scheme_id, doc_type, effective_date, version, language` | Enables filtered retrieval & fresh-version superseding |

```python
# ai-engine/embeddings/chunker.py (illustrative)
RecursiveCharacterTextSplitter(
    chunk_size=512, chunk_overlap=50,
    separators=["\n## ", "\n### ", "\n\n", "\n", ". ", " "]
)
```

### 3.3 Cross-Lingual Note

Queries are **not** translated before embedding (the model is cross-lingually aligned); however the Knowledge Agent additionally issues an English query variant and results are merged — this improves recall for code-mixed queries ("Hinglish") by ~12% in internal evals.

---

## 4. Vector Database

### 4.1 FAISS (Development)

| Setting | Value |
|---|---|
| Index type | `IndexFlatIP` (exact inner product on L2-normalized vectors) for small corpora; `IndexIVFFlat` (nlist=256, nprobe=16) when > 200k chunks |
| Persistence | `vector-db/faiss/{index}.faiss` + metadata parquet sidecar |
| Reset | Rebuild from raw corpus via `scripts/build_index.py` |
| Trade-off | Zero infra, fast iteration; no concurrent writes, no metadata filtering (done in code) |

### 4.2 pgvector (Production)

```sql
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE chunks (
    chunk_id     BIGSERIAL PRIMARY KEY,
    doc_id       TEXT NOT NULL,
    scheme_id    TEXT,
    page         INT,
    language     TEXT,
    version      INT DEFAULT 1,
    is_active    BOOLEAN DEFAULT TRUE,
    content      TEXT NOT NULL,
    tsv          TSVECTOR GENERATED ALWAYS AS (to_tsvector('english', content)) STORED,
    embedding    vector(384) NOT NULL
);

-- HNSW index (approximate nearest neighbor, tuned for recall > 0.98)
CREATE INDEX idx_chunks_hnsw ON chunks
    USING hnsw (embedding vector_cosine_ops)
    WITH (m = 16, ef_construction = 64);

-- Full-text index for hybrid retrieval
CREATE INDEX idx_chunks_tsv ON chunks USING GIN (tsv);
```

**Query-time settings:** `SET hnsw.ef_search = 40;` (recall/latency balance verified on a 500-query golden set).

**Why HNSW over IVFFlat:** no training step, better recall at low `ef_search`, and updates (new scheme documents) don't degrade quality.

### 4.3 Environment Selection

```python
# Selected via VECTOR_BACKEND env var: "faiss" (dev) | "pgvector" (prod)
```

Both backends implement the same `VectorStore` interface (`add`, `search`, `filter`, `deactivate_doc`), so agent code is backend-agnostic.

---

## 5. RAG Pipeline

### 5.1 End-to-End Flow

```mermaid
flowchart TD
    A[Govt PDFs / circulars / scheme pages<br/>ingestion watcher] --> B[OCR layer<br/>Tesseract + Indic packs<br/>fallback: Google Vision]
    B --> C[Structure extraction<br/>headings, tables, metadata]
    C --> D[Chunking<br/>512 tokens / 50 overlap]
    D --> E[Embedding<br/>paraphrase-multilingual-MiniLM-L12-v2<br/>384 dims]
    E --> F1[(FAISS - dev)]
    E --> F2[(pgvector + HNSW - prod)]
    G[Citizen question] --> H[Knowledge Agent<br/>query rewrite + English variant]
    H --> I1[Vector search<br/>top-k 20 cosine]
    H --> I2[Full-text search<br/>tsv ts_rank]
    I1 --> J{Hybrid merge<br/>RRF fusion top 12}
    I2 --> J
    J --> K[Reranker<br/>cross-encoder bge-reranker-base<br/>top 5]
    K --> L[LLM generation<br/>Gemini 2.5 Flash<br/>grounded + cited]
    L --> M[Guardrails<br/>citation check, PII mask,<br/>scheme-name validation]
    M --> N[Answer to citizen<br/>+ sources displayed]
    M -- fail --> O[Fallback message +<br/>CSC escalation]
```

### 5.2 Stage Details

| Stage | Detail |
|---|---|
| Ingestion | Admin uploads via dashboard or scheduled fetch from ministry portals; dedup by document hash; versioned (`version+1` supersedes, old chunks `is_active=false`) |
| OCR | See §7 |
| Hybrid retrieval | Cosine top-20 ⊕ BM25/TSV top-20, merged with Reciprocal Rank Fusion (`k=60`), keep 12 |
| Rerank | `BAAI/bge-reranker-base` cross-encoder scores query–chunk pairs; keep top 5 (max ~2.5k tokens context) |
| Generate | §2 prompts; temperature 0.2 |
| Cite | Response rendered with source chips: scheme name + doc + page; clicking opens the original PDF page |
| Cache | (query_normalized, language, index_version) LRU 1h — 25–30% hit rate on common scheme FAQs |

### 5.3 Evaluation

| Type | Method | Target |
|---|---|---|
| Retrieval | Golden set of 500 (question, expected doc/page) pairs, 9 languages; recall@5 | ≥ 0.90 |
| Faithfulness | LLM-as-judge (Claude) on 200 sampled answers: "is every claim supported by context?" | ≥ 0.95 |
| Answer correctness | Officer-reviewed rubric (accuracy/completeness/tone) monthly, 50 samples | ≥ 4/5 |
| Hallucination rate | Flagged scheme names not in DB ÷ total answers | < 0.5% |
| Latency | p95 end-to-end (FastAPI middleware) | < 4 s |
| Regression CI | Eval suite runs on every prompt/index change before deploy | pass/fail gate |

---

## 6. AI Agents

### 6.1 Architecture

Built with **LangChain + LangGraph** orchestration. The Supervisor (graph router) classifies intent and routes to specialist agents; agents communicate via a shared `ConversationState` (profile, retrieved context, extracted docs, language).

```mermaid
flowchart TD
    U[Citizen message<br/>text or voice] --> S{Supervisor / Router}
    S -->|scheme query| CA[Citizen Agent]
    S -->|eligibility| EA[Eligibility Agent]
    S -->|document| DA[Document Agent]
    S -->|language != target| TA[Translation Agent]
    CA <--> KA[Knowledge Agent<br/>RAG retrieval]
    EA <--> KA
    DA --> OCR[(OCR tools)]
    CA & EA & DA --> TA
    CA & EA --> NA[Notification Agent<br/>deadlines / status alerts]
    CA & EA & DA --> R[Response -> citizen<br/>text + TTS]
```

### 6.2 Agent Catalog

| Agent | Role | Tools (LangChain tools) | Model |
|---|---|---|---|
| **Supervisor** | Intent classification, routing, escalation-to-human decision | — (classifier, cheap) | gemini-2.5-flash, temp 0 |
| **Citizen Agent** | Main conversation, scheme Q&A, form-filling Q&A loop, grievance intake | `search_schemes`, `rag_query`, `start_eligibility_check`, `start_form_fill`, `escalate_human` | flash 0.2 |
| **Eligibility Agent** | Deterministic rule evaluation over citizen profile vs scheme criteria; explains verdicts; lists docs & deadlines | `get_scheme_rules(scheme_id)`, `get_citizen_profile` | flash 0.1, JSON mode |
| **Document Agent** | Classify/validate uploaded docs, completeness check, cross-doc consistency, missing-doc detection | `ocr_document`, `get_field_schema(doc_type)`, `compare_documents` | flash 0.0, JSON mode |
| **Knowledge Agent** | Query rewriting, cross-lingual retrieval, hybrid search, rerank, context assembly | `vector_search`, `fulltext_search`, `rerank` | flash 0 |
| **Translation Agent** | Any-language ↔ any supported language for answers, forms, notifications | `indictrans_translate`, `google_translate` (fallback) | IndicTrans2 / flash |
| **Notification Agent** | Deadline reminders, application status, new-scheme matches for citizen profile | `send_sms`, `send_whatsapp`, `send_push`, `schedule_job` | flash 0.3 |

### 6.3 Orchestration Rules

- Max 3 agent hops per user turn (latency guard); beyond that the Supervisor answers directly or escalates.
- Every agent's structured output is Pydantic-validated with 2 retries, then error-path fallback.
- All agent traces (inputs, retrieved chunks, outputs, tool calls) logged to Langfuse for the officer dashboard's AI-confidence metrics.
- **Form-filling flow:** Citizen Agent asks one question at a time (12–20 fields), Document Agent pre-fills from uploaded docs, final application PDF is generated deterministically (not by the LLM) from validated field JSON.

---

## 7. OCR — Document Intelligence

### 7.1 Engine Selection

| | **Tesseract 5 (Primary)** | **Google Vision OCR (Fallback/Premium)** |
|---|---|---|
| Cost | Free, on-prem | Per-page API cost |
| Hindi/Indic accuracy | Good with language packs `hin+eng`, `tam+eng`, etc. | Excellent |
| Devanagari handwriting | Weak | Moderate |
| Privacy | Fully on-prem (DPDP-friendly) | Data leaves premise |
| Use when | Default for all docs | Tesseract field-confidence < 0.75, skewed/low-quality scans, or land-record maps |

**Routing:** run Tesseract → compute per-field confidence → if avg < 0.75, retry with Google Vision → merge best fields.

### 7.2 Preprocessing Pipeline (before Tesseract)

```mermaid
flowchart LR
    A[Upload image/PDF] --> B[Page rasterize 300 DPI]
    B --> C[Grayscale + Otsu binarization]
    C --> D[Deskew - Hough angle estimate]
    D --> E[Denoise - median filter]
    E --> F[Adaptive threshold]
    F --> G[Border/edge crop]
    G --> H[Tesseract -oem 1 -psm 6<br/>lang packs per doc type]
```

### 7.3 Field Extraction Schemas (per document type)

| Document | Required fields | Validations |
|---|---|---|
| **Aadhaar** | name, DOB, gender, masked Aadhaar (last 4), VID | Verhoeff checksum on 12 digits; mask to XXXX-XXXX-1234 |
| **PAN** | name, father's name, PAN, DOB | PAN regex `[A-Z]{5}[0-9]{4}[A-Z]`; checksum letter |
| **Income certificate** | name, annual income, issuing authority, issue date, validity | Validity typically 1 year from issue → expiry check |
| **Caste certificate** | name, caste, category (SC/ST/OBC), authority, issue date | Category must match declared profile category |
| **Land record (7/12, jamabandi)** | khasra no., khatauni no., owner names, area, village, tehsil | Owner name fuzzy-match with profile name (≥ 0.85) |
| **Ration card** | card no., family members, category (APL/BPL/AAY) | Head-of-family check |

### 7.4 Outputs

- Extracted field JSON + per-field confidence
- Completeness verdict: `COMPLETE | MISSING_FIELDS [...] | LOW_QUALITY (re-upload advice)`
- Cross-document consistency report (Document Agent): name/DOB/category mismatches
- Missing-document inference: e.g., eligible for PMAY but no income certificate uploaded → "Missing: Income Certificate (get it from e-District portal / SDM office)"

---

## 8. Translation Layer

### 8.1 Engine Selection

| | **IndicTrans2 (Primary)** | **Google Translate API (Fallback)** |
|---|---|---|
| Quality on Indic pairs | State-of-the-art for Indic↔Indic and Indic↔En | Very good En↔Indic |
| Indic↔Indic (e.g., Tamil→Marathi) | Supported, best quality | Routes via English, loses nuance |
| Cost | Free (self-hosted GPU/CPU) | Per-character cost |
| Latency | ~100–300 ms (batched) | ~100 ms |

**Routing:** IndicTrans2 for all supported pairs; Google Translate fallback on timeout/error or for unsupported pairs; final safety pass = Translation Agent prompt (§2.2) for numbers, dates, citation markers.

**Supported languages (9):** Hindi, English, Tamil, Punjabi, Marathi, Gujarati, Bengali, Kannada, Telugu, Malayalam (speech set; translation supports all + script romanization for search).

---

## 9. Speech Recognition & Voice

### 9.1 Pipeline (Voice → AI → Voice)

```mermaid
flowchart LR
    A[Mic - WebRTC/opus] --> B[Google Speech API<br/>streaming STT - 9 langs]
    B -.low confidence.-> C[Whisper medium<br/>offline re-transcribe]
    B --> D[Text -> Agent pipeline<br/>same as chat]
    C --> D
    D --> E[Answer text]
    E --> F[Google TTS<br/>lang + female/male voice]
    F --> G[Audio back to citizen]
```

| Component | Choice | Notes |
|---|---|---|
| STT primary | Google Speech-to-Text (streaming) | Best Indic accuracy + low latency |
| STT fallback | OpenAI **Whisper** `medium` (self-hosted) | Used when Google confidence < 0.8 or API unavailable; also batch transcription of voice notes |
| TTS | Google Cloud TTS | Per-language neural voices; Hindi/Tamil/etc.; rate slowed to 0.95× for accessibility |
| VAD | WebRTC VAD + silero-vad server-side | Segments utterances, barge-in support |

**Voice UX rules:** confirm extracted entities back to the user ("आपने कहा — आयु 35 वर्ष, सही है?"), short spoken answers (≤ 3 sentences) with an offer to send the detailed version as text.

---

## 10. Monitoring & Cost Controls

- **Tracing:** Langfuse traces for every agent call (input, retrieved chunks, tokens, latency, cost).
- **Dashboards:** officer analytics shows AI confidence distribution, fallback rates, escalation rates (see 13_Admin_Manual.md).
- **Budgets:** per-user daily LLM token cap; Flash-first routing; response caching; degradation to retrieval-only answers when quota exhausted.
- **Feedback loop:** 👍/👎 on every answer feeds the weekly eval set; regressions block prompt releases.
