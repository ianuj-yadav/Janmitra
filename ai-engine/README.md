# JanMitra AI — AI Engine

Self-contained AI/ML services for the JanMitra AI backend (RAG, eligibility
rules, OCR, translation, speech, intent routing). Works offline with only
`numpy` + `pydantic-settings`; every optional dependency (Gemini, OpenAI,
sentence-transformers, pytesseract, deep-translator, whisper) is guarded and
has a deterministic fallback.

## Install & test

```bash
pip install -r ai-engine/requirements.txt pytest

# from the repo root
PYTHONPATH=ai-engine python -m pytest ai-engine/tests/ -q
```

## Usage (backend adds `ai-engine/` to `sys.path`)

```python
from ai_engine.config import get_settings
from ai_engine.providers import get_llm
from ai_engine.embeddings import get_embedder
from ai_engine.rag.pipeline import get_rag_pipeline
from ai_engine.eligibility.engine import check_eligibility
from ai_engine.ocr.extractor import extract_document
from ai_engine.translation.translator import translate_text
from ai_engine.speech.transcriber import transcribe
from ai_engine.agents.orchestrator import AgentOrchestrator

# RAG — hold one pipeline instance; the chunk store lives in it
pipeline = get_rag_pipeline()
pipeline.ingest([{"id": "pmkisan-faq", "text": "...", "metadata": {"scheme": "PM-Kisan"}}])
result = pipeline.query("What does PM Kisan give?", k=5)
# -> {answer, sources: [{id, text, score, metadata}], confidence, llm, retriever}

llm = get_llm()                       # gemini | openai | mock (auto-detected)
embedder = get_embedder()             # sentence-transformers or hashing-384
verdicts = check_eligibility(profile_dict, scheme_dicts)
ocr = extract_document(file_bytes, "sample_aadhaar.txt", "aadhaar")
t = translate_text("government scheme", "hi")     # deep-translator or offline dictionary
routed = AgentOrchestrator().route("am I eligible for PM-Kisan?", profile)
```

## Configuration (env vars or `.env`)

| Variable | Default | Purpose |
|---|---|---|
| `GEMINI_API_KEY` | *(empty)* | Enables GeminiProvider |
| `OPENAI_API_KEY` | *(empty)* | Enables OpenAIProvider |
| `EMBEDDING_MODEL` | `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2` | Embedding model |
| `AI_PROVIDER` | `auto` | `auto` \| `gemini` \| `openai` \| `mock` |
| `AI_ENGINE_CACHE_DIR` | *(unset)* | e.g. `ai-engine/.cache` — persist RAG store as JSON |
| `AI_ENGINE_SAMPLES_DIR` | *(unset)* | Override bundled sample-documents dir |

## Layout

```
ai-engine/
├── ai_engine/
│   ├── config.py            # Settings + get_settings()
│   ├── providers.py         # get_llm(): Gemini / OpenAI / MockLLM
│   ├── embeddings/          # get_embedder(): sentence-transformers / hashing
│   ├── rag/                 # chunker (512 tok / 50 overlap) + cosine RAG pipeline
│   ├── eligibility/         # deterministic rules engine
│   ├── ocr/                 # tesseract -> google-vision -> demo extractors
│   ├── translation/         # deep-translator -> offline dictionary
│   ├── speech/              # whisper transcriber
│   └── agents/              # keyword intent router
├── tests/                   # pytest suite (no optional deps required)
└── requirements.txt

# fake demo documents parsed by DemoOCR live at:
<repo>/datasets/sample_documents/sample_{aadhaar,pan,income_certificate,caste_certificate,land_record}.txt
```
