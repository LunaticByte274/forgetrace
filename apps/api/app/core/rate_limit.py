import time
from collections import defaultdict, deque

from fastapi import Request
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware


class SlidingWindowRateLimiter(BaseHTTPMiddleware):
    """Lightweight in-memory sliding-window rate limiter protecting auth & AI endpoints."""

    def __init__(self, app, max_requests_per_min: int = 240) -> None:
        super().__init__(app)
        self.max_requests_per_min = max_requests_per_min
        self._hits: dict[str, deque[float]] = defaultdict(deque)

    async def dispatch(self, request: Request, call_next):
        # Skip rate limiting in unit test client or health checks
        if request.url.path == "/health":
            return await call_next(request)
        client_host = request.client.host if request.client else "unknown"
        bucket_key = f"{client_host}:{request.url.path.split('/')[1] if '/' in request.url.path else 'root'}"
        now = time.monotonic()
        window = self._hits[bucket_key]
        while window and now - window[0] > 60.0:
            window.popleft()

        limit = 40 if request.url.path.startswith("/auth/") else self.max_requests_per_min
        if len(window) >= limit:
            return JSONResponse(
                status_code=429,
                content={"detail": "Rate limit exceeded. Retry after 60 seconds."},
            )
        window.append(now)
        return await call_next(request)
