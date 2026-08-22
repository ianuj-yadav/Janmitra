"""Guarded bridge to the bundled ai_engine package.

All ai_engine imports happen inside try/except so the backend still boots when
``ai-engine/`` is missing from sys.path (AI routes then answer 503). The RAG
pipeline is a module-level singleton; with the default ``RAG_EMBEDDER=hashing``
it is built on the zero-dependency :class:`HashingEmbedder`, so startup never
triggers a sentence-transformers model download.
"""

from __future__ import annotations

import logging
import re
import threading
from typing import Any

from app.config import get_settings

logger = logging.getLogger("janmitra.ai")

AI_AVAILABLE = False

try:  # --- guarded ai_engine imports -----------------------------------------
    from ai_engine.agents.orchestrator import AgentOrchestrator
    from ai_engine.embeddings import HashingEmbedder
    from ai_engine.eligibility.engine import check_eligibility
    from ai_engine.forms.generator import build_questions, generate_application
    from ai_engine.ocr.extractor import extract_document
    from ai_engine.rag.cache import SemanticCache
    from ai_engine.rag.pipeline import get_rag_pipeline
    from ai_engine.speech.transcriber import transcribe
    from ai_engine.translation.translator import translate_text

    AI_AVAILABLE = True
except Exception as _exc:  # pragma: no cover - depends on ai-engine presence
    logger.warning("ai_engine unavailable (%s); AI routes will return 503", _exc)

_lock = threading.Lock()
_rag = None
_orchestrator: Any | None = None
_semantic_cache: Any | None = None

_KB_HEADING = re.compile(r"^##\s+(\S+)\s+—\s+(.+)$", re.MULTILINE)


class AIEngineUnavailable(Exception):
    """Raised when an AI feature is requested but ai_engine is missing."""


def _require_ai() -> None:
    if not AI_AVAILABLE:
        raise AIEngineUnavailable("ai_engine package not available")


def get_rag():
    """Singleton RAG pipeline (hashing embedder by default — no model download).

    The chunk store persists to ``RAG_CACHE_DIR`` (default ``ai-engine/.cache``)
    as ``rag_index.json``, so a restart with an unchanged knowledge base skips
    re-embedding entirely.
    """
    global _rag
    if _rag is None:
        _require_ai()
        with _lock:
            if _rag is None:
                kwargs: dict[str, Any] = {"cache_dir": get_settings().rag_cache_dir}
                if get_settings().RAG_EMBEDDER.lower() == "hashing":
                    kwargs["embedder"] = HashingEmbedder()
                _rag = get_rag_pipeline(**kwargs)
    return _rag


def get_semantic_cache() -> "SemanticCache":
    """Singleton semantic answer cache (same embedder family as RAG)."""
    global _semantic_cache
    if _semantic_cache is None:
        _require_ai()
        with _lock:
            if _semantic_cache is None:
                kwargs: dict[str, Any] = {}
                if get_settings().RAG_EMBEDDER.lower() == "hashing":
                    kwargs["embedder"] = HashingEmbedder()
                _semantic_cache = SemanticCache(**kwargs)
    return _semantic_cache


def get_orchestrator() -> "AgentOrchestrator":
    global _orchestrator
    if _orchestrator is None:
        _require_ai()
        _orchestrator = AgentOrchestrator()
    return _orchestrator


def reset_rag() -> None:
    """Drop the singleton (used after admin scheme mutations before re-ingest)."""
    global _rag
    with _lock:
        _rag = None
        try:
            index_file = get_settings().rag_cache_dir / "rag_index.json"
            if index_file.is_file():
                index_file.unlink()  # persisted vectors are stale — rebuild fresh
        except Exception:
            pass


def rebuild_rag(scheme_dicts: list[dict]) -> None:
    """Full re-index from the knowledge base + current schemes.

    Runs as a FastAPI background task after admin scheme mutations: the
    persisted index file is cleared and a fresh pipeline re-ingests everything
    (unchanged documents are still skipped by their content hashes).
    """
    if not AI_AVAILABLE:
        return
    try:
        reset_rag()
        ingest_knowledge()
        for scheme_dict in scheme_dicts or []:
            ingest_scheme_doc(scheme_dict)
        logger.info("RAG rebuilt in background: knowledge base + %d schemes", len(scheme_dicts or []))
    except Exception as exc:
        logger.warning("background RAG rebuild failed: %s", exc)


# ------------------------------------------------------------------- ingestion


def _knowledge_documents() -> list[dict]:
    """Split datasets/knowledge/schemes_knowledge.md into per-scheme docs."""
    path = get_settings().knowledge_md_path
    if not path.is_file():
        logger.warning("knowledge file missing: %s", path)
        return []
    text = path.read_text(encoding="utf-8")
    documents: list[dict] = []
    matches = list(_KB_HEADING.finditer(text))
    for index, match in enumerate(matches):
        slug, title = match.group(1).strip(), match.group(2).strip()
        end = matches[index + 1].start() if index + 1 < len(matches) else len(text)
        body = text[match.start() : end].strip()
        if body:
            documents.append(
                {"id": f"kb:{slug}", "text": body, "metadata": {"scheme_id": slug, "scheme": title}}
            )
    return documents


def ingest_knowledge() -> int:
    """Index the knowledge markdown into the RAG pipeline; returns doc count."""
    documents = _knowledge_documents()
    if documents:
        get_rag().ingest(documents)
    return len(documents)


def ingest_scheme_doc(scheme_dict: dict) -> None:
    """(Re)index a single scheme (name/description/benefits) for RAG."""
    text = "\n".join(
        part
        for part in (
            scheme_dict.get("name", ""),
            scheme_dict.get("name_hi") or "",
            scheme_dict.get("description", ""),
            scheme_dict.get("benefits") or "",
            " ".join(scheme_dict.get("tags") or []),
        )
        if part
    )
    get_rag().ingest(
        [
            {
                "id": f"scheme:{scheme_dict['id']}",
                "text": text,
                "metadata": {"scheme_id": scheme_dict["id"], "scheme": scheme_dict.get("name", "")},
            }
        ]
    )


def rag_query(question: str, k: int | None = None) -> dict:
    _require_ai()
    return get_rag().query(question, k=k or get_settings().RAG_TOP_K)


def build_form_questions(scheme_dict: dict) -> list[dict]:
    """Deterministic application-form questions for a scheme (ai_engine.forms)."""
    _require_ai()
    return build_questions(scheme_dict)


def generate_form_application(answers: dict, scheme_dict: dict) -> dict:
    """Render submitted answers into a formal application letter."""
    _require_ai()
    return generate_application(answers, scheme_dict)


def summarize_text(text: str, language: str = "en") -> str:
    """Extractive/LLM summary; deterministic fallback keeps it usable offline."""
    _require_ai()
    try:
        from ai_engine.providers import get_llm

        summary = get_llm().generate(
            system="Summarize the following government scheme text for a citizen in at most 4 short sentences.",
            user=text[:6000],
        )
        if summary and summary.strip():
            return summary.strip()
    except Exception:
        pass
    sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+", text.strip()) if s.strip()]
    return " ".join(sentences[:3])
