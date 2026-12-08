from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db

router = APIRouter(tags=["health"])


@router.get("/health")
def health(db: Annotated[Session, Depends(get_db)]) -> dict:
    db.execute(text("SELECT 1"))
    settings = get_settings()
    return {
        "status": "ok",
        "service": "forgetrace-api",
        "database": "connected",
        "database_persistent": not settings.database_url.startswith("sqlite:////tmp"),
        "ai_runtime_mode": "openai-grounded" if settings.openai_api_key.strip() else "local-grounded-retrieval",
        "industrial_safety_boundary": "read-only",
    }
