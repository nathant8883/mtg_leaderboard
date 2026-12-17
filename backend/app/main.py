import asyncio
from contextlib import asynccontextmanager, suppress
from fastapi import APIRouter, FastAPI
from fastapi.routing import APIRoute
from fastapi.middleware.cors import CORSMiddleware
from starlette.middleware.sessions import SessionMiddleware
import logfire

from app.config import settings
from app.database import init_db, close_db
from app.middleware.client_version import ClientVersionMiddleware
from app.middleware.inline_images import InlineImageMiddleware
from app.schemas.base import ApiModel
from app.services.decklists import scheduler as decklist_scheduler
from app.services.discord import client as discord_client
from app.services.game_nights import scheduler as night_scheduler
from app.routers import players, decks, decklists, matches, leaderboard, scryfall, auth, pods, analytics, pod_dynamics, events, seasons, meta, images, admin, power
from app.routers import game_nights, discord, push, everyone

if settings.logfire_token:
    logfire.configure(token=settings.logfire_token)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Startup and shutdown events"""
    # Startup
    await init_db()
    background = [
        asyncio.create_task(decklist_scheduler.run_forever()),
        asyncio.create_task(night_scheduler.run_forever()),
        asyncio.create_task(discord_client.register_commands()),
    ]
    yield
    # Shutdown
    for task in background:
        task.cancel()
        with suppress(asyncio.CancelledError, Exception):
            await task
    await close_db()


def operation_id(route: APIRoute) -> str:
    """Stable, readable OpenAPI operation IDs (e.g. "matches-create_match") for client codegen"""
    return f"{route.tags[0]}-{route.name}" if route.tags else route.name


app = FastAPI(
    title=settings.api_title,
    version=settings.api_version,
    description=settings.api_description,
    lifespan=lifespan,
    generate_unique_id_function=operation_id,
    # One schema per model; otherwise models with defaults split into -Input/-Output names
    separate_input_output_schemas=False,
)

if settings.logfire_token:
    logfire.instrument_fastapi(app)

# Configure Session Middleware (required for OAuth)
app.add_middleware(
    SessionMiddleware,
    secret_key=settings.jwt_secret_key,  # Use same secret as JWT for simplicity
)

app.add_middleware(ClientVersionMiddleware)
# Pictures leave responses as addresses (inside the CORS layer, so its headers still apply)
app.add_middleware(InlineImageMiddleware)

# Configure CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include routers. /api/v1 is canonical (and what the OpenAPI schema documents);
# unversioned /api stays as an alias for existing web clients.
ROUTERS = [
    (auth.router, "/auth", "auth"),
    (pods.router, "/pods", "pods"),
    (players.router, "/players", "players"),
    # decklists first: its fixed /decks/... paths must match before /decks/{deck_id}
    (decklists.router, "/decks", "decklists"),
    (decks.router, "/decks", "decks"),
    (matches.router, "/matches", "matches"),
    (leaderboard.router, "/leaderboard", "leaderboard"),
    (scryfall.router, "/scryfall", "scryfall"),
    (analytics.router, "/analytics", "analytics"),
    (pod_dynamics.router, "/pod-dynamics", "pod-dynamics"),
    (events.router, "/events", "events"),
    (game_nights.router, "/game-nights", "game-nights"),
    (discord.router, "/discord", "discord"),
    (push.router, "/push", "push"),
    (seasons.router, "/seasons", "seasons"),
    (meta.router, "", "meta"),
    (images.router, "/images", "images"),
    (admin.router, "/admin", "admin"),
    (power.router, "/power", "power"),
    (everyone.router, "/everyone", "everyone"),
]

api_v1 = APIRouter()
api_legacy = APIRouter(include_in_schema=False)
for router, prefix, tag in ROUTERS:
    api_v1.include_router(router, prefix=prefix, tags=[tag])
    api_legacy.include_router(router, prefix=prefix, tags=[tag])
app.include_router(api_v1, prefix="/api/v1")
app.include_router(api_legacy, prefix="/api")


class RootResponse(ApiModel):
    message: str
    version: str
    docs: str


@app.get("/", response_model=RootResponse)
async def root():
    return {
        "message": "Pod Pal API",
        "version": settings.api_version,
        "docs": "/docs"
    }
