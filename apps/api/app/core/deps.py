import uuid
from dataclasses import dataclass
from typing import Annotated

import jwt
from fastapi import Depends, Header, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db
from app.models.organization import Membership
from app.models.user import User

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/auth/login")

ROLE_PERMISSIONS: dict[str, set[str]] = {
    "owner": {"read", "write", "confirm_incident", "delete", "manage_org"},
    "admin": {"read", "write", "confirm_incident", "delete", "manage_org"},
    "engineer": {"read", "write", "confirm_incident"},
    "viewer": {"read"},
}


@dataclass
class OrgContext:
    """Authenticated user + verified organization membership."""

    user: User
    organization_id: uuid.UUID
    membership: Membership

    def require_permission(self, permission: str) -> None:
        allowed = ROLE_PERMISSIONS.get(self.membership.role, set())
        if permission not in allowed:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Role '{self.membership.role}' lacks '{permission}' permission",
            )


def get_current_user(
    token: Annotated[str, Depends(oauth2_scheme)],
    db: Annotated[Session, Depends(get_db)],
) -> User:
    settings = get_settings()
    credentials_error = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid or expired authentication token",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(
            token,
            settings.jwt_secret_key,
            algorithms=[settings.jwt_algorithm],
        )
        subject = payload.get("sub")
        if not subject:
            raise credentials_error
        user_id = uuid.UUID(str(subject))
    except (jwt.PyJWTError, ValueError):
        raise credentials_error from None

    user = db.get(User, user_id)
    if user is None and payload.get("demo") is True and settings.database_url.startswith("sqlite"):
        from app.routers.auth import DEMO_USER_ID, ensure_demo_workspace

        if user_id == DEMO_USER_ID:
            user, _ = ensure_demo_workspace(db)
            db.commit()
    if user is None or not user.is_active:
        raise credentials_error
    return user


def get_request_organization_id(
    x_organization_id: Annotated[str | None, Header(alias="X-Organization-Id")] = None,
) -> uuid.UUID:
    if not x_organization_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="X-Organization-Id header is required",
        )
    try:
        return uuid.UUID(x_organization_id)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="X-Organization-Id must be a valid UUID",
        ) from None


def get_org_context(
    organization_id: Annotated[uuid.UUID, Depends(get_request_organization_id)],
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> OrgContext:
    membership = db.scalar(
        select(Membership).where(
            Membership.organization_id == organization_id,
            Membership.user_id == user.id,
        )
    )
    if membership is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have access to this organization",
        )
    return OrgContext(user=user, organization_id=organization_id, membership=membership)
