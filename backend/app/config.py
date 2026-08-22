"""Backend configuration (pydantic-settings, env driven)."""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

# Repo root: backend/app/config.py -> parents[2] == JanMitra-AI/
REPO_ROOT = Path(__file__).resolve().parents[2]
BACKEND_ROOT = Path(__file__).resolve().parents[1]

AI_ENGINE_ROOT = REPO_ROOT / "ai-engine"
DATASETS_DIR = REPO_ROOT / "datasets"

# Demo OTP used by /auth/register -> /auth/verify-otp (no SMS gateway in dev).
DEMO_OTP_CODE = "123456"


class Settings(BaseSettings):
    """Runtime settings resolved from environment variables (or backend/.env)."""

    model_config = SettingsConfigDict(
        env_file=str(BACKEND_ROOT / ".env"),
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    APP_NAME: str = "JanMitra AI Backend"
    VERSION: str = "1.0.0"
    API_V1_PREFIX: str = "/api/v1"

    # Zero-setup dev default; override with DATABASE_URL for Postgres.
    DATABASE_URL: str = "sqlite:///./janmitra.db"

    SECRET_KEY: str = "dev-secret-change-me-in-production"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7

    FRONTEND_URL: str = "http://localhost:3000"

    # Where uploaded citizen documents are stored (default: backend/uploads).
    UPLOAD_DIR: str = ""

    # RAG embedder selection: "hashing" (default, zero-dependency, never
    # downloads a model) or "auto" (best available, may load a local
    # sentence-transformers model).
    RAG_EMBEDDER: str = "hashing"
    RAG_TOP_K: int = 5

    # Where the RAG index (rag_index.json) persists between boots; empty means
    # the default ai-engine/.cache (in-memory only when set to "none").
    RAG_CACHE_DIR: str = ""

    SCHEMES_JSON_PATH: str = ""
    KNOWLEDGE_MD_PATH: str = ""

    @property
    def upload_dir(self) -> Path:
        if self.UPLOAD_DIR:
            return Path(self.UPLOAD_DIR)
        return BACKEND_ROOT / "uploads"

    @property
    def rag_cache_dir(self) -> Path | None:
        if self.RAG_CACHE_DIR.lower() == "none":
            return None
        if self.RAG_CACHE_DIR:
            return Path(self.RAG_CACHE_DIR)
        return AI_ENGINE_ROOT / ".cache"

    @property
    def schemes_json_path(self) -> Path:
        if self.SCHEMES_JSON_PATH:
            return Path(self.SCHEMES_JSON_PATH)
        return DATASETS_DIR / "schemes" / "schemes.json"

    @property
    def knowledge_md_path(self) -> Path:
        if self.KNOWLEDGE_MD_PATH:
            return Path(self.KNOWLEDGE_MD_PATH)
        return DATASETS_DIR / "knowledge" / "schemes_knowledge.md"


@lru_cache
def get_settings() -> Settings:
    """Return the cached settings singleton."""
    return Settings()
