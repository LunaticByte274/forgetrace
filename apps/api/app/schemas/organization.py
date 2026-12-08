from pydantic import BaseModel, EmailStr, Field


class OrganizationCreate(BaseModel):
    name: str = Field(min_length=2, max_length=200)


class OrganizationResponse(BaseModel):
    id: str
    name: str
    slug: str
    role: str


class MemberResponse(BaseModel):
    id: str
    user_id: str
    email: EmailStr
    full_name: str
    role: str


class MemberInviteRequest(BaseModel):
    email: EmailStr
    role: str = Field(pattern="^(admin|engineer|viewer)$")


class ProjectCreate(BaseModel):
    code: str = Field(min_length=2, max_length=80)
    name: str = Field(min_length=2, max_length=200)
    customer_name: str | None = None
    status: str = "active"
    description: str | None = None


class ProjectResponse(ProjectCreate):
    id: str
    organization_id: str
    machine_count: int = 0
