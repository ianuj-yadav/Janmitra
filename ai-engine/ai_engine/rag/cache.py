"""Semantic answer cache: near-duplicate questions resolve to cached results.

Embeds each question with the same embedder used by the RAG pipeline (fetched
once at construction) and reports a hit when the incoming question has cosine
similarity >= 0.90 against a cached question stored under the same
``context_key`` (callers partition the cache, e.g. per language). Entries are
bounded (max 500, oldest evicted) and expire after a TTL (default 30 minutes).
All operations are guarded by a lock, so the cache is thread-safe.
"""

from __future__ import annotations

import copy
import threading
import time

import numpy as np

from ai_engine.embeddings import Embedder, get_embedder

DEFAULT_MAX_ENTRIES = 500
DEFAULT_TTL_SECONDS = 30 * 60.0
DEFAULT_SIMILARITY_THRESHOLD = 0.90


def _cosine(first: list[float], second: list[float]) -> float:
    a = np.asarray(first, dtype=np.float64)
    b = np.asarray(second, dtype=np.float64)
    norm = float(np.linalg.norm(a) * np.linalg.norm(b))
    if norm == 0.0:
        return 0.0
    return float(np.dot(a, b) / norm)


class SemanticCache:
    """Thread-safe embedding-similarity cache of question -> result dicts."""

    def __init__(
        self,
        embedder: Embedder | None = None,
        max_entries: int = DEFAULT_MAX_ENTRIES,
        ttl_seconds: float = DEFAULT_TTL_SECONDS,
        similarity_threshold: float = DEFAULT_SIMILARITY_THRESHOLD,
    ) -> None:
        self._embedder = embedder or get_embedder()
        self._max_entries = max(1, max_entries)
        self._ttl_seconds = ttl_seconds
        self._threshold = similarity_threshold
        self._lock = threading.Lock()
        # context_key -> list of {question, vector, result, stored_at}
        self._entries: dict[str, list[dict]] = {}

    # ------------------------------------------------------------------- public
    def get(self, question: str, context_key: str = "") -> dict | None:
        """Return a copy of the cached result for a near-duplicate question."""
        vector = self._embedder.embed([str(question or "")])[0]
        now = time.monotonic()
        with self._lock:
            bucket = self._entries.get(context_key)
            if not bucket:
                return None
            fresh: list[dict] = []
            hit: dict | None = None
            for entry in bucket:
                if now - entry["stored_at"] > self._ttl_seconds:
                    continue  # expired — dropped on this sweep
                fresh.append(entry)
                if hit is None and _cosine(vector, entry["vector"]) >= self._threshold:
                    hit = entry
            if fresh:
                self._entries[context_key] = fresh
            else:
                self._entries.pop(context_key, None)
            if hit is not None:
                return copy.deepcopy(hit["result"])
        return None

    def put(self, question: str, context_key: str = "", result: dict | None = None) -> None:
        """Store ``result`` for ``question`` under ``context_key``."""
        vector = self._embedder.embed([str(question or "")])[0]
        with self._lock:
            bucket = self._entries.setdefault(context_key, [])
            for entry in bucket:
                if _cosine(vector, entry["vector"]) >= self._threshold:
                    entry.update(
                        question=str(question),
                        vector=vector,
                        result=copy.deepcopy(result),
                        stored_at=time.monotonic(),
                    )
                    return  # near-duplicate already cached — refresh in place
            bucket.append(
                {
                    "question": str(question),
                    "vector": vector,
                    "result": copy.deepcopy(result),
                    "stored_at": time.monotonic(),
                }
            )
            self._evict_locked()

    def clear(self) -> None:
        with self._lock:
            self._entries.clear()

    def __len__(self) -> int:
        with self._lock:
            return sum(len(bucket) for bucket in self._entries.values())

    # ------------------------------------------------------------------ internal
    def _evict_locked(self) -> None:
        """Drop oldest entries until the total is within ``max_entries``."""
        while sum(len(bucket) for bucket in self._entries.values()) > self._max_entries:
            oldest_key, oldest_time = None, float("inf")
            for key, bucket in self._entries.items():
                if bucket and bucket[0]["stored_at"] < oldest_time:
                    oldest_key, oldest_time = key, bucket[0]["stored_at"]
            if oldest_key is None:
                return
            self._entries[oldest_key].pop(0)
            if not self._entries[oldest_key]:
                self._entries.pop(oldest_key, None)
