from functools import lru_cache
from pathlib import Path

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime settings loaded from environment variables or .env."""

    database_url: str = "sqlite:///./forgetrace_dev.db"
    jwt_secret_key: str = "dev-only-change-before-production-minimum-32-chars-secret"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 120
    backend_cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"
    forgetrace_env: str = "development"
    storage_backend: str = "local"
    local_storage_path: str = "./storage_data"
    max_upload_bytes: int = 26_214_400
    openai_api_key: str = ""
    openai_model: str = "gpt-4o-mini"

    @field_validator("database_url", mode="before")
    @classmethod
    def _normalize_database_url(cls, value: str) -> str:
        url = (value or "").strip()
        if url.startswith("postgres://"):
            return "postgresql+psycopg://" + url[len("postgres://") :]
        if url.startswith("postgresql://"):
            return "postgresql+psycopg://" + url[len("postgresql://") :]
        return url

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    @property
    def storage_dir(self) -> Path:
        path = Path(self.local_storage_path).resolve()
        path.mkdir(parents=True, exist_ok=True)
        return path


@lru_cache
def get_settings() -> Settings:
    return Settings()
