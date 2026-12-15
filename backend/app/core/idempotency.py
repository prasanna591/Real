"""Idempotency middleware for mutation endpoints.

Clients supply an `Idempotency-Key` header on POST/PATCH/DELETE requests.
The server caches the response keyed by (key, method, path) and replays it
on duplicate submissions — safe for offline-first clients that retry mutations
after regaining connectivity.

For production deployments behind multiple workers, replace the in-memory
store with a Redis-backed store (same interface).
"""

import json
import time
from typing import Callable

from fastapi import Request, Response
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.types import ASGIApp

IDEMPOTENCY_TTL_SECONDS = 86400  # 24 hours

# In-memory store: { cache_key: { "status": int, "body": dict, "timestamp": float } }
_idempotency_store: dict[str, dict] = {}


def _cache_key(request: Request) -> str:
    return f"{request.method}:{request.url.path}:{request.headers.get('Idempotency-Key', '')}"


def _prune_expired(now: float) -> None:
    expired = [
        k
        for k, v in _idempotency_store.items()
        if now - v["timestamp"] > IDEMPOTENCY_TTL_SECONDS
    ]
    for k in expired:
        del _idempotency_store[k]


class IdempotencyMiddleware(BaseHTTPMiddleware):
    def __init__(self, app: ASGIApp):
        super().__init__(app)

    async def dispatch(self, request: Request, call_next: Callable) -> Response:
        # Only intercept mutation methods that carry an idempotency key.
        if request.method not in ("POST", "PATCH", "PUT", "DELETE"):
            return await call_next(request)

        key = request.headers.get("Idempotency-Key")
        if not key:
            return await call_next(request)

        ck = _cache_key(request)
        now = time.time()
        _prune_expired(now)

        # Replay cached response if present.
        if ck in _idempotency_store:
            entry = _idempotency_store[ck]
            return JSONResponse(
                status_code=entry["status"],
                content=entry["body"],
                headers={"X-Idempotent-Replayed": "true"},
            )

        # Process the request and capture the response body.
        response = await call_next(request)

        if response.status_code < 500:
            body = b""
            async for chunk in response.body_iterator:  # type: ignore[attr-defined]
                body += chunk

            try:
                body_json = json.loads(body)
            except (json.JSONDecodeError, TypeError):
                body_json = {}

            _idempotency_store[ck] = {
                "status": response.status_code,
                "body": body_json,
                "timestamp": now,
            }

            return JSONResponse(
                status_code=response.status_code,
                content=body_json,
                headers=dict(response.headers),
            )

        return response


def get_idempotency_store() -> dict:
    """Expose the store for testing / inspection."""
    return _idempotency_store
