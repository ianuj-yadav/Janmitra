"""Speech-to-text via OpenAI Whisper (optional dependency).

Whisper needs the ``openai-whisper`` package installed; without it
:func:`transcribe` raises ``ValueError`` with an actionable message — there
is deliberately no fake offline fallback for speech.
"""

from __future__ import annotations

import os
import tempfile


def transcribe(audio_bytes: bytes, language: str = "en") -> dict:
    """Transcribe ``audio_bytes``; returns ``{"text": str, "engine": "whisper"}``.

    Raises:
        ValueError: if whisper is not installed (the only supported setup
            guarantee in offline environments).
    """
    try:
        import whisper  # guarded optional import
    except Exception as exc:
        raise ValueError("Speech recognition unavailable: install openai-whisper") from exc

    model = whisper.load_model("medium")

    suffix = ".wav"
    tmp_path = None
    try:
        with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as handle:
            handle.write(audio_bytes or b"")
            tmp_path = handle.name
        result = model.transcribe(
            tmp_path,
            language=None if (language or "").lower() in ("", "auto") else language,
        )
        return {"text": (result.get("text") or "").strip(), "engine": "whisper"}
    finally:
        if tmp_path:
            try:
                os.unlink(tmp_path)
            except OSError:
                pass
