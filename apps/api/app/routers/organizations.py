import re
import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.audit import record_audit_event
from app.core.database import get_db
from app.core.deps import OrgContext, get_current_user, get_org_context
from app.models.machine import Machine
from app.models.organization import Membership, Organization, Project
from app.models.user import User
from app.schemas.organization import (
    MemberInviteRequest,
    MemberResponse,
    OrganizationCreate,
    OrganizationResponse,
    ProjectCreate,
    ProjectResponse,
)
from app.services.demo_seed import seed_synthetic_factory

router = APIRouter(tags=["organizations"])


def slugify(value: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")
    return slug or "organization"


@router.get("/organizations", response_model=list[OrganizationResponse])
def list_organizations(
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> list[OrganizationResponse]:
    rows = db.execute(
        select(Organization, Membership)
        .join(Membership, Membership.organization_id == Organization.id)
        .where(Membership.user_id == user.id)
        .order_by(Organization.created_at.desc())
    ).all()
    return [
        OrganizationResponse(id=str(org.id), name=org.name, slug=org.slug, role=membership.role)
        for org, membership in rows
    ]


@router.post("/organizations", response_model=OrganizationResponse)
def create_organization(
    payload: OrganizationCreate,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> OrganizationResponse:
    base_slug = slugify(payload.name)
    slug = base_slug
    counter = 2
    while db.scalar(select(Organization).where(Organization.slug == slug)):
        slug = f"{base_slug}-{counter}"
        counter += 1

    org = Organization(name=payload.name, slug=slug)
    db.add(org)
    db.flush()

    membership = Membership(organization_id=org.id, user_id=user.id, role="owner")
    db.add(membership)
    record_audit_event(
        db,
        action="organization.create",
        resource_type="organization",
        resource_id=str(org.id),
        organization_id=org.id,
        actor_user_id=user.id,
        metadata={"name": org.name},
    )
    db.commit()
    db.refresh(org)

    return OrganizationResponse(id=str(org.id), name=org.name, slug=org.slug, role="owner")


@router.get("/organizations/current/members", response_model=list[MemberResponse])
def list_members(
    ctx: Annotated[OrgContext, Depends(get_org_context)],
    db: Annotated[Session, Depends(get_db)],
) -> list[MemberResponse]:
    rows = db.execute(
        select(Membership, User)
        .join(User, User.id == Membership.user_id)
        .where(Membership.organization_id == ctx.organization_id)
    ).all()
    return [
        MemberResponse(
            id=str(m.id),
            user_id=str(u.id),
            email=u.email,
            full_name=u.full_name,
            role=m.role,
        )
        for m, u in rows
    ]


@router.post("/organizations/current/members", response_model=MemberResponse)
def add_member(
    payload: MemberInviteRequest,
    ctx: Annotated[OrgContext, Depends(get_org_context)],
    db: Annotated[Session, Depends(get_db)],
) -> MemberResponse:
    ctx.require_permission("manage_org")
    target_user = db.scalar(select(User).where(User.email == payload.email.lower()))
    if target_user is None:
        raise HTTPException(status_code=404, detail="No registered user found with that email")

    existing = db.scalar(
        select(Membership).where(
            Membership.organization_id == ctx.organization_id,
            Membership.user_id == target_user.id,
        )
    )
    if existing:
        existing.role = payload.role
        membership = existing
    else:
        membership = Membership(
            organization_id=ctx.organization_id,
            user_id=target_user.id,
            role=payload.role,
        )
        db.add(membership)
    record_audit_event(
        db,
        action="organization.member_upsert",
        resource_type="membership",
        resource_id=str(target_user.id),
        organization_id=ctx.organization_id,
        actor_user_id=ctx.user.id,
        metadata={"role": payload.role},
    )
    db.commit()
    db.refresh(membership)
    return MemberResponse(
        id=str(membership.id),
        user_id=str(target_user.id),
        email=target_user.email,
        full_name=target_user.full_name,
        role=membership.role,
    )


@router.post("/organizations/current/demo-seed")
def seed_demo_for_org(
    ctx: Annotated[OrgContext, Depends(get_org_context)],
    db: Annotated[Session, Depends(get_db)],
) -> dict:
    ctx.require_permission("write")
    result = seed_synthetic_factory(
        db,
        organization_id=ctx.organization_id,
        user_id=ctx.user.id,
    )
    record_audit_event(
        db,
        action="organization.demo_seed",
        resource_type="machine",
        resource_id=result["machine_id"],
        organization_id=ctx.organization_id,
        actor_user_id=ctx.user.id,
    )
    db.commit()
    return result


@router.get("/projects", response_model=list[ProjectResponse])
def list_projects(
    ctx: Annotated[OrgContext, Depends(get_org_context)],
    db: Annotated[Session, Depends(get_db)],
) -> list[ProjectResponse]:
    projects = db.scalars(
        select(Project)
        .where(Project.organization_id == ctx.organization_id)
        .order_by(Project.updated_at.desc())
    ).all()
    counts = dict(
        db.execute(
            select(Machine.project_id, func.count(Machine.id))
            .where(Machine.organization_id == ctx.organization_id)
            .group_by(Machine.project_id)
        ).all()
    )
    return [
        ProjectResponse(
            id=str(p.id),
            organization_id=str(p.organization_id),
            code=p.code,
            name=p.name,
            customer_name=p.customer_name,
            status=p.status,
            description=p.description,
            machine_count=int(counts.get(p.id, 0)),
        )
        for p in projects
    ]


@router.post("/projects", response_model=ProjectResponse)
def create_project(
    payload: ProjectCreate,
    ctx: Annotated[OrgContext, Depends(get_org_context)],
    db: Annotated[Session, Depends(get_db)],
) -> ProjectResponse:
    ctx.require_permission("write")
    proj = Project(
        organization_id=ctx.organization_id,
        code=payload.code,
        name=payload.name,
        customer_name=payload.customer_name,
        status=payload.status,
        description=payload.description,
    )
    db.add(proj)
    db.flush()
    record_audit_event(
        db,
        action="project.create",
        resource_type="project",
        resource_id=str(proj.id),
        organization_id=ctx.organization_id,
        actor_user_id=ctx.user.id,
        metadata={"code": proj.code},
    )
    db.commit()
    db.refresh(proj)
    return ProjectResponse(
        id=str(proj.id),
        organization_id=str(proj.organization_id),
        code=proj.code,
        name=proj.name,
        customer_name=proj.customer_name,
        status=proj.status,
        description=proj.description,
        machine_count=0,
    )


@router.delete("/projects/{project_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_project(
    project_id: uuid.UUID,
    ctx: Annotated[OrgContext, Depends(get_org_context)],
    db: Annotated[Session, Depends(get_db)],
) -> None:
    ctx.require_permission("delete")
    proj = db.scalar(
        select(Project).where(
            Project.id == project_id, Project.organization_id == ctx.organization_id
        )
    )
    if proj is None:
        raise HTTPException(status_code=404, detail="Project not found")
    record_audit_event(
        db,
        action="project.delete",
        resource_type="project",
        resource_id=str(proj.id),
        organization_id=ctx.organization_id,
        actor_user_id=ctx.user.id,
        metadata={"code": proj.code},
    )
    db.delete(proj)
    db.commit()
