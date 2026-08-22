"""Tests for the JanMitra AI engine.

Runs with only the required dependencies installed (numpy +
pydantic-settings + pytest): every optional provider is expected to fall
back to its deterministic offline implementation.
"""

from __future__ import annotations

import re

import pytest

from ai_engine.agents.orchestrator import AgentOrchestrator
from ai_engine.config import Settings, get_settings
from ai_engine.embeddings import EMBEDDING_DIM, HashingEmbedder, get_embedder
from ai_engine.eligibility.engine import check_eligibility
from ai_engine.ocr.extractor import extract_document, sample_documents_dir
from ai_engine.providers import FALLBACK_ANSWER, MockLLM, get_llm
from ai_engine.rag.chunker import chunk_text
from ai_engine.rag.pipeline import get_rag_pipeline
from ai_engine.translation.translator import OfflineTranslator, translate_text

# --------------------------------------------------------------------- config


def test_settings_defaults():
    settings = Settings()
    assert settings.AI_PROVIDER == "auto"
    assert (
        settings.EMBEDDING_MODEL
        == "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"
    )
    assert get_settings() is get_settings()  # cached singleton


# ------------------------------------------------------------------ embeddings


def test_hashing_embedder_deterministic_and_384_dims():
    embedder = HashingEmbedder()
    first = embedder.embed(["pm kisan farmer scheme"])
    second = embedder.embed(["pm kisan farmer scheme"])
    assert first == second                     # deterministic
    assert len(first) == 1 and len(first[0]) == EMBEDDING_DIM == 384
    assert any(abs(v) > 1e-9 for v in first[0])  # not the zero vector

    other = embedder.embed(["ayushman bharat health insurance"])
    assert other != first                      # different text -> different vector


def test_get_embedder_shape():
    embedder = get_embedder()
    vectors = embedder.embed(["hello world", "योजना"])
    assert len(vectors) == 2
    assert all(len(vector) == EMBEDDING_DIM for vector in vectors)


# --------------------------------------------------------------------- chunker


def test_chunker_overlap():
    words = [f"word{i}" for i in range(1200)]
    text = " ".join(words)
    chunks = chunk_text(text, chunk_size=512, chunk_overlap=50)

    assert len(chunks) > 1
    for chunk in chunks:
        assert len(chunk.split()) <= 512

    first_tail = chunks[0].split()[-50:]   # last 50 words of chunk 0
    second_head = chunks[1].split()[:50]   # first 50 words of chunk 1
    assert first_tail == second_head       # 50-token overlap preserved

    assert " ".join(chunks) .count("word0") == 1  # full text still covered
    assert chunks[-1].split()[-1] == "word1199"


def test_chunker_short_text_single_chunk():
    assert chunk_text("PM Kisan gives Rs 6000 per year.") == [
        "PM Kisan gives Rs 6000 per year."
    ]
    assert chunk_text("   ") == []


# ------------------------------------------------------------------ eligibility

PM_KISAN = {
    "id": "pm-kisan",
    "name": "PM-Kisan Samman Nidhi",
    "description": "Income support for landholding farmer families.",
    "criteria": {"farmer_only": True, "min_age": 18},
    "documents": ["Aadhaar card", "Land records"],
    "benefits": "Rs 6,000 per year in three instalments",
    "apply_url": "https://pmkisan.gov.in",
    "deadline": None,
}

PMAY_GRAMIN = {
    "id": "pmay-gramin",
    "name": "PM Awas Yojana - Gramin",
    "description": "Rural housing assistance for low-income households.",
    "criteria": {"max_income": 180000, "min_age": 21},
    "documents": ["Aadhaar card", "Income certificate"],
    "benefits": "Housing assistance of Rs 1.20 lakh",
    "apply_url": "https://pmayg.nic.in",
    "deadline": "31/03/2027",
}

FARMER_PROFILE_LOW_INCOME = {
    "age": 35,
    "gender": "male",
    "annual_income": 60000.0,
    "occupation": "farmer",
    "state": "Uttar Pradesh",
    "category": "GEN",
    "education": "10th",
    "disability": False,
    "disability_percent": 0,
    "is_farmer": True,
    "is_student": False,
}

RICH_PROFILE = dict(FARMER_PROFILE_LOW_INCOME, annual_income=900000.0)


def test_farmer_low_income_eligible_for_pm_kisan():
    results = check_eligibility(FARMER_PROFILE_LOW_INCOME, [PM_KISAN])
    assert len(results) == 1
    verdict = results[0]
    assert verdict["scheme_id"] == "pm-kisan"
    assert verdict["eligible"] is True
    assert verdict["match_score"] == 1.0
    assert verdict["missing_documents"] == PM_KISAN["documents"]
    assert verdict["apply_url"] == "https://pmkisan.gov.in"


def test_high_income_ineligible_for_pmay_gramin():
    results = check_eligibility(RICH_PROFILE, [PMAY_GRAMIN])
    verdict = results[0]
    assert verdict["scheme_id"] == "pmay-gramin"
    assert verdict["eligible"] is False
    assert verdict["match_score"] < 1.0
    assert any("exceeds" in reason for reason in verdict["reasons"])
    assert verdict["deadline"] == "31/03/2027"


def test_non_farmer_ineligible_for_pm_kisan_and_sorting():
    profile = dict(FARMER_PROFILE_LOW_INCOME, is_farmer=False)
    results = check_eligibility(profile, [PM_KISAN, PMAY_GRAMIN])
    assert results[0]["scheme_id"] == "pmay-gramin"   # eligible sorts first
    pm_kisan = next(r for r in results if r["scheme_id"] == "pm-kisan")
    assert pm_kisan["eligible"] is False
    assert any("farmer" in reason.lower() for reason in pm_kisan["reasons"])


def test_available_documents_reduce_missing():
    profile = dict(
        FARMER_PROFILE_LOW_INCOME, available_documents=["aadhaar card"]
    )
    verdict = check_eligibility(profile, [PM_KISAN])[0]
    assert verdict["eligible"] is True
    assert verdict["missing_documents"] == ["Land records"]


def test_eligibility_is_deterministic():
    first = check_eligibility(FARMER_PROFILE_LOW_INCOME, [PM_KISAN, PMAY_GRAMIN])
    second = check_eligibility(FARMER_PROFILE_LOW_INCOME, [PM_KISAN, PMAY_GRAMIN])
    assert first == second


# ------------------------------------------------------------------- providers


def test_mock_llm_answers_from_context():
    llm = MockLLM()
    context = (
        "[1] doc=pmkisan-faq scheme=PM-Kisan\n"
        "PM Kisan provides Rs 6,000 per year to landholding farmer families "
        "in three instalments of Rs 2,000 each."
    )
    answer = llm.generate(
        system="You are JanMitra, an assistant for Indian government schemes.",
        user="What does PM Kisan give?",
        context=context,
    )
    assert "6,000" in answer
    assert "PM-Kisan" in answer          # cites the scheme
    assert llm.generate("s", "same question", context) == answer  # deterministic


def test_mock_llm_refuses_without_context():
    llm = MockLLM()
    assert llm.generate("system", "What does PM Kisan give?", context="") == FALLBACK_ANSWER
    assert "don't have verified information" in FALLBACK_ANSWER


def test_get_llm_returns_usable_provider(monkeypatch):
    import ai_engine.providers as providers

    # hermetic: force settings regardless of the machine's env/.env
    monkeypatch.setattr(providers, "get_settings", lambda: Settings(AI_PROVIDER="mock"))
    llm = providers.get_llm.__wrapped__()
    assert llm.name == "mock"
    out = llm.generate("system", "hello", context="Scheme: Demo. Demo scheme helps farmers.")
    assert isinstance(out, str) and out  # never crashes, returns a string

    # auto mode without optional libraries installed degrades to the mock
    monkeypatch.setattr(providers, "get_settings", lambda: Settings(AI_PROVIDER="auto"))
    auto = providers.get_llm.__wrapped__()

    def _importable(module: str) -> bool:
        import importlib.util

        return importlib.util.find_spec(module) is not None

    if not (_importable("google.generativeai") or _importable("openai")):
        assert auto.name == "mock"


# --------------------------------------------------------------------- RAG


def test_rag_pipeline_query_over_ingested_doc():
    pipeline = get_rag_pipeline(embedder=HashingEmbedder(), llm=MockLLM())
    pipeline.ingest(
        [
            {
                "id": "t1",
                "text": "PM Kisan gives Rs 6000 per year to landholding farmer families.",
                "metadata": {"scheme": "PM-Kisan"},
            }
        ]
    )
    result = pipeline.query("What does PM Kisan give?")

    assert set(result) == {"answer", "sources", "confidence", "llm", "retriever"}
    assert "6000" in result["answer"]
    assert result["sources"] and result["sources"][0]["id"] == "t1"
    assert result["sources"][0]["metadata"]["scheme"] == "PM-Kisan"
    assert 0.0 <= result["confidence"] <= 1.0
    assert result["llm"] == "mock"
    assert result["retriever"] == "hybrid-bm25+vector-rrf"


def test_rag_pipeline_filters_by_metadata():
    pipeline = get_rag_pipeline(embedder=HashingEmbedder(), llm=MockLLM())
    pipeline.ingest(
        [
            {"id": "kisan", "text": "PM Kisan gives Rs 6000 per year to farmers.", "metadata": {"scheme": "PM-Kisan"}},
            {"id": "jay", "text": "Ayushman Bharat PM-JAY gives Rs 5 lakh health cover per family per year.", "metadata": {"scheme": "PM-JAY"}},
        ]
    )
    result = pipeline.query("health cover", k=5, filter={"scheme": "PM-JAY"})
    assert [s["id"] for s in result["sources"]] == ["jay"]


def test_rag_pipeline_empty_refuses():
    pipeline = get_rag_pipeline(embedder=HashingEmbedder(), llm=MockLLM())
    result = pipeline.query("anything")
    assert result["sources"] == []
    assert "don't have verified information" in result["answer"]


def test_rag_ingest_dedupes_unchanged_docs():
    pipeline = get_rag_pipeline(embedder=HashingEmbedder(), llm=MockLLM())
    doc = {"id": "d1", "text": "Mudra loan gives up to Rs 10 lakh for small businesses.", "metadata": {}}
    pipeline.ingest([doc])
    before = len(pipeline._chunks)
    pipeline.ingest([doc])  # identical id + hash -> skipped
    assert len(pipeline._chunks) == before


# ---------------------------------------------------------------- translation


def test_offline_translator_translates_government_terms():
    translator = OfflineTranslator()
    result = translator.translate("government scheme for farmer", "hi")
    assert result["engine"] == "offline-dictionary"
    assert result["target_lang"] == "hi"
    assert "योजना" in result["text"] and "किसान" in result["text"]
    assert re.search(r"सरकार", result["text"])


def test_translate_text_fallback_shape():
    result = translate_text("please check your documents and apply", "hi")
    assert set(result) == {"text", "target_lang", "engine"}
    assert result["target_lang"] == "hi"
    assert result["engine"] in {"offline-dictionary", "deep-translator"}
    if result["engine"] == "offline-dictionary":
        assert "दस्तावेज़" in result["text"] and "आवेदन" in result["text"]


def test_translate_text_identity_for_same_language():
    result = translate_text("hello", "en", source_lang="en")
    assert result == {"text": "hello", "target_lang": "en", "engine": "identity"}


# ------------------------------------------------------------------------ OCR


def _sample_bytes(name: str) -> bytes:
    sample_dir = sample_documents_dir()
    assert sample_dir is not None, "datasets/sample_documents not found"
    return (sample_dir / name).read_bytes()


def test_demo_ocr_extracts_aadhaar_fields():
    data = _sample_bytes("sample_aadhaar.txt")
    result = extract_document(data, "sample_aadhaar.txt", "aadhaar")
    assert result["doc_type"] == "aadhaar"
    assert result["engine"] == "demo"          # pytesseract not installed here
    assert abs(result["confidence"] - 0.72) < 1e-9
    assert result["fields"]["name"] == "Demo User"
    assert result["fields"]["gender"] == "Male"
    assert result["fields"]["dob"] == "01/01/1990"
    assert result["fields"]["aadhaar_number"].endswith("4321")
    assert "Demo User" in result["raw_text"]


def test_demo_ocr_extracts_pan_fields():
    data = _sample_bytes("sample_pan.txt")
    result = extract_document(data, "sample_pan.txt", "pan")
    assert result["fields"]["pan_number"] == "ABCDE1234F"
    assert result["fields"]["fathers_name"] == "Demo Parent"
    assert re.fullmatch(r"[A-Z]{5}\d{4}[A-Z]", result["fields"]["pan_number"])


def test_demo_ocr_extracts_certificate_and_land_record():
    income = extract_document(_sample_bytes("sample_income_certificate.txt"), "f.txt", "income_certificate")
    assert income["fields"]["annual_income"] == "Rs 84,000"
    assert income["fields"]["valid_until"] == "09/03/2027"

    caste = extract_document(_sample_bytes("sample_caste_certificate.txt"), "f.txt", "caste_certificate")
    assert caste["fields"]["category"] == "OBC"

    land = extract_document(_sample_bytes("sample_land_record.txt"), "f.txt", "land_record")
    assert land["fields"]["khasra_number"] == "123/456"
    assert land["fields"]["village"] == "Sample Village"


def test_demo_ocr_never_crashes_on_garbage():
    result = extract_document(b"\x89PNG\r\x1a\n garbage \xff", "upload.png", "aadhaar")
    assert result["engine"] == "demo"
    assert isinstance(result["fields"], dict)


# ----------------------------------------------------------------- orchestrator


def test_orchestrator_routes_intents():
    router = AgentOrchestrator()
    assert router.route("hello")["intent"] == "greeting"
    assert router.route("Am I eligible for PM-Kisan?")["intent"] == "eligibility"
    assert router.route("Which documents do I need for a ration card?")["intent"] == "document_help"
    assert router.route("What is the Ayushman Bharat scheme?")["intent"] == "scheme_info"
    assert router.route("tell me about the weather")["intent"] == "general"
    routed = router.route("am I eligible?", {"state": "Bihar", "occupation": "farmer"})
    assert routed["intent"] == "eligibility"
    assert "eligibility" in routed["reasoning"]


# ---------------------------------------------------------------- speech (raises)


def test_transcribe_unavailable_raises_value_error():
    from ai_engine.speech.transcriber import transcribe

    try:
        import whisper  # noqa: F401

        pytest.skip("whisper installed; unavailable-path not testable here")
    except Exception:
        pass

    with pytest.raises(ValueError, match="install openai-whisper"):
        transcribe(b"fake-bytes")
