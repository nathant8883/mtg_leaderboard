"""Profile photos and pod pictures leave responses as addresses and are served from there."""
import base64
from urllib.parse import urlparse

import pytest

from app.models.player import Player
from app.models.pod import Pod
from tests.conftest import auth, make_player

PNG_B64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="
PHOTO = f"data:image/png;base64,{PNG_B64}"


@pytest.mark.asyncio
async def test_a_photo_is_sent_as_an_address_that_serves_it(client):
    player = await make_player("Alice")
    await player.set({Player.custom_avatar: PHOTO})

    me = (await client.get("/api/v1/auth/me", headers=auth(player))).json()
    address = me["custom_avatar"]
    assert "/api/v1/images/" in address

    picture = await client.get(urlparse(address).path)
    assert picture.status_code == 200
    assert picture.headers["content-type"] == "image/png"
    assert "immutable" in picture.headers["cache-control"]
    assert picture.content == base64.b64decode(PNG_B64)


@pytest.mark.asyncio
async def test_the_same_photo_has_one_address_everywhere(client):
    alice = await make_player("Alice")
    bob = await make_player("Bob")
    await alice.set({Player.custom_avatar: PHOTO})
    await bob.set({Player.custom_avatar: PHOTO})

    first = (await client.get("/api/v1/auth/me", headers=auth(alice))).json()["custom_avatar"]
    second = (await client.get("/api/auth/me", headers=auth(bob))).json()["custom_avatar"]
    assert first == second


@pytest.mark.asyncio
async def test_sending_the_address_back_keeps_the_photo(client):
    player = await make_player("Alice")
    await player.set({Player.custom_avatar: PHOTO})
    address = (await client.get("/api/v1/auth/me", headers=auth(player))).json()["custom_avatar"]

    response = await client.put("/api/v1/auth/profile", json={"name": "Alicia", "custom_avatar": address}, headers=auth(player))

    assert response.status_code == 200
    stored = await Player.get(player.id)
    assert stored.name == "Alicia"
    assert stored.custom_avatar == PHOTO


@pytest.mark.asyncio
async def test_sending_a_pod_picture_address_back_keeps_the_picture(client):
    admin = await make_player("Alice")
    pod = Pod(name="Table", creator_id=str(admin.id), admin_ids=[str(admin.id)], member_ids=[str(admin.id)], custom_image=PHOTO)
    await pod.insert()
    shown = next(p for p in (await client.get("/api/v1/pods/", headers=auth(admin))).json() if p["id"] == str(pod.id))
    assert "/api/v1/images/" in shown["custom_image"]

    response = await client.put(f"/api/v1/pods/{pod.id}", json={"name": "Table Two", "custom_image": shown["custom_image"]}, headers=auth(admin))
    assert response.json()["custom_image"] == shown["custom_image"]

    assert response.status_code == 200
    stored = await Pod.get(pod.id)
    assert stored.name == "Table Two"
    assert stored.custom_image == PHOTO


@pytest.mark.asyncio
async def test_an_account_export_keeps_the_photo_inline(client):
    player = await make_player("Alice")
    await player.set({Player.custom_avatar: PHOTO})

    export = await client.get("/api/v1/auth/me/export", headers=auth(player))

    assert export.status_code == 200
    assert PHOTO in export.text


@pytest.mark.asyncio
async def test_an_unknown_picture_is_not_found(client):
    response = await client.get("/api/v1/images/" + "0" * 32)
    assert response.status_code == 404


@pytest.mark.asyncio
async def test_a_bare_path_sent_back_also_keeps_the_photo(client):
    player = await make_player("Alice")
    await player.set({Player.custom_avatar: PHOTO})
    address = (await client.get("/api/v1/auth/me", headers=auth(player))).json()["custom_avatar"]

    response = await client.put("/api/v1/auth/profile", json={"name": "Alice", "custom_avatar": urlparse(address).path}, headers=auth(player))

    assert response.status_code == 200
    assert (await Player.get(player.id)).custom_avatar == PHOTO
