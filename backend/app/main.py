import asyncio
from contextlib import asynccontextmanager, suppress
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from starlette.middleware.sessions import SessionMiddleware
import logfire

from app.config import settings
from app.database import init_db, close_db
from app.services.decklists import scheduler as decklist_scheduler
from app.routers import players, decks, decklists, matches, leaderboard, scryfall, auth, pods, analytics, pod_dynamics, events, seasons

if settings.logfire_token:
    logfire.configure(token=settings.logfire_token)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Startup and shutdown events"""
    # Startup
    await init_db()
    decklist_refresh = asyncio.create_task(decklist_scheduler.run_forever())
    yield
    # Shutdown
    decklist_refresh.cancel()
    with suppress(asyncio.CancelledError):
        await decklist_refresh
    await close_db()


app = FastAPI(
    title=settings.api_title,
    version=settings.api_version,
    description=settings.api_description,
    lifespan=lifespan,
)

if settings.logfire_token:
    logfire.instrument_fastapi(app)

# Configure Session Middleware (required for OAuth)
app.add_middleware(
    SessionMiddleware,
    secret_key=settings.jwt_secret_key,  # Use same secret as JWT for simplicity
)

# Configure CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include routers
app.include_router(auth.router, prefix="/api/auth", tags=["auth"])
app.include_router(pods.router, prefix="/api/pods", tags=["pods"])
app.include_router(players.router, prefix="/api/players", tags=["players"])
app.include_router(decklists.router, prefix="/api/decks", tags=["decklists"])
app.include_router(decks.router, prefix="/api/decks", tags=["decks"])
app.include_router(matches.router, prefix="/api/matches", tags=["matches"])
app.include_router(leaderboard.router, prefix="/api/leaderboard", tags=["leaderboard"])
app.include_router(scryfall.router, prefix="/api/scryfall", tags=["scryfall"])
app.include_router(analytics.router, prefix="/api/analytics", tags=["analytics"])
app.include_router(pod_dynamics.router, prefix="/api/pod-dynamics", tags=["pod-dynamics"])
app.include_router(events.router, prefix="/api/events", tags=["events"])
app.include_router(seasons.router, prefix="/api/seasons", tags=["seasons"])


@app.get("/")
async def root():
    return {
        "message": "Pod Pal API",
        "version": settings.api_version,
        "docs": "/docs"
    }
