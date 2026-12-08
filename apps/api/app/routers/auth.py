import re
import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.audit import record_audit_event
from app.core.database import get_db
from app.core.deps import get_current_user
from app.core.security import create_access_token, hash_password, verify_password
from app.models.organization import Membership, Organization
from app.models.user import User
from app.schemas.auth import (
    CurrentUserResponse,
    LoginRequest,
    OrganizationSummary,
    RegisterRequest,
    TokenResponse,
)
from app.services.demo_seed import seed_synthetic_factory

router = APIRouter(prefix="/auth", tags=["auth"])


def slugify(value: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")
    return slug or "organization"


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, db: Annotated[Session, Depends(get_db)]) -> TokenResponse:
    email_norm = payload.email.strip().lower()
    existing = db.scalar(select(User).where(User.email == email_norm))
    if existing:
        raise HTTPException(status_code=409, detail="A user with this email already exists")

    base_slug = slugify(payload.organization_name)
    slug = base_slug
    counter = 2
    while db.scalar(select(Organization).where(Organization.slug == slug)):
        slug = f"{base_slug}-{counter}"
        counter += 1

    user = User(
        email=email_norm,
        full_name=payload.full_name.strip(),
        password_hash=hash_password(payload.password),
    )
    organization = Organization(name=payload.organization_name, slug=slug)
    db.add(user)
    db.add(organization)
    db.flush()

    membership = Membership(user_id=user.id, organization_id=organization.id, role="owner")
    db.add(membership)
    record_audit_event(
        db,
        action="auth.register",
        resource_type="user",
        resource_id=str(user.id),
        organization_id=organization.id,
        actor_user_id=user.id,
        metadata={"email": user.email, "organization_slug": slug},
    )
    db.commit()
    db.refresh(user)

    token = create_access_token(str(user.id))
    return TokenResponse(access_token=token, default_organization_id=str(organization.id))


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, db: Annotated[Session, Depends(get_db)]) -> TokenResponse:
    from app.core.config import get_settings

    email_norm = payload.email.strip().lower()
    user = db.scalar(select(User).where(User.email == email_norm))
    if user is None:
        if get_settings().database_url.startswith("sqlite:////tmp"):
            raise HTTPException(
                status_code=401,
                detail=(
                    "Account not found in ephemeral serverless /tmp storage. "
                    "Use 'Continue Without Login' or attach a free Neon/Supabase Postgres DATABASE_URL in Vercel."
                ),
            )
        raise HTTPException(status_code=401, detail="Invalid email or password")

    if not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password")

    first_membership = db.scalar(
        select(Membership).where(Membership.user_id == user.id)
    )
    record_audit_event(
        db,
        action="auth.login",
        resource_type="user",
        resource_id=str(user.id),
        organization_id=first_membership.organization_id if first_membership else None,
        actor_user_id=user.id,
    )
    db.commit()

    token = create_access_token(str(user.id))
    return TokenResponse(
        access_token=token,
        default_organization_id=str(first_membership.organization_id) if first_membership else None,
    )


DEMO_USER_ID = uuid.UUID("00000000-0000-4000-8000-000000000002")
DEMO_ORG_ID = uuid.UUID("00000000-0000-4000-8000-000000000001")
DEMO_EMAIL = "demo.engineer@forgetrace.io"


def ensure_demo_workspace(db: Session) -> tuple[User, Membership]:
    """Idempotently provision the synthetic demo user, organization, and APL-01/CNC-04/WLD-02 factory."""
    user = db.get(User, DEMO_USER_ID) or db.scalar(select(User).where(User.email == DEMO_EMAIL))
    if user is None:
        user = User(
            id=DEMO_USER_ID,
            email=DEMO_EMAIL,
            full_name="R. Kulkarni (Demo Controls Engineer)",
            password_hash=hash_password(uuid.uuid4().hex),
        )
        db.add(user)
        db.flush()

    membership = db.scalar(select(Membership).where(Membership.user_id == user.id))
    if membership is None:
        org = db.get(Organization, DEMO_ORG_ID)
        if org is None:
            org = Organization(
                id=DEMO_ORG_ID,
                name="ForgeTrace Synthetic Automation Integrators",
                slug="demo-integrators-synthetic",
            )
            db.add(org)
            db.flush()
        membership = Membership(organization_id=org.id, user_id=user.id, role="owner")
        db.add(membership)
        db.flush()

    seed_synthetic_factory(
        db,
        organization_id=membership.organization_id,
        user_id=user.id,
    )
    return user, membership


@router.post("/demo-session", response_model=TokenResponse)
def create_demo_session(db: Annotated[Session, Depends(get_db)]) -> TokenResponse:
    """Provision or resume an isolated synthetic demonstration workspace pre-seeded with APL-01."""
    user, membership = ensure_demo_workspace(db)
    record_audit_event(
        db,
        action="auth.demo_session",
        resource_type="organization",
        resource_id=str(membership.organization_id),
        organization_id=membership.organization_id,
        actor_user_id=user.id,
    )
    db.commit()

    token = create_access_token(str(user.id), extra_claims={"demo": True})
    return TokenResponse(
        access_token=token,
        default_organization_id=str(membership.organization_id),
    )


@router.get("/me", response_model=CurrentUserResponse)
def me(
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> CurrentUserResponse:
    rows = db.execute(
        select(Organization, Membership)
        .join(Membership, Membership.organization_id == Organization.id)
        .where(Membership.user_id == user.id)
        .order_by(Organization.created_at.desc())
    ).all()
    orgs = [
        OrganizationSummary(
            id=str(org.id),
            name=org.name,
            slug=org.slug,
            role=membership.role,
        )
        for org, membership in rows
    ]
    return CurrentUserResponse(
        id=str(user.id),
        email=user.email,
        full_name=user.full_name,
        organizations=orgs,
    )
