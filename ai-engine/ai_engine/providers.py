"""LLM provider abstraction for JanMitra AI.

Every provider implements::

    generate(system: str, user: str, context: str = "") -> str

and exposes a ``.name`` attribute.

Selection order (via ``AI_PROVIDER`` setting):

- ``gemini`` — Google ``google-generativeai`` package + ``GEMINI_API_KEY``
- ``openai`` — ``openai`` package + ``OPENAI_API_KEY``
- ``mock``   — deterministic offline MockLLM (always available)
- ``auto``   — first available provider, else MockLLM

All third-party imports happen inside try blocks so a missing library never
breaks import; there are no network calls at import time.
"""

from __future__ import annotations

import re
from functools import lru_cache
from typing import Protocol, runtime_checkable

from ai_engine.config import get_settings

FALLBACK_ANSWER = (
    "I don't have verified information on this. Please check the official "
    "portal or visit your nearest Common Service Centre (CSC)."
)


@runtime_checkable
class LLM(Protocol):
    """Minimal interface every LLM provider must satisfy."""

    name: str

    def generate(self, system: str, user: str, context: str = "") -> str:  # pragma: no cover - protocol
        ...


def _compose_prompt(system: str, user: str, context: str) -> str:
    """Deterministically combine the three inputs into one prompt string."""
    parts = [system.strip()]
    if context and context.strip():
        parts.append("CONTEXT (the only verified facts you may use):\n" + context.strip())
    parts.append("QUESTION: " + user.strip())
    return "\n\n".join(parts)


class GeminiProvider:
    """Google Gemini via the ``google-generativeai`` package."""

    name = "gemini-2.5-flash"

    def __init__(self, api_key: str | None = None) -> None:
        key = api_key or get_settings().GEMINI_API_KEY
        if not key:
            raise RuntimeError("GeminiProvider unavailable: GEMINI_API_KEY is not set")
        try:
            import google.generativeai as genai  # guarded optional import
        except Exception as exc:  # pragma: no cover - depends on optional lib
            raise RuntimeError("GeminiProvider unavailable: google-generativeai not installed") from exc
        genai.configure(api_key=key)
        self._model = genai.GenerativeModel(self.name)

    def generate(self, system: str, user: str, context: str = "") -> str:
        response = self._model.generate_content(_compose_prompt(system, user, context))
        return (getattr(response, "text", "") or "").strip()


class OpenAIProvider:
    """OpenAI chat completions via the ``openai`` package."""

    name = "gpt-4o"

    def __init__(self, api_key: str | None = None) -> None:
        key = api_key or get_settings().OPENAI_API_KEY
        if not key:
            raise RuntimeError("OpenAIProvider unavailable: OPENAI_API_KEY is not set")
        try:
            from openai import OpenAI  # guarded optional import
        except Exception as exc:  # pragma: no cover - depends on optional lib
            raise RuntimeError("OpenAIProvider unavailable: openai not installed") from exc
        self._client = OpenAI(api_key=key)

    def generate(self, system: str, user: str, context: str = "") -> str:
        response = self._client.chat.completions.create(
            model=self.name,
            temperature=0.2,
            max_tokens=1024,
            messages=[
                {
                    "role": "system",
                    "content": system.strip()
                    + "\nAnswer ONLY from the CONTEXT provided by the user message.",
                },
                {"role": "user", "content": _compose_prompt("", user, context)},
            ],
        )
        return (response.choices[0].message.content or "").strip()


class MockLLM:
    """Deterministic offline fallback LLM.

    Composes an extractive answer from the ``context`` string alone: the
    sentences most relevant to the question (keyword overlap) are selected and
    returned with scheme citations. With no context it returns the standard
    anti-hallucination refusal. It never makes a network call and never raises.
    """

    name = "mock"

    _MAX_SENTENCES = 3
    _SENTENCE_SPLIT = re.compile(r"(?<=[.!?])\s+|\n+")
    _TOKEN = re.compile(r"[a-z0-9\u0900-\u097f]+")
    _STOPWORDS = frozenset(
        "a an the is are was were do does did what when where which who how why can "
        "i me my we you your for to of in on at and or with about please tell give "
        "क्या कैसे कौन सा सी का की के में है हैं और या".split()
    )

    def generate(self, system: str, user: str, context: str = "") -> str:
        try:
            if not context or not context.strip():
                return FALLBACK_ANSWER

            question_tokens = {
                tok
                for tok in self._TOKEN.findall(user.lower())
                if len(tok) > 2 and tok not in self._STOPWORDS
            }
            if not question_tokens:
                question_tokens = set(self._TOKEN.findall(user.lower()))

            candidates: list[str] = []
            for line in context.splitlines():
                line = line.strip()
                if not line or re.match(r"^\[\d+\]", line):  # skip [n] doc headers
                    continue
                candidates.extend(s.strip() for s in self._SENTENCE_SPLIT.split(line) if s.strip())
            if not candidates:
                candidates = [context.strip()[:400]]

            scored: list[tuple[int, int, str]] = []
            for idx, sentence in enumerate(candidates):
                tokens = set(self._TOKEN.findall(sentence.lower()))
                scored.append((len(question_tokens & tokens), -idx, sentence))

            top = [s for score, _, s in sorted(scored, reverse=True) if score > 0][: self._MAX_SENTENCES]
            if not top:
                top = candidates[: self._MAX_SENTENCES]

            answer = "Based on the verified information available: " + " ".join(top)

            schemes = []
            for match in re.findall(r"scheme\s*[=:]\s*([^\n,\]]+)", context, flags=re.IGNORECASE):
                name = match.strip()
                if name and name not in schemes:
                    schemes.append(name)
            if schemes:
                answer += " (Source: " + ", ".join(schemes[:2]) + ")"
            return answer
        except Exception:  # never crash — the mock is the last line of defence
            return FALLBACK_ANSWER


@lru_cache
def get_llm() -> LLM:
    """Return the configured LLM, falling back to MockLLM when needed."""
    settings = get_settings()
    provider = (settings.AI_PROVIDER or "auto").strip().lower()
    if provider not in ("auto", "gemini", "openai", "mock"):
        provider = "auto"

    if provider == "mock":
        return MockLLM()

    factories = {
        "gemini": GeminiProvider,
        "openai": OpenAIProvider,
    }

    if provider in factories:
        try:
            return factories[provider]()  # type: ignore[return-value]
        except Exception:
            return MockLLM()

    # auto: first available provider, else the deterministic mock.
    for factory in (GeminiProvider, OpenAIProvider):
        try:
            return factory()  # type: ignore[return-value]
        except Exception:
            continue
    return MockLLM()
