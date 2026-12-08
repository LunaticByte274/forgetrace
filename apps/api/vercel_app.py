import sys
from pathlib import Path

# Ensure apps/api is importable regardless of working directory
API_ROOT = Path(__file__).resolve().parent
if str(API_ROOT) not in sys.path:
    sys.path.insert(0, str(API_ROOT))

import app.models  # noqa: F401, E402
from app.core.database import engine  # noqa: E402
from app.main import app as fastapi_app  # noqa: E402
from app.models.base import Base  # noqa: E402

# Ensure schema exists on cold start (critical for serverless /tmp or fresh Postgres)
Base.metadata.create_all(bind=engine)


class StripApiProxyMiddleware:
    """Strip '/api-proxy' prefix when routed through Vercel Services rewrite."""

    def __init__(self, asgi_app) -> None:
        self.asgi_app = asgi_app

    async def __call__(self, scope, receive, send) -> None:
        if scope.get("type") in {"http", "websocket"}:
            path = scope.get("path", "")
            if path == "/api-proxy" or path.startswith("/api-proxy/"):
                new_path = path[len("/api-proxy") :] or "/"
                scope = dict(scope)
                scope["path"] = new_path
                raw_path = scope.get("raw_path")
                if isinstance(raw_path, (bytes, bytearray)) and raw_path.startswith(b"/api-proxy"):
                    scope["raw_path"] = raw_path[len(b"/api-proxy") :] or b"/"
        await self.asgi_app(scope, receive, send)


app = StripApiProxyMiddleware(fastapi_app)
