"""Profile photos and pod pictures by address (see app.services.images)"""
from fastapi import APIRouter, HTTPException, status
from fastapi.responses import Response

from app.services import images

router = APIRouter()


@router.get(
    "/{key}",
    response_class=Response,
    responses={200: {"content": {"image/*": {}}, "description": "The picture"}},
)
async def get_image(key: str):
    """A picture. Its address names its content, so it never changes and caches for a year."""
    found = await images.load(key)
    if not found:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Image not found")
    content_type, data = found
    return Response(content=data, media_type=content_type, headers={"Cache-Control": "public, max-age=31536000, immutable"})
