"""Central configuration for the JanMitra AI engine.

Environment variables (or a ``.env`` file in the working directory):

- ``GEMINI_API_KEY``   — Google Gemini API key (enables GeminiProvider)
- ``OPENAI_API_KEY``   — OpenAI API key (enables OpenAIProvider)
- ``EMBEDDING_MODEL``  — sentence-transformers model name (default multilingual MiniLM)
- ``AI_PROVIDER``      — ``auto`` | ``gemini`` | ``openai`` | ``mock``

With ``AI_PROVIDER=auto`` the first provider whose library AND key are
available is used; if none is available the deterministic ``MockLLM`` is used,
so the engine always works offline.
"""

from __future__ import annotations

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict

VALID_PROVIDERS = ("auto", "gemini", "openai", "mock")


class Settings(BaseSettings):
    """Runtime settings, resolved from environment variables / .env file."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    GEMINI_API_KEY: str = ""
    OPENAI_API_KEY: str = ""
    EMBEDDING_MODEL: str = "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"
    AI_PROVIDER: str = "auto"


@lru_cache
def get_settings() -> Settings:
    """Return the cached singleton Settings instance."""
    return Settings()
