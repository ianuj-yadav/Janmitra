"""API routes package."""

from app.routes import (
    admin,
    ai,
    auth,
    documents,
    forms,
    health,
    notifications,
    schemes,
    users,
)

ALL_ROUTERS = (
    health.router,
    auth.router,
    users.router,
    schemes.router,
    ai.router,
    forms.router,
    documents.router,
    notifications.router,
    admin.router,
)

__all__ = ["ALL_ROUTERS"]
