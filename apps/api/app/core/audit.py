import uuid
from typing import Any

from sqlalchemy.orm import Session

from app.models.audit import AuditLog

REDACTED_KEYS = {"password", "password_hash", "token", "secret", "api_key", "jwt"}


def _sanitize_metadata(data: dict[str, Any] | None) -> dict[str, Any]:
    if not data:
        return {}
    clean: dict[str, Any] = {}
    for key, value in data.items():
        if any(s in key.lower() for s in REDACTED_KEYS):
            clean[key] = "[REDACTED]"
        else:
            clean[key] = value
    return clean


def record_audit_event(
    db: Session,
    *,
    action: str,
    resource_type: str,
    resource_id: str | None = None,
    organization_id: uuid.UUID | None = None,
    actor_user_id: uuid.UUID | None = None,
    metadata: dict[str, Any] | None = None,
) -> AuditLog:
    """Append an immutable audit log entry without flushing secrets."""
    entry = AuditLog(
        organization_id=organization_id,
        actor_user_id=actor_user_id,
        action=action,
        resource_type=resource_type,
        resource_id=resource_id,
        metadata_json=_sanitize_metadata(metadata),
    )
    db.add(entry)
    return entry
