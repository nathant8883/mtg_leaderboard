"""Pictures kept inline on records (profile photos, pod pictures) are sent by address.

Players and pods store their uploaded picture as a base64 data URI. Sent inline, one photo
can be most of a megabyte, and lists repeat it on every row (the deck board once per deck).
Responses carry `<site>/api/v1/images/<key>` instead (the site is FRONTEND_URL, which serves
/api for the web and the apps alike), where the key is a hash of the picture, and that address
serves the picture with long caching: a client downloads each picture once.
"""
import base64
import hashlib
import re

from app.config import settings

IMAGE_PATH = "/api/v1/images/"


def image_address(key: str) -> str:
    """Where a stored picture is served, as a full address the apps can load too."""
    return f"{settings.frontend_url.rstrip('/')}{IMAGE_PATH}{key}"

# A JSON string holding a data URI picture; base64 carries no characters JSON escapes
_DATA_URI = re.compile(rb'"data:image/(png|jpeg|jpg|gif|webp);base64,([A-Za-z0-9+/]+={0,2})"')
_ADDRESS = re.compile(r"^(?:https?://[^/\s]+)?/api(?:/v1)?/images/[0-9a-f]{32}$")

# Pictures already stored, per database, so each is written once per process
_known: set[tuple[str, str]] = set()


def is_image_address(value: object) -> bool:
    """An address this API handed out for a picture: a client sending it back means 'unchanged'."""
    return isinstance(value, str) and bool(_ADDRESS.match(value))


def _collection():
    from app.models.player import Player

    return Player.get_pymongo_collection().database["images"]


async def externalize(body: bytes) -> bytes:
    """A JSON body with every inline picture swapped for its address; the pictures are stored."""
    if b'"data:image/' not in body:
        return body
    found: dict[str, tuple[str, bytes]] = {}

    def swap(match: re.Match) -> bytes:
        kind = match.group(1).decode()
        data = match.group(2)
        key = hashlib.sha256(data).hexdigest()[:32]
        found[key] = ("jpeg" if kind == "jpg" else kind, data)
        return b'"' + image_address(key).encode() + b'"'

    out = _DATA_URI.sub(swap, body)
    for key, (kind, data) in found.items():
        if (settings.database_name, key) in _known:
            continue
        await _collection().update_one(
            {"_id": key},
            {"$setOnInsert": {"content_type": f"image/{kind}", "data": data.decode()}},
            upsert=True,
        )
        _known.add((settings.database_name, key))
    return out


async def load(key: str) -> tuple[str, bytes] | None:
    """A stored picture's type and bytes, or None."""
    doc = await _collection().find_one({"_id": key})
    if not doc:
        return None
    return doc["content_type"], base64.b64decode(doc["data"])
