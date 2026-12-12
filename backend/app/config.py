from datetime import date
from typing import Optional

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables"""

    # MongoDB settings
    mongodb_url: str = "mongodb://localhost:27017"
    database_name: str = "mtg_leaderboard"

    # API settings
    api_title: str = "Pod Pal API"
    api_version: str = "3.3.16"
    api_description: str = "API for tracking MTG Commander games and leaderboards"

    # CORS settings
    cors_origins: list[str] = ["http://localhost:3000", "http://localhost:5173"]

    # Google OAuth settings
    google_client_id: str = ""
    google_client_secret: str = ""
    google_redirect_uri: str = "http://localhost:7777/api/auth/google/callback"

    # JWT settings
    jwt_secret_key: str = "your-secret-key-change-in-production"
    jwt_algorithm: str = "HS256"
    jwt_issuer: str = "podpal"
    jwt_audience: str = "podpal-api"
    access_token_minutes: int = 60
    refresh_token_days: int = 90  # Sliding: every refresh issues a fresh 90-day token, so offline use keeps working

    # Native sign-in: every OAuth client ID whose Google ID tokens we accept
    # (google_client_id is always included), and Apple audiences (bundle ID / Services ID)
    google_native_client_ids: list[str] = []
    apple_client_ids: list[str] = []

    # Native app version gates (see app/middleware/client_version.py) and feature flags
    min_app_version: str = "0.0.0"
    latest_app_version: str = "0.0.0"
    feature_flags: dict[str, bool] = {}

    # Frontend URL for redirects after OAuth
    frontend_url: str = "http://localhost:5173"

    # Development settings
    environment: str = "development"  # development or production

    # Moxfield: a User-Agent Moxfield has approved for PodPal (empty until there is one)
    moxfield_user_agent: str = ""

    # EDHREC card salt and commander synergy: off stops every EDHREC request; Salt then lists
    # combos only, and the list score goes without synergy
    edhrec_card_salt: bool = True

    # Discord: the Pod Pal application (Developer Portal) that posts game nights and takes RSVPs
    discord_application_id: str = ""
    discord_public_key: str = ""  # Verifies interaction requests
    discord_bot_token: str = ""
    discord_client_secret: str = ""  # Bot install (OAuth2 code exchange)
    discord_redirect_uri: str = "http://localhost:7777/api/discord/connect/callback"

    # Push notifications: web push (VAPID) for the PWA; Expo's push service needs no key
    vapid_public_key: str = ""
    vapid_private_key: str = ""
    vapid_subject: str = "https://podpal.app"

    # Logfire observability
    logfire_token: str = ""

    # Seasons: quarter rollover happens at midnight in this timezone
    season_timezone: str = "America/Chicago"
    season_today_override: Optional[date] = None  # Dev only: pretend "today" is this date

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")


settings = Settings()
