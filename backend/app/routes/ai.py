"""AI routes: chat (JSON + SSE stream), translate, transcribe, eligibility, summarize."""

from __future__ import annotations

import asyncio
import json

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user, get_optional_user
from app.middleware.rate_limit import rate_limit
from app.models import User
from app.schemas import ChatRequest, EligibilityRequest, SummarizeRequest, TranslateRequest
from app.services import ai_provider, analytics_service, chat_service, eligibility_service
from app.services.ai_provider import AIEngineUnavailable

router = APIRouter(prefix="/ai", tags=["ai"])

_LANGUAGES = {"en", "hi", "bn", "ta", "te", "mr", "gu", "kn", "ml", "pa", "or"}


def _ai_unavailable() -> HTTPException:
    return HTTPException(
        status_code=503,
        detail={
            "code": "AI_UNAVAILABLE",
            "message": "The AI engine is not available on this server. Start with ai-engine/ on sys.path.",
        },
    )


def _sse(event: str, data: dict) -> str:
    """One server-sent event frame: ``event: <name>\\ndata: <json>\\n\\n``."""
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


@router.post("/chat", dependencies=[Depends(rate_limit("chat"))])
def chat(
    payload: ChatRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    language = (payload.language or "en").lower()
    if language not in _LANGUAGES:
        raise HTTPException(status_code=422, detail=f"Unsupported language: {language}")
    try:
        result = chat_service.handle_chat(db, user, payload.session_id, payload.message, language)
    except AIEngineUnavailable:
        raise _ai_unavailable()
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    analytics_service.log_event(
        db,
        "chat",
        user_id=user.id,
        properties={
            "intent": result["intent"],
            "confidence": result["confidence"],
            "latency_ms": result["latency_ms"],
            "language": language,
            "session_id": result["session_id"],
        },
    )
    return result


@router.post("/chat/stream", dependencies=[Depends(rate_limit("chat"))])
async def chat_stream(
    payload: ChatRequest,
    user: User | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
) -> StreamingResponse:
    """Same chat pipeline as ``POST /ai/chat``, delivered as an SSE stream.

    Event sequence: ``meta`` (session/intent/cached) -> many ``delta``
    ({"text": "..."} word groups of ~1-3 words) -> ``sources`` (empty for the
    eligibility intent) -> ``done``. Auth is optional (anonymous chats are
    attributed to the guest account).
    """
    language = (payload.language or "en").lower()
    if language not in _LANGUAGES:
        raise HTTPException(status_code=422, detail=f"Unsupported language: {language}")
    try:
        result = await asyncio.to_thread(
            chat_service.handle_chat, db, user, payload.session_id, payload.message, language
        )
    except AIEngineUnavailable:
        raise _ai_unavailable()
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    analytics_service.log_event(
        db,
        "chat",
        user_id=user.id if user else None,
        properties={
            "intent": result["intent"],
            "confidence": result["confidence"],
            "latency_ms": result["latency_ms"],
            "language": language,
            "session_id": result["session_id"],
            "stream": True,
            "cached": result["cached"],
        },
    )

    answer: str = result["answer"] or ""
    # Eligibility verdicts are profile-specific; the frontend renders them
    # without a source panel, so the sources event stays empty.
    sources = [] if result["intent"] == "eligibility" else result["sources"]

    async def event_stream():
        yield _sse(
            "meta",
            {"session_id": result["session_id"], "intent": result["intent"], "cached": result["cached"]},
        )
        # word groups of up to 3 tokens, joined back with single spaces
        words = answer.split(" ")
        for start in range(0, len(words), 3):
            yield _sse("delta", {"text": " ".join(words[start : start + 3])})
            await asyncio.sleep(0.01)
        yield _sse("sources", {"sources": sources, "confidence": result["confidence"]})
        yield _sse("done", {"session_id": result["session_id"]})

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@router.get("/chat/sessions/{session_id}/messages")
def chat_messages(
    session_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    try:
        messages = chat_service.session_messages(db, user, session_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    return {
        "session_id": session_id,
        "items": [
            {
                "id": m.id,
                "role": m.role,
                "content": m.content,
                "sources": m.sources or [],
                "intent": m.intent,
                "confidence": m.confidence,
                "created_at": m.created_at.isoformat() + "Z" if m.created_at else None,
            }
            for m in messages
        ],
        "total": len(messages),
    }


@router.post("/translate", dependencies=[Depends(rate_limit("ai"))])
def translate(payload: TranslateRequest) -> dict:
    try:
        result = ai_provider.translate_text(
            payload.text, target_lang=payload.target_lang, source_lang=payload.source_lang
        )
    except AIEngineUnavailable:
        raise _ai_unavailable()
    return {"text": result.get("text"), "target_lang": result.get("target_lang"), "engine": result.get("engine")}


@router.post("/transcribe", dependencies=[Depends(rate_limit("ai"))])
async def transcribe(
    audio: UploadFile = File(...),
    language: str = Form("en"),
    user: User = Depends(get_current_user),
) -> dict:
    data = await audio.read()
    if not data:
        raise HTTPException(status_code=422, detail="Empty audio file")
    try:
        result = ai_provider.transcribe(data, language)
    except AIEngineUnavailable:
        raise _ai_unavailable()
    except ValueError as exc:
        # Whisper missing / unusable -> 503 with JSON body (per contract).
        raise HTTPException(status_code=503, detail={"code": "SPEECH_UNAVAILABLE", "message": str(exc)})
    return {"text": result.get("text"), "engine": result.get("engine"), "language": language}


@router.post("/eligibility", dependencies=[Depends(rate_limit("ai"))])
def eligibility(payload: EligibilityRequest, db: Session = Depends(get_db)) -> dict:
    """Works without auth (anonymous profile check)."""
    try:
        return eligibility_service.evaluate_profile(db, payload.profile.model_dump(), user=None)
    except AIEngineUnavailable:
        raise _ai_unavailable()


@router.post("/summarize", dependencies=[Depends(rate_limit("ai"))])
def summarize(payload: SummarizeRequest) -> dict:
    try:
        summary = ai_provider.summarize_text(payload.text)
        if (payload.language or "en").lower() != "en":
            summary = ai_provider.translate_text(summary, target_lang=payload.language.lower()).get("text") or summary
    except AIEngineUnavailable:
        raise _ai_unavailable()
    return {"summary": summary, "language": payload.language or "en"}
