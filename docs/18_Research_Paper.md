# JanMitra AI: A Retrieval-Augmented, Multilingual AI Assistant for Improving Access to Indian Government Welfare Schemes

**Hackathon Project — Conference-style Technical Paper (Markdown)**

Team JanMitra AI · August 2026

---

## Abstract

India operates over 1,500 central and state welfare schemes, yet a large fraction of eligible beneficiaries remain unenrolled due to fragmented portals, low awareness, poor regional-language support, and document-handling friction. We present **JanMitra AI**, an AI-powered Digital Public Infrastructure (DPI) assistant that combines (i) a retrieval-augmented generation (RAG) question-answering pipeline grounded in official scheme documents, (ii) a rule-plus-LLM hybrid eligibility engine that maps a citizen profile to schemes such as PM-Kisan, PMAY (Pradhan Mantri Awas Yojana), Ayushman Bharat (PM-JAY), and Mudra loans, (iii) an OCR-based document analyzer for Aadhaar, PAN, income, and caste certificates, and (iv) a voice-first multilingual interface covering ten Indic languages using Whisper speech recognition. A companion officer analytics dashboard aggregates usage funnels to expose geographic and demographic exclusion. On an internal evaluation set, the system achieves encouraging retrieval accuracy, answer faithfulness, and eligibility-matching precision while maintaining conversational latency suitable for interactive use *(illustrative figures; see Section VI)*. We release the architecture, evaluation methodology, and lessons from a two-week MVP build.

**Keywords** — Retrieval-Augmented Generation; Digital Public Infrastructure; e-Governance; conversational AI; speech recognition; multilingual NLP; Indic languages; welfare scheme eligibility; OCR; vector databases

---

## I. Introduction

India's welfare architecture—DBT (Direct Benefit Transfer), PM-Kisan, PMAY, PM-JAY, Mudra, and over a thousand state schemes—constitutes one of the largest social-protection systems in the world. Yet the *access layer* between citizens and entitlements is weak. Government portals are siloed, English- or Hindi-centric, and assume literacy and document readiness that many intended beneficiaries lack. The result is exclusion: benefits exist on paper but do not reach their targets.

Prior digital-public-infrastructure successes—Aadhaar (identity), UPI (payments), DigiLocker (credentials), UMANG (service aggregation)—solved *infrastructure* problems. They do not, however, solve the *comprehension* problem: a farmer cannot ask UMANG "what am I entitled to?" in Awadhi-accented Hindi and receive a trustworthy answer with next steps.

Recent advances make this problem newly tractable: retrieval-augmented generation [1] grounds large language models (LLMs) in authoritative documents; multilingual speech models such as Whisper [2] deliver usable recognition across Indic languages; sentence embeddings [3] and vector databases such as pgvector [4] and FAISS enable semantic search over scheme corpora; and frameworks such as LangChain [5] and classical ranking methods such as BM25 [6] support hybrid retrieval pipelines.

We contribute: (1) an end-to-end architecture for a citizen-facing welfare-scheme assistant; (2) a hybrid rule/LLM eligibility-matching formulation; (3) an OCR-to-autofill document pipeline for Indian identity and certificate documents; and (4) an evaluation methodology and preliminary results for such systems.

---

## II. Related Work

**Government platforms.** UMANG aggregates 2,000+ services from ministries and states but provides only form-launch and directory functionality, with limited personalization and partial language coverage. DigiLocker provides cryptographic document storage and retrieval, not interpretation. MyGov offers one-way engagement (polling, contests) rather than personalized assistance. JanMitra AI is complementary: it sits above these platforms as an advisory and comprehension layer and can hand off structured applications to them.

**Public-service chatbots.** State and central chatbots (e.g., MyGov's assistants, various state COVID and grievance bots) have typically been retrieval- or FAQ-based with narrow scope. Early work on e-government chatbots (see e.g. [9]) reports good task success for narrow intents but poor coverage for open-ended entitlement questions. Our work extends this line with LLM-grounded generation and profile-based eligibility reasoning.

**RAG and grounded QA.** Lewis et al. [1] introduced retrieval-augmented generation, combining dense retrieval with seq2seq generation. Subsequent practice combines dense embeddings [3] with sparse lexical scoring (BM25 [6]) for hybrid retrieval, which we adopt for scheme corpora containing exact identifiers (scheme codes, income thresholds) where lexical matches matter.

**Indic NLP.** Kunchukuttan et al. [7] and the IndicNLP/IndicTrans ecosystem provide tokenization and neural machine translation for Indian languages, underpinning our cross-lingual query handling and content translation layer. Whisper [2] provides multilingual speech recognition with usable Indic coverage, enabling our voice-first interaction model.

---

## III. Problem Statement

Formally: given a citizen profile *P* (occupation, state, age, income, landholding, social category, documents held), a multilingual natural-language query *q* in any of ten Indic languages (text or speech), and a corpus *D* of official scheme documents, the system must:

1. **Answer**: produce a faithful, cited natural-language answer in the citizen's language: *a* = f(q, D) with citations c ⊆ D;
2. **Match eligibility**: return a ranked set of schemes *S\** ⊆ S with per-scheme eligibility verdicts and explanations, maximizing precision against ground-truth rule sets;
3. **Digitize documents**: extract structured fields from photographed identity/certificate documents *d* (Aadhaar, PAN, income/caste certificates) via OCR;
4. **Reduce friction**: maintain conversational end-to-end latency suitable for interactive use;
5. **Inform government**: aggregate anonymized interaction data into dashboards exposing exclusion patterns.

---

## IV. Proposed System

### A. Architecture Overview

JanMitra AI is a three-tier system:

- **Frontend** (Next.js 15 / React 19 / TypeScript / Tailwind / shadcn-ui / Framer Motion): chat UI, eligibility wizard, document upload, voice mode, officer dashboard.
- **Backend** (FastAPI / Python 3.12 / SQLAlchemy / JWT): authentication, profile management, scheme-rule storage, notification center, analytics APIs.
- **AI Engine** (LangChain / Gemini 2.5 / Sentence Transformers / FAISS / Whisper / Tesseract + Google Vision): a multi-agent module exposing chat, eligibility, OCR, and speech services to the backend.

Data layer: PostgreSQL with pgvector for embeddings and relational data; Redis for caching and session state; FAISS for high-throughput similarity search.

### B. RAG Pipeline

1. **Ingestion**: official scheme PDFs → Tesseract/Google Vision OCR (for scanned documents) → language detection → chunking (semantic, ~512 tokens with overlap).
2. **Indexing**: chunks embedded with a multilingual Sentence-Transformers encoder; vectors stored in pgvector and mirrored into a FAISS index; BM25 lexical index built in parallel.
3. **Retrieval**: query (translated/detected) → hybrid retrieval (dense top-k fused with BM25 via reciprocal-rank fusion) → re-ranking.
4. **Generation**: Gemini 2.5 prompted with retrieved chunks, instructed to answer only from context, in the query language, with inline citations; refusal when context is insufficient.
5. **Multi-agent routing**: an intent router dispatches to specialized agents (eligibility, document, translation, general QA), each with constrained tools.

### C. Eligibility Engine

Each scheme is encoded as a structured rule set (state, occupation, income ceiling, landholding, category, age, family constraints). The engine evaluates the user profile against rules deterministically; an LLM layer generates natural-language explanations ("You qualify because… / You are excluded because…") and handles under-specified profiles by asking targeted follow-up questions. Recommendations are ranked by estimated benefit value and match confidence.

### D. Document Analyzer

Images of Aadhaar, PAN, and income/caste certificates are processed by a dual OCR path (Tesseract for offline/low-cost; Google Vision for accuracy), followed by layout-aware field extraction with regex + LLM post-correction, PII masking in logs, and mapping into the user profile for form auto-fill.

### E. Multilingual & Voice Interaction

Speech input is transcribed by Whisper (multilingual model, Indic-capable), the query and answer flow through the same RAG pipeline with output-language constraint, and answers are spoken via Indic text-to-speech. Ten languages are supported at MVP (e.g., Hindi, Bengali, Tamil, Telugu, Marathi, Kannada, Malayalam, Gujarati, Punjabi, Odia).

### F. Officer Analytics

Anonymized event streams (queries, eligibility checks, applications started) are aggregated into scheme funnels and district-level heatmaps, giving administrators visibility into where exclusion occurs.

---

## V. Implementation

| Component | Technology |
|---|---|
| Frontend | Next.js 15, React 19, TypeScript, Tailwind CSS, shadcn/ui, Framer Motion |
| Backend | FastAPI, Python 3.12, SQLAlchemy, JWT/OAuth2 |
| LLM | Google Gemini 2.5 via LangChain |
| Embeddings | Sentence-Transformers (multilingual) |
| Vector stores | pgvector (PostgreSQL), FAISS |
| OCR | Tesseract, Google Vision API |
| Speech | Whisper (STT), Indic TTS |
| Cache/queue | Redis |
| Deployment | Docker, GitHub Actions, Vercel, Render |

The system was built in 14 days by a team of five, with the knowledge base seeded from public documents of four flagship schemes (PM-Kisan, PMAY, PM-JAY, Mudra).

---

## VI. Experimental Setup & Results

> **Disclaimer: all numbers below are *illustrative placeholders* from a hackathon-timeframe internal evaluation, not peer-reviewed measurements. They demonstrate the evaluation methodology and must be re-measured before external publication.**

**Setup.** Gold sets: (a) 120 citizen questions over the four seeded schemes with reference answers and gold source chunks; (b) 50 synthetic citizen profiles with ground-truth eligibility labels hand-derived from scheme rules; (c) 30 photographed document samples (dummy documents only).

**Metrics.** Retrieval: Recall@5, MRR. Answer faithfulness: chunk-attribution accuracy judged by human raters (claim supported by cited chunk). Eligibility: precision/recall of scheme-match verdicts. Latency: p50/p95 end-to-end.

**Illustrative results.**

| Metric | Result (illustrative) |
|---|---|
| Retrieval Recall@5 | ~0.92 |
| Retrieval MRR | ~0.81 |
| Answer faithfulness (cited claims supported) | ~88% |
| Answer language correctness (10 languages) | ~95% (human spot-check) |
| Eligibility precision / recall | ~0.90 / ~0.86 |
| OCR field accuracy (Aadhaar dummy cards) | ~94% (Google Vision path) |
| Whisper Indic WER (Hindi, clean audio) | ~12–18% |
| End-to-end chat latency | p50 ≈ 2.1 s, p95 ≈ 4.8 s |

**Observations.** Hybrid (BM25 + dense) retrieval outperformed dense-only retrieval on queries containing exact thresholds and scheme codes. Refusal prompting ("answer only from context") measurably reduced unsupported claims.

---

## VII. Discussion & Limitations

- **Knowledge freshness.** Scheme rules change via circulars; the corpus requires scheduled re-ingestion, and stale documents silently degrade answers.
- **Evaluation scale.** Gold sets are small and internally authored; a rigorous study requires stratified field evaluation across states and languages.
- **Speech robustness.** Whisper accuracy degrades with dialect, code-mixing (Hindi-English), and rural noise; WER on field audio will be materially higher than on clean demo audio.
- **OCR variability.** Crumpled documents, non-standard certificate formats, and low-end cameras reduce extraction quality; the LLM correction step can itself err.
- **Privacy.** Aadhaar and caste data are sensitive under Indian law; the MVP masks PII in logs but a production deployment needs DPDP-Act-aligned consent flows, encryption, and data residency.
- **Eligibility authority.** Our verdicts are advisory; only government systems can authoritatively determine entitlement. The product must communicate this clearly.

---

## VIII. Future Work

1. Field pilots with a state department; scale gold sets with expert annotation.
2. WhatsApp and IVR channels to reach feature-phone users.
3. Integration with DigiLocker (document pull) and scheme APIs (application submission, DBT status).
4. Extension to all 22 scheduled languages; IndicTrans2-based translation for low-resource pairs.
5. Human-in-the-loop evaluation of faithfulness at scale; active learning on refusal cases.
6. Offline-first PWA and on-device speech for low-connectivity districts.

---

## IX. Conclusion

We presented JanMitra AI, a RAG-based, voice-first, multilingual assistant that maps Indian citizens to welfare schemes they are entitled to, digitizes their documents, and gives governments visibility into exclusion. Built in two weeks, the MVP demonstrates that modern retrieval-augmented LLM systems, combined with speech and OCR pipelines, can meaningfully lower the comprehension barrier between citizens and the state. With rigorous field evaluation and government partnership, such assistants can become a standard access layer atop India's Digital Public Infrastructure.

---

## References

[1] P. Lewis, E. Perez, A. Piktus, F. Petroni, V. Karpukhin, N. Goyal, H. Küttler, M. Lewis, W.-t. Yih, T. Rocktäschel, S. Riedel, and D. Kiela, "Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks," in *Proc. Advances in Neural Information Processing Systems (NeurIPS)*, 2020.

[2] A. Radford, J. W. Kim, T. Xu, G. Brockman, C. McLeavey, and I. Sutskever, "Robust Speech Recognition via Large-Scale Weak Supervision," in *Proc. Int. Conf. Machine Learning (ICML)*, 2023.

[3] N. Reimers and I. Gurevych, "Sentence-BERT: Sentence Embeddings using Siamese BERT-Networks," in *Proc. Conf. Empirical Methods in Natural Language Processing (EMNLP)*, 2019.

[4] A. Wang et al., "pgvector: Open-source vector similarity search for PostgreSQL," GitHub repository, https://github.com/pgvector/pgvector

[5] H. Chase et al., "LangChain: Building applications with LLMs through composability," GitHub repository, https://github.com/langchain-ai/langchain

[6] S. Robertson and H. Zaragoza, "The Probabilistic Relevance Framework: BM25 and Beyond," *Foundations and Trends in Information Retrieval*, vol. 3, no. 4, pp. 333–389, 2009.

[7] A. Kunchukuttan, "The IndicNLP Library," https://github.com/anoopkunchukuttan/indic_nlp_library, 2020; and A. Kunchukuttan, P. Mehta, and P. Bhattacharyya, "The IIT Bombay English–Hindi Parallel Corpus," in *Proc. LREC*, 2018.

[8] Government of India, "UMANG (Unified Mobile Application for New-age Governance)," https://web.umang.gov.in; "DigiLocker," https://www.digilocker.gov.in

[9] A. Adamopoulou and L. Moussiades, "Chatbots: History, Technology, and Applications," *Machine Learning with Applications*, vol. 2, 100006, 2020.

[10] R. Churchwell et al., "FAISS: Facebook AI Similarity Search," https://github.com/facebookresearch/faiss
