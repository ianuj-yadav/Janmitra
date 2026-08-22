"""Seed the JanMitra AI database with demo users, schemes and a notification.

Run from the repo root:

    python scripts/seed.py

Creates (idempotent — existing rows are kept):
  - admin@janmitra.ai   / Admin@123   (role admin)
  - officer@janmitra.ai / Officer@123 (role officer)
  - demo@janmitra.ai    / Demo@123    (citizen, full farmer profile)
  - all schemes from datasets/schemes/schemes.json
  - one sample notification for the demo user
"""

from __future__ import annotations

import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[1]
BACKEND_ROOT = REPO_ROOT / "backend"
AI_ENGINE_ROOT = REPO_ROOT / "ai-engine"

for _path in (str(REPO_ROOT), str(BACKEND_ROOT), str(AI_ENGINE_ROOT)):
    if Path(_path).is_dir() and _path not in sys.path:
        sys.path.insert(0, _path)

from app.auth import hash_password  # noqa: E402
from app.database import SessionLocal, create_all  # noqa: E402
from app.models import Notification, User  # noqa: E402
from app.services.scheme_service import seed_schemes  # noqa: E402

DEMO_USERS = [
    {
        "email": "admin@janmitra.ai",
        "password": "Admin@123",
        "role": "admin",
        "name": "JanMitra Admin",
    },
    {
        "email": "officer@janmitra.ai",
        "password": "Officer@123",
        "role": "officer",
        "name": "Block Officer",
    },
    {
        "email": "demo@janmitra.ai",
        "password": "Demo@123",
        "role": "citizen",
        "name": "Demo Farmer",
        "profile": {
            "age": 45,
            "gender": "male",
            "annual_income": 96000,
            "occupation": "Farmer",
            "state": "Uttar Pradesh",
            "category": "GEN",
            "education": "Class 10",
            "is_farmer": True,
            "is_student": False,
        },
    },
]


def upsert_user(db, spec: dict) -> User:
    user = db.query(User).filter(User.email == spec["email"]).first()
    if user is not None:
        print(f"  user exists: {spec['email']} ({user.role})")
        return user
    user = User(
        name=spec["name"],
        email=spec["email"],
        phone=f"+9198{abs(hash(spec['email'])) % 10**9:09d}",
        password_hash=hash_password(spec["password"]),
        role=spec["role"],
        is_verified=True,
        preferred_language="en",
    )
    for field, value in (spec.get("profile") or {}).items():
        setattr(user, field, value)
    db.add(user)
    db.flush()
    print(f"  user created: {spec['email']} / {spec['password']} ({spec['role']})")
    return user


def main() -> int:
    print("Creating tables (if missing)...")
    create_all()

    db = SessionLocal()
    try:
        print("Seeding users:")
        demo_user = None
        for spec in DEMO_USERS:
            user = upsert_user(db, spec)
            if spec["email"] == "demo@janmitra.ai":
                demo_user = user

        print("Seeding schemes:")
        created = seed_schemes(db)
        print(f"  schemes newly seeded: {created}")

        if demo_user is not None and not db.query(Notification).filter(Notification.user_id == demo_user.id).count():
            db.add(
                Notification(
                    user_id=demo_user.id,
                    type="scheme_update",
                    title="Welcome to JanMitra AI",
                    body=(
                        "Namaste! Your profile is ready. Ask the assistant about PM-Kisan, "
                        "PM Awas Yojana or run an eligibility check to see schemes you qualify for."
                    ),
                    data={"welcome": True},
                )
            )
            db.commit()
            print("  sample notification created for demo user")

        print("Seed complete.")
        return 0
    finally:
        db.close()


if __name__ == "__main__":
    raise SystemExit(main())
