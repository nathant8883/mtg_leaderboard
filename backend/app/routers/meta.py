"""Client configuration: version gates and feature flags for the native apps"""
from fastapi import APIRouter
from pydantic import BaseModel

from app.config import settings

router = APIRouter()


class AppConfig(BaseModel):
    min_supported_version: str  # Native builds below this must update before continuing
    latest_version: str  # Builds below this see a soft "update available" prompt
    feature_flags: dict[str, bool]


@router.get("/app-config", response_model=AppConfig)
async def get_app_config():
    """Version gates and feature flags, fetched by clients at launch"""
    return AppConfig(
        min_supported_version=settings.min_app_version,
        latest_version=settings.latest_app_version,
        feature_flags=settings.feature_flags,
    )
