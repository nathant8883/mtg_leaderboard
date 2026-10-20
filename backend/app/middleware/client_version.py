"""Client version tracking and enforcement.

Native apps send X-App-Version and X-Platform on every request. Both are
recorded on the request's trace; native builds older than min_app_version get
426 so they can't write data in a shape the API no longer understands. Web
clients always run the latest build and aren't gated.
"""
from opentelemetry import trace
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse

from app.config import settings

NATIVE_PLATFORMS = {"ios", "android"}
# Clients must be able to read the gate itself to show the upgrade screen
UNGATED_PATHS = {"/api/v1/app-config", "/api/app-config"}


def parse_version(version: str) -> tuple[int, ...]:
    """'1.4.2' -> (1, 4, 2); anything unparseable sorts lowest"""
    try:
        return tuple(int(part) for part in version.split("+")[0].split("-")[0].split("."))
    except ValueError:
        return (0,)


class ClientVersionMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        version = request.headers.get("x-app-version")
        platform = request.headers.get("x-platform")

        span = trace.get_current_span()
        if version:
            span.set_attribute("app.version", version)
        if platform:
            span.set_attribute("app.platform", platform)

        if (
            platform in NATIVE_PLATFORMS
            and request.url.path not in UNGATED_PATHS
            and parse_version(version or "0") < parse_version(settings.min_app_version)
        ):
            return JSONResponse(
                status_code=426,
                content={"detail": "App update required", "min_supported_version": settings.min_app_version},
            )
        return await call_next(request)
