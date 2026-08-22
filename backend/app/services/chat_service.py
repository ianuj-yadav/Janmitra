"""Chat service: intent routing, RAG/eligibility answering, persistence.

Answers for the cacheable intents (``scheme_info`` / ``general`` /
``document_help``) go through a semantic cache keyed by language: a
near-duplicate question returns the earlier answer instantly (result flagged
``"cached": true``) while the chat messages are still logged. Eligibility
answers are profile-dependent and are never cached.

Requests without a bearer token are attributed to a shared guest user so
anonymous chats can still be persisted.
"""

from __future__ import annotations

import logging
import time
from datetime import datetime, timezone

from sqlalchemy.orm import Session

from app.models import ChatMessage, ChatSession, User
from app.services import ai_provider, eligibility_service

logger = logging.getLogger("janmitra.chat")

_PROFILE_KEYS = ("age", "gender", "annual_income", "occupation", "state", "category", "is_farmer", "is_student")

# Intents whose answers are scheme knowledge, not citizen-specific -> cacheable.
_CACHEABLE_INTENTS = frozenset({"scheme_info", "general", "document_help"})

_GUEST_EMAIL = "guest@janmitra.local"


def _profile_ready(profile: dict) -> bool:
    return any(profile.get(key) not in (None, False, "") for key in _PROFILE_KEYS)


def _translate(text: str, target_lang: str) -> str:
    if not text or (target_lang or "en").lower() == "en":
        return text
    try:
        result = ai_provider.translate_text(text, target_lang=target_lang.lower())
        return result.get("text") or text
    except Exception:
        return text


def guest_user(db: Session) -> User:
    """Get-or-create the shared guest account used for anonymous chats."""
    user = db.query(User).filter(User.email == _GUEST_EMAIL).first()
    if user is None:
        user = User(name="Guest", email=_GUEST_EMAIL, role="citizen")
        db.add(user)
        db.commit()
    return user


def get_or_create_session(db: Session, user: User, session_id: str | None, language: str) -> ChatSession:
    if session_id:
        session = db.get(ChatSession, session_id)
        if session is None or session.user_id != user.id or not session.is_active:
            raise ValueError("session not found")
        return session
    return ChatSession(user_id=user.id, title="New Conversation", language=language)


def handle_chat(
    db: Session,
    user: User | None,
    session_id: str | None,
    message: str,
    language: str,
) -> dict:
    """Route -> answer (eligibility, cached, or RAG) -> translate -> persist."""
    started = time.perf_counter()
    user = user or guest_user(db)

    session = get_or_create_session(db, user, session_id, language)
    db.add(session)
    db.flush()

    routing = ai_provider.get_orchestrator().route(message, user.profile_dict())
    intent = routing.get("intent", "general")

    profile = user.profile_dict()
    sources: list[dict] = []
    confidence = 0.0
    cached = False

    cache_key = f"{language}"
    cached_result = None
    if intent in _CACHEABLE_INTENTS:
        try:
            cached_result = ai_provider.get_semantic_cache().get(message, context_key=cache_key)
        except Exception:
            cached_result = None  # cache failures never break the chat

    if cached_result is not None:
        cached = True
        answer = cached_result.get("answer") or ""
        sources = cached_result.get("sources") or []
        confidence = float(cached_result.get("confidence") or 0.0)
    elif intent == "eligibility" and _profile_ready(profile):
        evaluation = eligibility_service.evaluate_profile(db, profile, user=user)
        answer = eligibility_service.build_answer(evaluation["results"])
        confidence = 0.9
        sources = [
            {"id": r.get("scheme_id"), "metadata": {"scheme": r.get("scheme_name")}, "kind": "eligibility"}
            for r in evaluation["results"][:5]
            if r.get("eligible")
        ]
    else:
        rag = ai_provider.rag_query(message)
        answer = rag.get("answer") or ""
        confidence = float(rag.get("confidence") or 0.0)
        sources = [
            {
                "id": s.get("id"),
                "score": s.get("score"),
                "metadata": s.get("metadata") or {},
                "text": (s.get("text") or "")[:280],
            }
            for s in rag.get("sources") or []
        ]
        if intent in _CACHEABLE_INTENTS:
            try:
                ai_provider.get_semantic_cache().put(
                    message,
                    context_key=cache_key,
                    result={"answer": answer, "sources": sources, "confidence": confidence},
                )
            except Exception:
                pass

    answer = _translate(answer, language)
    latency_ms = int((time.perf_counter() - started) * 1000)

    now = datetime.now(timezone.utc).replace(tzinfo=None)
    db.add(ChatMessage(session_id=session.id, role="user", content=message, created_at=now))
    assistant = ChatMessage(
        session_id=session.id,
        role="assistant",
        content=answer,
        sources=sources,
        intent=intent,
        confidence=confidence,
        latency_ms=latency_ms,
        created_at=now,
    )
    db.add(assistant)

    if session.title == "New Conversation":
        session.title = message[:80]
    session.last_message_at = now
    db.commit()

    return {
        "session_id": session.id,
        "message_id": assistant.id,
        "answer": answer,
        "sources": sources,
        "confidence": round(confidence, 3),
        "intent": intent,
        "routing": routing,
        "language": language,
        "latency_ms": latency_ms,
        "cached": cached,
    }


def session_messages(db: Session, user: User, session_id: str) -> list[ChatMessage]:
    session = db.get(ChatSession, session_id)
    if session is None or session.user_id != user.id:
        raise ValueError("session not found")
    return (
        db.query(ChatMessage)
        .filter(ChatMessage.session_id == session_id)
        .order_by(ChatMessage.created_at)
        .all()
    )
