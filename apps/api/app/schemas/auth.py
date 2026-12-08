from pydantic import BaseModel, EmailStr, Field


class RegisterRequest(BaseModel):
    email: EmailStr
    full_name: str = Field(min_length=2, max_length=200)
    password: str = Field(min_length=10, max_length=128)
    organization_name: str = Field(min_length=2, max_length=200)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    default_organization_id: str | None = None


class OrganizationSummary(BaseModel):
    id: str
    name: str
    slug: str
    role: str


class CurrentUserResponse(BaseModel):
    id: str
    email: EmailStr
    full_name: str
    organizations: list[OrganizationSummary] = []
