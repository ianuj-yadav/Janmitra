"""Password hashing with bcrypt (used directly — not via passlib)."""

from __future__ import annotations

import bcrypt


def hash_password(password: str) -> str:
    """Hash a password (UTF-8, per-salt)."""
    hashed = bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt(rounds=10))
    return hashed.decode("utf-8")


def verify_password(password: str, password_hash: str | None) -> bool:
    """Constant-time verification of a plaintext password against a hash."""
    if not password_hash:
        return False
    try:
        return bcrypt.checkpw(password.encode("utf-8"), password_hash.encode("utf-8"))
    except (ValueError, TypeError):
        return False
