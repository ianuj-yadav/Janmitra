"""Eligibility service: profile -> scheme verdicts via ai_engine rules engine."""

from __future__ import annotations

import logging
from datetime import datetime, timezone

from sqlalchemy.orm import Session

from app.models import EligibilityCheck, User
from app.services import ai_provider
from app.services.scheme_service import active_scheme_dicts

logger = logging.getLogger("janmitra.eligibility")


def evaluate_profile(
    db: Session,
    profile: dict,
    user: User | None = None,
    persist: bool = True,
) -> dict:
    """Run the deterministic eligibility engine and persist the check."""
    from app.services.ai_provider import AIEngineUnavailable

    try:
        schemes = active_scheme_dicts(db)
        results = ai_provider.check_eligibility(profile, schemes)
    except AIEngineUnavailable:
        raise
    except Exception as exc:  # corrupted criteria etc. — never 500 the route
        logger.exception("eligibility engine failed: %s", exc)
        results = []

    eligible_count = sum(1 for r in results if r.get("eligible"))
    check_id = None
    if persist:
        check = EligibilityCheck(
            user_id=user.id if user else None,
            profile_snapshot=profile,
            results=results,
            schemes_evaluated=len(results),
            eligible_count=eligible_count,
        )
        db.add(check)
        db.commit()
        check_id = check.id

    return {
        "check_id": check_id,
        "profile": profile,
        "schemes_evaluated": len(results),
        "eligible_count": eligible_count,
        "results": results,
        "created_at": datetime.now(timezone.utc).isoformat() + "Z",
    }


def build_answer(results: list[dict], limit: int = 5) -> str:
    """Human-readable chat answer summarising eligibility verdicts."""
    eligible = [r for r in results if r.get("eligible")]
    if eligible:
        lines = ["Based on your profile, you appear eligible for:"]
        for r in eligible[:limit]:
            line = f"- {r['scheme_name']}"
            if r.get("benefits"):
                line += f" — {r['benefits']}"
            missing = r.get("missing_documents") or []
            if missing:
                line += f" (documents needed: {', '.join(missing)})"
            lines.append(line)
        first_url = eligible[0].get("apply_url")
        if first_url:
            lines.append(f"You can start with {eligible[0]['scheme_name']} at {first_url}")
        return "\n".join(lines)

    near = sorted(results, key=lambda r: -float(r.get("match_score") or 0))[:3]
    if near:
        lines = ["You are not fully eligible for the schemes I checked, but the closest matches are:"]
        for r in near:
            reasons = [x for x in (r.get("reasons") or []) if x][:2]
            suffix = f" ({'; '.join(reasons)})" if reasons else ""
            lines.append(f"- {r['scheme_name']} — {int(round(float(r.get('match_score') or 0) * 100))}% match{suffix}")
        lines.append(
            "You can also update your profile so I can check more schemes for you."
        )
        return "\n".join(lines)
    return "I could not evaluate any schemes against your profile. Please complete your profile first."
