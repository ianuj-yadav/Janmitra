"""Deterministic keyword-based intent router (no LLM).

Routes a citizen message to one of ``eligibility`` | ``scheme_info`` |
``document_help`` | ``greeting`` | ``general``. English and a few Hindi
keywords are matched on word boundaries; the first rule (in priority order)
whose keywords hit wins, so mixed messages like "hi, am I eligible for
PM-Kisan?" route to the most specific intent.
"""

from __future__ import annotations

import re

INTENTS = ("eligibility", "scheme_info", "document_help", "greeting", "general")

# Priority order: most specific intent first; "general" is the fallback.
_RULES: tuple[tuple[str, tuple[str, ...]], ...] = (
    (
        "eligibility",
        (
            "eligibility", "eligible", "qualify", "qualified", "can i apply",
            "am i entitled", "can i get", "criteria", "पात्रता", "योग्यता", "पात्र",
        ),
    ),
    (
        "document_help",
        (
            "document", "documents", "aadhaar", "aadhar", "pan card", "pan",
            "certificate", "upload", "proof", "kyc",
            "दस्तावेज़", "प्रमाण पत्र", "आधार", "पैन", "कागज़",
        ),
    ),
    (
        "scheme_info",
        (
            "scheme", "schemes", "yojana", "benefit", "benefits", "pm kisan",
            "pm-kisan", "pmay", "ayushman", "mudra", "subsidy", "pension",
            "scholarship", "what is", "how to apply", "application process",
            "योजना", "लाभ", "किसान", "पेंशन", "छात्रवृत्ति",
        ),
    ),
    (
        "greeting",
        (
            "hi", "hello", "hey", "namaste", "namaskar", "good morning",
            "good afternoon", "good evening", "नमस्ते", "नमस्कार", "हैलो",
        ),
    ),
)


class AgentOrchestrator:
    """Keyword router used by the backend to pick the handling agent."""

    def route(self, message: str, profile: dict | None = None) -> dict:
        """Return ``{"intent": str, "reasoning": str}`` deterministically."""
        text = str(message or "").lower()
        for intent, keywords in _RULES:
            matched = [
                keyword
                for keyword in keywords
                if re.search(rf"\b{re.escape(keyword)}\b", text)
            ]
            if matched:
                reasoning = (
                    f"Matched {intent} keywords: " + ", ".join(matched[:5])
                )
                if profile:
                    context = ", ".join(
                        f"{key}={profile[key]}" for key in ("state", "occupation") if profile.get(key)
                    )
                    if context:
                        reasoning += f" (citizen context: {context})"
                return {"intent": intent, "reasoning": reasoning}
        return {
            "intent": "general",
            "reasoning": "No specific intent keywords matched; defaulting to general assistance.",
        }
