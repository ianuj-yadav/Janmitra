"""JanMitra AI engine.

Self-contained AI/ML services for the JanMitra AI backend:

- ai_engine.config          — pydantic settings (keys, models, provider mode)
- ai_engine.providers       — LLM abstraction (Gemini / OpenAI / deterministic Mock)
- ai_engine.embeddings      — 384-dim embeddings (sentence-transformers or hashing fallback)
- ai_engine.rag.pipeline    — chunk -> embed -> cosine retrieval -> grounded answer
- ai_engine.eligibility     — deterministic scheme eligibility rules engine
- ai_engine.ocr.extractor   — document OCR + field extraction (tesseract/vision/demo)
- ai_engine.translation     — translation (deep-translator or offline dictionary)
- ai_engine.speech          — whisper speech-to-text
- ai_engine.agents          — keyword intent router

All optional heavy dependencies are imported lazily and guarded; every module
works with only ``numpy`` + ``pydantic-settings`` installed. No network calls
happen at import time.
"""

__version__ = "1.0.0"

__all__ = ["__version__"]
