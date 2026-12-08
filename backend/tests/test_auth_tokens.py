"""Refresh tokens, native sign-in, and account deletion/export (see conftest for DB setup)"""
import time
from datetime import datetime, timedelta, timezone

import pytest
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from jose import jwk, jwt

from app.config import settings
from app.models.auth_token import RefreshToken
from app.models.game_night import GameNight, Rsvp
from app.models.match import Match, MatchPlayer
from app.models.player import Player
from app.models.pod import Pod
from app.models.push import PushTarget
from app.services import identity
from app.services.tokens import create_auth_code
from tests.conftest import auth, make_player

# ---------- helpers ----------

_private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
_private_pem = _private_key.private_bytes(
    serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()
).decode()
_public_jwk = jwk.construct(
    _private_key.public_key().public_bytes(
        serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo
    ).decode(),
    "RS256",
).to_dict()
_public_jwk.update({"kid": "test-key", "use": "sig", "alg": "RS256"})


@pytest.fixture
def fake_providers(monkeypatch):
    """Point both providers' JWKS at our test key and configure audiences"""
    async def fake_get_jwks(url, force=False):
        return {"keys": [_public_jwk]}

    monkeypatch.setattr(identity, "_get_jwks", fake_get_jwks)
    monkeypatch.setattr(settings, "google_client_id", "web-client")
    monkeypatch.setattr(settings, "google_native_client_ids", ["ios-client", "android-client"])
    monkeypatch.setattr(settings, "apple_client_ids", ["app.podpal"])


def id_token(**claims) -> str:
    now = int(time.time())
    return jwt.encode({"iat": now, "exp": now + 600, **claims}, _private_pem, algorithm="RS256",
                      headers={"kid": "test-key"})


def google_token(**overrides) -> str:
    return id_token(**{
        "iss": "https://accounts.google.com", "aud": "ios-client", "sub": "g-123",
        "email": "alice@example.com", "email_verified": True, "name": "Alice", **overrides,
    })


def apple_token(**overrides) -> str:
    return id_token(**{
        "iss": "https://appleid.apple.com", "aud": "app.podpal", "sub": "a-456",
        "email": "alice@example.com", "email_verified": "true", **overrides,
    })


# ---------- access tokens ----------

@pytest.mark.asyncio
async def test_legacy_long_lived_token_still_accepted(client):
    player = await make_player("Alice")
    legacy = jwt.encode(
        {"sub": str(player.id), "exp": datetime.now(timezone.utc) + timedelta(days=30)},
        settings.jwt_secret_key, algorithm=settings.jwt_algorithm,
    )
    resp = await client.get("/api/auth/me", headers={"Authorization": f"Bearer {legacy}"})
    assert resp.status_code == 200


@pytest.mark.asyncio
async def test_token_with_wrong_audience_rejected(client):
    player = await make_player("Alice")
    now = datetime.now(timezone.utc)
    bad = jwt.encode(
        {"sub": str(player.id), "exp": now + timedelta(minutes=5), "iss": settings.jwt_issuer,
         "aud": "someone-else", "typ": "access"},
        settings.jwt_secret_key, algorithm=settings.jwt_algorithm,
    )
    resp = await client.get("/api/auth/me", headers={"Authorization": f"Bearer {bad}"})
    assert resp.status_code == 401


# ---------- code exchange + refresh rotation ----------

@pytest.mark.asyncio
async def test_auth_code_is_single_use(client):
    player = await make_player("Alice")
    code = await create_auth_code(str(player.id))

    resp = await client.post("/api/auth/token", json={"code": code})
    assert resp.status_code == 200
    body = resp.json()
    assert body["player"]["id"] == str(player.id)
    assert body["access_token"] and body["refresh_token"]

    assert (await client.post("/api/auth/token", json={"code": code})).status_code == 401


@pytest.mark.asyncio
async def test_refresh_rotates_and_detects_reuse(client, monkeypatch):
    player = await make_player("Alice")
    code = await create_auth_code(str(player.id))
    first = (await client.post("/api/auth/token", json={"code": code})).json()["refresh_token"]

    resp = await client.post("/api/auth/refresh", json={"refresh_token": first})
    assert resp.status_code == 200
    second = resp.json()["refresh_token"]
    assert second != first
    me = await client.get("/api/auth/me", headers={"Authorization": f"Bearer {resp.json()['access_token']}"})
    assert me.status_code == 200

    # Replaying the rotated token after the grace window revokes the whole family
    monkeypatch.setattr("app.services.tokens.REUSE_GRACE", timedelta(0))
    assert (await client.post("/api/auth/refresh", json={"refresh_token": first})).status_code == 401
    assert (await client.post("/api/auth/refresh", json={"refresh_token": second})).status_code == 401


@pytest.mark.asyncio
async def test_concurrent_refresh_within_grace_window_succeeds(client):
    player = await make_player("Alice")
    code = await create_auth_code(str(player.id))
    first = (await client.post("/api/auth/token", json={"code": code})).json()["refresh_token"]

    assert (await client.post("/api/auth/refresh", json={"refresh_token": first})).status_code == 200
    assert (await client.post("/api/auth/refresh", json={"refresh_token": first})).status_code == 200


@pytest.mark.asyncio
async def test_logout_revokes_refresh_token(client):
    player = await make_player("Alice")
    code = await create_auth_code(str(player.id))
    refresh = (await client.post("/api/auth/token", json={"code": code})).json()["refresh_token"]

    assert (await client.post("/api/auth/logout", json={"refresh_token": refresh})).status_code == 200
    assert (await client.post("/api/auth/refresh", json={"refresh_token": refresh})).status_code == 401


@pytest.mark.asyncio
async def test_logout_without_body_still_ok(client):
    assert (await client.post("/api/auth/logout")).status_code == 200


# ---------- native sign-in ----------

@pytest.mark.asyncio
async def test_google_native_creates_then_reuses_player(client, fake_providers):
    resp = await client.post("/api/auth/google/native", json={"id_token": google_token(), "client": "ios"})
    assert resp.status_code == 200
    body = resp.json()
    assert body["player"]["name"] == "Alice"
    assert body["refresh_token"]

    again = await client.post("/api/auth/google/native",
                              json={"id_token": google_token(aud="android-client"), "client": "android"})
    assert again.json()["player"]["id"] == body["player"]["id"]
    assert await Player.find(Player.google_id == "g-123").count() == 1


@pytest.mark.asyncio
async def test_google_native_rejects_unknown_audience_and_unverified_email(client, fake_providers):
    bad_aud = await client.post("/api/auth/google/native", json={"id_token": google_token(aud="evil"), "client": "ios"})
    assert bad_aud.status_code == 401
    unverified = await client.post("/api/auth/google/native",
                                   json={"id_token": google_token(email_verified=False), "client": "ios"})
    assert unverified.status_code == 401


@pytest.mark.asyncio
async def test_google_native_rejects_token_signed_by_other_key(client, fake_providers):
    other = rsa.generate_private_key(public_exponent=65537, key_size=2048).private_bytes(
        serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()
    ).decode()
    forged = jwt.encode({"iss": "https://accounts.google.com", "aud": "ios-client", "sub": "g-1",
                         "email": "x@example.com", "email_verified": True, "exp": int(time.time()) + 600},
                        other, algorithm="RS256", headers={"kid": "test-key"})
    resp = await client.post("/api/auth/google/native", json={"id_token": forged, "client": "ios"})
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_apple_links_to_existing_google_account_by_email(client, fake_providers):
    google = (await client.post("/api/auth/google/native",
                                json={"id_token": google_token(), "client": "ios"})).json()
    apple = await client.post("/api/auth/apple/native",
                              json={"identity_token": apple_token(), "client": "ios", "name": "Alice A"})
    assert apple.status_code == 200
    assert apple.json()["player"]["id"] == google["player"]["id"]
    linked = await Player.get(google["player"]["id"])
    assert linked.apple_id == "a-456"


@pytest.mark.asyncio
async def test_apple_private_relay_without_name(client, fake_providers):
    token = apple_token(sub="a-999", email="abc@privaterelay.appleid.com")
    resp = await client.post("/api/auth/apple/native", json={"identity_token": token, "client": "ios"})
    assert resp.status_code == 200
    assert resp.json()["player"]["name"] == "abc"


# ---------- account deletion / export ----------

@pytest.mark.asyncio
async def test_delete_account_scrubs_pii_and_keeps_pod_admin(client):
    alice = Player(name="Alice", avatar="A", email="alice@example.com", google_id="g-1")
    await alice.insert()
    bob = await make_player("Bob")
    pod = Pod(name="Pod", creator_id=str(alice.id), admin_ids=[str(alice.id)],
              member_ids=[str(alice.id), str(bob.id)])
    await pod.insert()
    await alice.set({Player.pod_ids: [str(pod.id)], Player.current_pod_id: str(pod.id)})
    match = Match(
        players=[
            MatchPlayer(player_id=str(alice.id), player_name="Alice", deck_id="d1", deck_name="D1", is_winner=True),
            MatchPlayer(player_id=str(bob.id), player_name="Bob", deck_id="d2", deck_name="D2"),
        ],
        winner_player_id=str(alice.id), winner_deck_id="d1", pod_id=str(pod.id),
    )
    await match.insert()
    code = await create_auth_code(str(alice.id))
    refresh = (await client.post("/api/auth/token", json={"code": code})).json()["refresh_token"]

    resp = await client.delete("/api/auth/me", headers=auth(alice))
    assert resp.status_code == 204

    deleted = await Player.get(alice.id)
    assert deleted.deleted_at is not None
    assert deleted.email is None and deleted.google_id is None
    assert deleted.name == "Former player"

    pod = await Pod.get(pod.id)
    assert pod.member_ids == [str(bob.id)]
    assert pod.admin_ids == [str(bob.id)]
    assert pod.creator_id == str(bob.id)

    match = await Match.get(match.id)
    names = {p.player_id: p.player_name for p in match.players}
    assert names == {str(alice.id): "Former player", str(bob.id): "Bob"}

    assert (await client.get("/api/auth/me", headers=auth(alice))).status_code == 401
    assert (await client.post("/api/auth/refresh", json={"refresh_token": refresh})).status_code == 401
    assert await RefreshToken.find(RefreshToken.player_id == str(alice.id), RefreshToken.revoked_at == None).count() == 0  # noqa: E711


@pytest.mark.asyncio
async def test_delete_account_clears_push_devices_and_game_night_answers(client):
    alice = await make_player("Alice")
    bob = await make_player("Bob")
    await alice.set({Player.discord_id: "d-alice", Player.discord_username: "alice"})
    await PushTarget(player_id=str(alice.id), kind="expo", token="ExponentPushToken[alice]").insert()
    await PushTarget(player_id=str(bob.id), kind="expo", token="ExponentPushToken[bob]").insert()
    start = datetime(2026, 12, 1, 19)
    night = GameNight(pod_id="p1", starts_at=start, ends_at=start + timedelta(hours=4), rsvps=[
        Rsvp(player_id=str(alice.id), discord_user_id="d-alice", display_name="Alice", answer="going"),
        Rsvp(player_id=str(bob.id), display_name="Bob", answer="maybe"),
    ])
    await night.insert()

    assert (await client.delete("/api/auth/me", headers=auth(alice))).status_code == 204

    assert [t.player_id for t in await PushTarget.find_all().to_list()] == [str(bob.id)]
    night = await GameNight.get(night.id)
    answers = [(r.player_id, r.discord_user_id, r.display_name, r.answer) for r in night.rsvps]
    assert answers == [(str(alice.id), None, "Former player", "going"), (str(bob.id), None, "Bob", "maybe")]


@pytest.mark.asyncio
async def test_deleted_account_signs_up_fresh(client, fake_providers):
    first = (await client.post("/api/auth/google/native",
                               json={"id_token": google_token(), "client": "ios"})).json()
    await client.delete("/api/auth/me", headers={"Authorization": f"Bearer {first['access_token']}"})

    second = (await client.post("/api/auth/google/native",
                                json={"id_token": google_token(), "client": "ios"})).json()
    assert second["player"]["id"] != first["player"]["id"]


@pytest.mark.asyncio
async def test_export_contains_profile_and_matches(client):
    alice = Player(name="Alice", avatar="A", email="alice@example.com")
    await alice.insert()
    bob = await make_player("Bob")
    await Match(
        players=[
            MatchPlayer(player_id=str(alice.id), player_name="Alice", deck_id="d1", deck_name="D1", is_winner=True),
            MatchPlayer(player_id=str(bob.id), player_name="Bob", deck_id="d2", deck_name="D2"),
        ],
        winner_player_id=str(alice.id), winner_deck_id="d1",
    ).insert()

    resp = await client.get("/api/auth/me/export", headers=auth(alice))
    assert resp.status_code == 200
    data = resp.json()
    assert data["profile"]["email"] == "alice@example.com"
    assert len(data["matches"]) == 1
    assert (await client.get("/api/auth/me/export")).status_code == 401
