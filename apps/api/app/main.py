from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import get_settings
from app.core.rate_limit import SlidingWindowRateLimiter
from app.routers import (
    auth,
    changes,
    connectivity,
    documents,
    enterprise,
    factory,
    health,
    incidents,
    intelligence,
    machines,
    organizations,
    overview,
    reports,
    search,
)

settings = get_settings()

app = FastAPI(
    title="ForgeTrace API",
    version="0.4.0",
    description="Industrial Machine Intelligence & Permanent Operational Memory API (Phases 1–6).",
)

origins = [origin.strip() for origin in settings.backend_cors_origins.split(",") if origin.strip()]

app.add_middleware(SlidingWindowRateLimiter, max_requests_per_min=300)
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-Organization-Id"],
)

app.include_router(health.router)
app.include_router(auth.router)
app.include_router(organizations.router)
app.include_router(overview.router)
app.include_router(machines.router)
app.include_router(documents.router)
app.include_router(intelligence.router)
app.include_router(incidents.router)
app.include_router(changes.router)
app.include_router(reports.router)
app.include_router(search.router)
app.include_router(connectivity.router)
app.include_router(factory.router)
app.include_router(enterprise.router)
