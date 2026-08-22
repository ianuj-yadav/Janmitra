"""Analytics service: event logging and admin rollups."""

from __future__ import annotations

import csv
import io
import logging
from collections import Counter
from datetime import datetime, timedelta, timezone

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models import AnalyticsEvent, ChatMessage, Document, Scheme, User

logger = logging.getLogger("janmitra.analytics")


def log_event(db: Session, event_name: str, user_id: str | None = None, properties: dict | None = None) -> None:
    db.add(AnalyticsEvent(user_id=user_id, event_name=event_name, properties=properties or {}))
    db.commit()


def _start_of_today() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None, hour=0, minute=0, second=0, microsecond=0)


def summary(db: Session) -> dict:
    today = _start_of_today()
    total_users = db.query(User).count()
    active_schemes = db.query(Scheme).filter(Scheme.is_active.is_(True)).count()
    chats_today = db.query(ChatMessage).filter(ChatMessage.created_at >= today).count()
    chat_events = db.query(AnalyticsEvent).filter(AnalyticsEvent.event_name == "chat").all()

    latencies = [float(e.properties.get("latency_ms") or 0) for e in chat_events if e.properties.get("latency_ms")]
    confidences = [float(e.properties.get("confidence") or 0) for e in chat_events if e.properties.get("confidence") is not None]
    avg_latency = round(sum(latencies) / len(latencies), 1) if latencies else None
    avg_confidence = round(sum(confidences) / len(confidences), 3) if confidences else None

    searched = Counter()
    for event in db.query(AnalyticsEvent).filter(AnalyticsEvent.event_name == "scheme_search"):
        term = (event.properties or {}).get("q")
        if term:
            searched[term] += 1
    top_searched = [{"term": term, "count": count} for term, count in searched.most_common(5)]

    return {
        "total_users": total_users,
        "active_schemes": active_schemes,
        "chats_today": chats_today,
        "total_chat_messages": db.query(ChatMessage).count(),
        "top_searched": top_searched,
        "avg_response_time_ms": avg_latency,
        "avg_ai_confidence": avg_confidence,
        "documents_processed": db.query(Document).count(),
        "eligibility_checks": db.query(AnalyticsEvent).filter(AnalyticsEvent.event_name == "eligibility_check").count(),
    }


def top_states(db: Session, limit: int = 10) -> list[dict]:
    rows = (
        db.query(User.state, func.count(User.id))
        .filter(User.state.isnot(None))
        .group_by(User.state)
        .order_by(func.count(User.id).desc())
        .limit(limit)
        .all()
    )
    return [{"state": state, "users": count} for state, count in rows]


def usage_csv(db: Session, days: int = 30) -> str:
    """Per-day, per-event usage counts as CSV text."""
    cutoff = datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(days=days)
    rows = (
        db.query(
            func.date(AnalyticsEvent.created_at).label("day"),
            AnalyticsEvent.event_name,
            func.count(AnalyticsEvent.id),
        )
        .filter(AnalyticsEvent.created_at >= cutoff)
        .group_by("day", AnalyticsEvent.event_name)
        .order_by("day")
        .all()
    )
    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(["date", "event_name", "count"])
    for day, event_name, count in rows:
        writer.writerow([day, event_name, count])
    return buffer.getvalue()
