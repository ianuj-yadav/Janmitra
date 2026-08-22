"""In-memory per-IP token-bucket rate limiting (dev/demo scale).

Each (scope, client-ip) pair gets an independent bucket that starts full,
allows one request per token, and refills continuously at ``limit / window``
tokens per second. Backed by a dict guarded with a lock; entries are evicted
when the table grows past a safety cap so memory stays bounded.
"""

from __future__ import annotations

import threading
import time

from fastapi import HTTPException, Request, status

from app.deps import client_ip

_MAX_TRACKED_KEYS = 50_000


class TokenBucketLimiter:
    """Thread-safe in-memory token bucket store."""

    def __init__(self) -> None:
        self._buckets: dict[str, tuple[float, float]] = {}  # key -> (tokens, updated)
        self._lock = threading.Lock()

    def allow(self, key: str, capacity: int, refill_per_second: float) -> tuple[bool, float]:
        """Try to consume one token. Returns (allowed, retry_after_seconds)."""
        now = time.monotonic()
        with self._lock:
            if len(self._buckets) > _MAX_TRACKED_KEYS:
                self._buckets.clear()
            tokens, updated = self._buckets.get(key, (float(capacity), now))
            tokens = min(float(capacity), tokens + (now - updated) * refill_per_second)
            if tokens >= 1.0:
                tokens -= 1.0
                allowed, retry = True, 0.0
            else:
                allowed = False
                retry = (1.0 - tokens) / refill_per_second if refill_per_second > 0 else 60.0
            self._buckets[key] = (tokens, now)
            return allowed, retry


limiter = TokenBucketLimiter()

# Named scopes -> (limit, window_seconds); mirrors docs/06 rate limit table.
SCOPES: dict[str, tuple[int, int]] = {
    "chat": (30, 60),
    "ai": (30, 60),
    "auth": (10, 60),
    "upload": (10, 60),
    "read": (120, 60),
    "admin": (60, 60),
}


def rate_limit(scope: str):
    """FastAPI dependency enforcing the named scope's per-IP limit."""

    limit, window = SCOPES[scope]

    async def dependency(request: Request) -> None:
        allowed, retry = limiter.allow(
            f"{scope}:{client_ip(request)}", limit, limit / float(window)
        )
        if not allowed:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=f"Rate limit exceeded for {scope}; try again shortly",
                headers={"Retry-After": str(max(1, int(retry) + 1))},
            )

    return dependency
