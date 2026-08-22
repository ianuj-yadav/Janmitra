"""Embedding abstraction for JanMitra AI (always 384 dimensions).

- :class:`SentenceTransformerEmbedder` — real multilingual embeddings via the
  optional ``sentence-transformers`` package (default model:
  ``paraphrase-multilingual-MiniLM-L12-v2``, 384 dims).
- :class:`HashingEmbedder` — deterministic, zero-dependency feature hashing of
  word tokens into 384 dims (used whenever the real model cannot be loaded).

:class:`get_embedder` tries the sentence-transformers path and silently falls
back to hashing on *any* failure (missing package, no model cache, offline).
"""

from __future__ import annotations

import hashlib
import math
import re
from functools import lru_cache
from typing import Protocol, runtime_checkable

from ai_engine.config import get_settings

EMBEDDING_DIM = 384

_TOKEN = re.compile(r"[a-z0-9\u0900-\u097f]+")


@runtime_checkable
class Embedder(Protocol):
    """Minimal interface every embedder must satisfy."""

    name: str

    def embed(self, texts: list[str]) -> list[list[float]]:  # pragma: no cover - protocol
        ...


def _tokens(text: str) -> list[str]:
    return _TOKEN.findall(text.lower())


class HashingEmbedder:
    """Deterministic 384-dim feature-hashing embedder (zero dependencies).

    Each word token (plus adjacent bigrams at half weight) is hashed with MD5;
    the hash picks an index in ``[0, 384)`` and a sign. Vectors are L2
    normalised. The same text always produces the same vector.
    """

    name = "hashing-384"

    def embed(self, texts: list[str]) -> list[list[float]]:
        return [self._embed_one(text) for text in texts]

    def _embed_one(self, text: str) -> list[float]:
        vec = [0.0] * EMBEDDING_DIM
        tokens = _tokens(text)
        for token in tokens:
            self._bump(vec, token, 1.0)
        for first, second in zip(tokens, tokens[1:]):
            self._bump(vec, first + "_" + second, 0.5)
        norm = math.sqrt(sum(value * value for value in vec)) or 1.0
        return [value / norm for value in vec]

    @staticmethod
    def _bump(vec: list[float], key: str, weight: float) -> None:
        digest = hashlib.md5(key.encode("utf-8")).hexdigest()
        index = int(digest[:8], 16) % EMBEDDING_DIM
        sign = 1.0 if int(digest[8:12], 16) % 2 == 0 else -1.0
        vec[index] += sign * weight


class SentenceTransformerEmbedder:
    """Real embeddings via the optional ``sentence-transformers`` package."""

    def __init__(self, model_name: str | None = None) -> None:
        self.model_name = model_name or get_settings().EMBEDDING_MODEL
        from sentence_transformers import SentenceTransformer  # guarded optional import

        self._model = SentenceTransformer(self.model_name)
        self.name = f"sentence-transformers:{self.model_name}"

    def embed(self, texts: list[str]) -> list[list[float]]:
        vectors = self._model.encode(texts, normalize_embeddings=True)
        return [[float(value) for value in vector] for vector in vectors]


@lru_cache
def get_embedder() -> Embedder:
    """Return the best available embedder; hashing fallback on any failure."""
    try:
        return SentenceTransformerEmbedder(get_settings().EMBEDDING_MODEL)  # type: ignore[return-value]
    except Exception:
        return HashingEmbedder()
