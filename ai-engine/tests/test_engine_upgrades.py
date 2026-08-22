"""Tests for the engine upgrades: hybrid BM25+RRF retrieval, semantic answer
cache, disk persistence of the RAG index, and the form-filling generator.

Runs with only the required dependencies (numpy + pydantic-settings + pytest);
the HashingEmbedder keeps every retrieval test hermetic and deterministic.
"""

from __future__ import annotations

import json

import numpy as np
import pytest

from ai_engine.embeddings import HashingEmbedder
from ai_engine.forms.generator import build_questions, generate_application
from ai_engine.providers import MockLLM
from ai_engine.rag.bm25 import BM25Okapi, rrf_fuse, tokenize
from ai_engine.rag.cache import SemanticCache
from ai_engine.rag.pipeline import RAGPipeline, get_rag_pipeline

# ------------------------------------------------------------------- BM25 / RRF


def test_tokenize_is_lowercase_word_tokens():
    assert tokenize("PM-Kisan gives Rs 6,000/yr!") == ["pm", "kisan", "gives", "rs", "6", "000", "yr"]
    assert tokenize("योजना किसान") == ["योजना", "किसान"]
    assert tokenize("") == []


def test_bm25_ranks_exact_name_doc_first():
    corpus = [
        tokenize("PM Awas Yojana Gramin is a housing scheme giving Rs 1.20 lakh to rural households."),
        tokenize("This housing scheme gives benefits. The housing scheme helps families."),
        tokenize("Housing programme benefits for families. The programme assists eligible people."),
    ]
    bm25 = BM25Okapi(corpus)
    scores = bm25.get_scores(tokenize("Awas Yojana Gramin housing scheme"))
    assert scores.index(max(scores)) == 0  # the exact-name document
    assert all(score >= 0.0 for score in scores)


def test_rrf_fusion_prefers_docs_top_in_both_rankings():
    fused = rrf_fuse([0, 1, 2], [1, 2, 0])
    # doc 1: rank2 + rank1 -> 1/62 + 1/61; doc 0: rank1 + rank3 -> 1/61 + 1/63
    assert fused[1] > fused[0]
    assert sorted(fused, key=fused.get, reverse=True)[0] == 1
    # every candidate is present exactly once per ranking contribution
    assert set(fused) == {0, 1, 2}


# ------------------------------------------------------------- hybrid retrieval


def _pipeline() -> RAGPipeline:
    return get_rag_pipeline(embedder=HashingEmbedder(), llm=MockLLM())


def test_hybrid_retriever_name_in_result():
    pipeline = _pipeline()
    pipeline.ingest([{"id": "t1", "text": "PM Kisan gives Rs 6000 per year to farmers.", "metadata": {}}])
    result = pipeline.query("What does PM Kisan give?")
    assert result["retriever"] == "hybrid-bm25+vector-rrf"


def test_hybrid_beats_vector_only_on_exact_name_query():
    """Vector-only retrieval ranks the wrong document first; hybrid RRF fixes it."""
    filler = (
        "The district office verifies every application before benefits are sanctioned."
        " The district office verifies every application before benefits are sanctioned."
        " Officials check land records and income certificates carefully before approval."
    )
    documents = [
        # exact-name document, diluted by procedural text -> weak cosine, strong BM25
        {"id": "awas", "text": "PM Awas Yojana Gramin is a housing scheme giving Rs 1.20 lakh to rural households. " + filler},
        # dense repetition of the query's common words -> strong cosine, weak BM25
        {"id": "housing-scheme-faq", "text": "This housing scheme gives benefits. The housing scheme helps families; the housing scheme supports beneficiaries of the scheme."},
        {"id": "programme", "text": "Housing programme benefits for families. The housing programme assists eligible people in villages and towns."},
    ]
    question = "Awas Yojana Gramin housing scheme"

    # --- old behavior: cosine-only ranking over the same embeddings
    embedder = HashingEmbedder()
    query_vector = np.asarray(embedder.embed([question])[0])
    matrix = np.asarray([embedder.embed([doc["text"]])[0] for doc in documents])
    cosine = (matrix @ query_vector) / (np.linalg.norm(matrix, axis=1) * np.linalg.norm(query_vector))
    vector_order = sorted(range(len(documents)), key=lambda i: (-cosine[i], i))
    assert documents[vector_order[0]]["id"] == "housing-scheme-faq"  # vector-only: wrong doc first

    pipeline = _pipeline()
    pipeline.ingest(documents)
    result = pipeline.query(question, k=3)
    assert result["sources"][0]["id"] == "awas"  # hybrid: exact-name doc first


def test_hybrid_keeps_metadata_filter_working():
    pipeline = _pipeline()
    pipeline.ingest(
        [
            {"id": "kisan", "text": "PM Kisan gives Rs 6000 per year to farmers.", "metadata": {"scheme": "PM-Kisan"}},
            {"id": "jay", "text": "Ayushman Bharat PM-JAY gives Rs 5 lakh health cover per family per year.", "metadata": {"scheme": "PM-JAY"}},
        ]
    )
    result = pipeline.query("health cover", k=5, filter={"scheme": "PM-JAY"})
    assert [s["id"] for s in result["sources"]] == ["jay"]
    assert result["retriever"] == "hybrid-bm25+vector-rrf"


# ------------------------------------------------------------ semantic cache


def test_semantic_cache_hit_on_near_duplicate_question():
    cache = SemanticCache(embedder=HashingEmbedder(), ttl_seconds=60)
    cache.put(
        "What is the PM Kisan Samman Nidhi scheme",
        context_key="en",
        result={"answer": "Rs 6,000 per year for farmers", "sources": [], "confidence": 0.9},
    )
    hit = cache.get("What is PM Kisan Samman Nidhi scheme", context_key="en")
    assert hit is not None
    assert hit["answer"] == "Rs 6,000 per year for farmers"


def test_semantic_cache_miss_on_different_question_and_context_key():
    cache = SemanticCache(embedder=HashingEmbedder())
    cache.put("What is the PM Kisan Samman Nidhi scheme", context_key="en", result={"answer": "a"})
    # different topic -> no hit
    assert cache.get("How do I apply for a ration card?", context_key="en") is None
    # same question but a different context partition (e.g. another language) -> no hit
    assert cache.get("What is the PM Kisan Samman Nidhi scheme", context_key="hi") is None


def test_semantic_cache_returns_copy_and_expires():
    cache = SemanticCache(embedder=HashingEmbedder(), ttl_seconds=60)
    cache.put("question one", result={"answer": "original"})
    hit = cache.get("question one")
    hit["answer"] = "mutated"
    assert cache.get("question one")["answer"] == "original"  # stored copy untouched

    expired = SemanticCache(embedder=HashingEmbedder(), ttl_seconds=60.0)
    expired.put("question one", result={"answer": "x"})
    with expired._lock:
        expired._entries[""][0]["stored_at"] -= 120.0  # backdate beyond the TTL
    assert expired.get("question one") is None  # TTL elapsed -> dropped


def test_semantic_cache_evicts_beyond_max_entries():
    cache = SemanticCache(embedder=HashingEmbedder(), max_entries=5)
    questions = [  # pairwise cosine < 0.53 with the hashing embedder
        "What is PM Kisan scheme",
        "How do I renew my driving licence",
        "Tell me about Ayushman Bharat health cover",
        "Where is my nearest Common Service Centre",
        "What is the mudra loan interest rate",
        "How do I download my Aadhaar card",
        "Explain the Sukanya Samriddhi yojana",
        "Who qualifies for PM Awas housing",
    ]
    for i, question in enumerate(questions):
        cache.put(question, result={"i": i})
    assert len(cache) == 5  # bounded
    assert cache.get(questions[0]) is None  # oldest evicted
    assert cache.get(questions[-1]) is not None


# ---------------------------------------------------------------- persistence


class _CountingEmbedder:
    """HashingEmbedder wrapper that counts embedded texts (name must differ)."""

    name = "counting-hashing"

    def __init__(self) -> None:
        self._inner = HashingEmbedder()
        self.calls = 0

    def embed(self, texts):
        self.calls += len(texts)
        return self._inner.embed(texts)


def test_rag_index_persists_and_reloads_without_reembedding(tmp_path):
    cache_dir = tmp_path / "rag-cache"
    docs = [
        {"id": f"doc{i}", "text": f"Document {i} about scheme number {i} and its benefits.", "metadata": {"n": i}}
        for i in range(3)
    ]

    first = _CountingEmbedder()
    pipeline = RAGPipeline(embedder=first, llm=MockLLM(), cache_dir=cache_dir)
    pipeline.ingest(docs)
    index_file = cache_dir / "rag_index.json"
    assert index_file.is_file()
    assert not list(cache_dir.glob("*.tmp"))  # atomic write leaves no temp file
    payload = json.loads(index_file.read_text(encoding="utf-8"))
    assert payload["version"] == 2 and len(payload["chunks"]) == len(docs)
    embedded_on_first_boot = first.calls
    assert embedded_on_first_boot == len(docs)  # one chunk per doc

    second = _CountingEmbedder()
    reloaded = RAGPipeline(embedder=second, llm=MockLLM(), cache_dir=cache_dir)
    assert len(reloaded._chunks) == len(docs)
    assert reloaded._doc_hashes == pipeline._doc_hashes
    reloaded.ingest(docs)  # unchanged doc set -> no re-embedding
    assert second.calls == 0
    result = reloaded.query("scheme number 1 benefits")
    assert result["sources"]  # fully usable straight from disk
    assert second.calls == 1  # only the query itself was embedded


def test_rag_index_discarded_when_embedder_changes(tmp_path):
    docs = [{"id": "d1", "text": "Mudra loan gives up to Rs 10 lakh for small businesses.", "metadata": {}}]
    RAGPipeline(embedder=HashingEmbedder(), llm=MockLLM(), cache_dir=tmp_path).ingest(docs)
    assert (tmp_path / "rag_index.json").is_file()

    other = _CountingEmbedder()
    reloaded = RAGPipeline(embedder=other, llm=MockLLM(), cache_dir=tmp_path)
    assert reloaded._chunks == []  # incompatible persisted vectors -> fresh start
    reloaded.ingest(docs)
    assert other.calls == 1  # re-embedded from scratch


# --------------------------------------------------------------------- forms


PM_KISAN_SCHEME = {
    "id": "pm-kisan",
    "name": "PM Kisan Samman Nidhi",
    "category": "Agriculture",
    "criteria": {"farmer_only": True, "min_age": 18},
    "documents": ["Aadhaar Card", "Bank Passbook", "Land Record"],
    "benefits": "Rs 6,000 per year in three installments",
    "tags": ["farmers"],
}

SUKANYA_SCHEME = {
    "id": "sukanya-samriddhi",
    "name": "Sukanya Samriddhi Yojana",
    "category": "welfare",
    "criteria": {"genders": ["Female"], "categories": ["SC", "ST"], "student_only": True},
    "documents": ["Aadhaar Card"],
    "benefits": "Small savings scheme for the girl child",
    "tags": [],
}


def test_build_questions_core_set_is_deterministic():
    first = build_questions({"id": "x", "name": "X", "criteria": {}, "documents": []})
    second = build_questions({"id": "x", "name": "X", "criteria": {}, "documents": []})
    assert first == second
    ids = [q["id"] for q in first]
    assert ids[:8] == ["full_name", "age", "gender", "address", "state", "district", "annual_income", "phone"]
    assert ids[-1] == "consent"
    assert first[2]["type"] == "select" and first[2]["options"] == ["Male", "Female", "Other"]
    assert first[4]["options"][0] == "Andhra Pradesh" and "Uttar Pradesh" in first[4]["options"]
    assert first[-1]["type"] == "checkbox" and first[-1]["required"] is True
    assert all({"id", "label", "type", "required"} <= set(q) for q in first)


def test_build_questions_conditional_questions_from_scheme():
    pm_kisan = build_questions(PM_KISAN_SCHEME)
    ids = [q["id"] for q in pm_kisan]
    assert "occupation" in ids  # farmer_only
    assert "bank_account" in ids and "ifsc" in ids  # "Bank Passbook" document
    assert "land_details" in ids  # "Land Record" document
    assert "category" not in ids and "education" not in ids  # not requested

    sukanya = build_questions(SUKANYA_SCHEME)
    ids = [q["id"] for q in sukanya]
    assert "category" in ids and "education" in ids  # categories + student_only
    assert "bank_account" not in ids and "land_details" not in ids and "occupation" not in ids
    category = next(q for q in sukanya if q["id"] == "category")
    assert category["options"] == ["SC", "ST"]  # standard order filtered by scheme


def test_generate_application_letter_contains_answers():
    answers = {
        "full_name": "Sita Kumari", "age": 34, "gender": "Female",
        "address": "Village Rampur, Post Sikandra", "state": "Uttar Pradesh", "district": "Kanpur Dehat",
        "annual_income": 84000, "phone": "9876543210", "occupation": "Farmer",
        "bank_account": "1234567890", "ifsc": "SBIN0001234",
        "land_details": "Khasra 123/456, village Rampur, 1.5 acres", "consent": True,
    }
    application = generate_application(answers, PM_KISAN_SCHEME)

    assert application["applicant"]["full_name"] == "Sita Kumari"
    assert application["applicant"]["ifsc"] == "SBIN0001234"
    assert application["checklist"] == PM_KISAN_SCHEME["documents"]
    assert application["submitted_at"]

    letter = application["generated_text"]
    assert "Subject: Application for PM Kisan Samman Nidhi" in letter
    assert "Sita Kumari" in letter and "9876543210" in letter
    assert "Kanpur Dehat" in letter and "Uttar Pradesh" in letter
    assert "SBIN0001234" in letter and "Khasra 123/456" in letter
    assert "Agriculture Officer" in letter  # department inferred from category
    assert "Declaration" in letter and "true" in letter
