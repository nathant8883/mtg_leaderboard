"""Removing a profile photo: an empty custom_avatar clears it; leaving the field out keeps it."""
import pytest

from app.models.player import Player
from tests.conftest import auth, make_player

# A 1x1 PNG
PHOTO = (
    "data:image/png;base64,"
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="
)


@pytest.mark.asyncio
async def test_empty_custom_avatar_removes_the_photo(client):
    player = await make_player("Alice")
    await player.set({Player.custom_avatar: PHOTO})

    response = await client.put("/api/auth/profile", json={"name": "Alice", "custom_avatar": ""}, headers=auth(player))

    assert response.status_code == 200
    assert response.json()["custom_avatar"] is None
    assert (await Player.get(player.id)).custom_avatar is None


@pytest.mark.asyncio
async def test_leaving_custom_avatar_out_keeps_the_photo(client):
    player = await make_player("Alice")
    await player.set({Player.custom_avatar: PHOTO})

    response = await client.put("/api/auth/profile", json={"name": "Alicia"}, headers=auth(player))

    assert response.status_code == 200
    # Responses carry the photo's address (see test_inline_images.py); the photo itself is kept
    assert "/api/v1/images/" in response.json()["custom_avatar"]
    assert (await Player.get(player.id)).custom_avatar == PHOTO
