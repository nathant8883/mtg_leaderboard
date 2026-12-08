"""Swaps inline pictures in API responses for their addresses (see app.services.images)."""
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import Response

from app.services.images import externalize

# An account export is the player's own copy of their data: it keeps their picture inline
KEEP_INLINE = ("/me/export",)


class InlineImageMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        response = await call_next(request)
        path = request.url.path
        if (
            not path.startswith("/api/")
            or path.endswith(KEEP_INLINE)
            or "application/json" not in response.headers.get("content-type", "")
        ):
            return response
        body = b"".join([chunk async for chunk in response.body_iterator])
        body = await externalize(body)
        out = Response(content=body, status_code=response.status_code, background=response.background)
        out.raw_headers = [(k, v) for k, v in response.raw_headers if k.lower() != b"content-length"] + [
            (b"content-length", str(len(body)).encode())
        ]
        return out
