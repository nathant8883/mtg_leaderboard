"""Response-model coverage for auth/players/decks/matches/scryfall endpoints the
contract snapshot doesn't exercise. Runs under STRICT_RESPONSE_MODELS (see conftest),
so any key a handler emits that its response model doesn't declare fails here."""
from datetime import date

import pytest

from app.config import settings
from app.models.analytics import EloHistoryEntry, PlayerEloRating
from app.models.match import Match, MatchPlayer
from app.models.player import Deck
from app.models.pod import Pod
from app.models.season import SeasonAward
from app.routers import auth as auth_router
from app.services.identity import VerifiedIdentity
from app.services.scryfall import scryfall_service
from app.services.tokens import create_auth_code
from tests.conftest import auth, make_player

KRENKO = {
    "name": "Krenko, Mob Boss",
    "image_small": "https://cards.scryfall.io/small/front/c/d/krenko.jpg",
    "image_normal": "https://cards.scryfall.io/normal/front/c/d/krenko.jpg",
    "image_art_crop": "https://cards.scryfall.io/art_crop/front/c/d/krenko.jpg",
    "color_identity": ["R"],
    "type_line": "Legendary Creature — Goblin Warrior",
    "mana_cost": "{2}{R}{R}",
}
TALRAND = {
    **KRENKO,
    "name": "Talrand, Sky Summoner",
    "image_art_crop": None,
    "color_identity": ["U"],
    "type_line": "Legendary Creature — Merfolk Wizard",
    "mana_cost": "{2}{U}{U}",
}


@pytest.fixture
def fake_scryfall(monkeypatch):
    cards = {c["name"]: c for c in (KRENKO, TALRAND)}

    async def get_commander_details(name):
        card = cards.get(name)
        return {**card, "oracle_text": "{T}: Create X 1/1 red Goblin creature tokens."} if card else None

    async def search_commanders(query, limit=20):
        return [c for c in cards.values() if query.lower() in c["name"].lower()][:limit]

    async def get_commander_printings(name):
        if name not in cards:
            return []
        return [
            {"name": name, "set_name": "Dominaria United", "set_code": "dmu", "collector_number": "137",
             "illustration_id": "3f0c1b2e-0000-4000-8000-000000000001", "image_small": None,
             "image_normal": cards[name]["image_normal"], "image_art_crop": cards[name]["image_art_crop"]},
            {"name": name, "set_name": "Magic 2013", "set_code": "m13", "collector_number": "139",
             "illustration_id": None, "image_small": cards[name]["image_small"],
             "image_normal": cards[name]["image_normal"], "image_art_crop": None},
        ]

    monkeypatch.setattr(scryfall_service, "get_commander_details", get_commander_details)
    monkeypatch.setattr(scryfall_service, "search_commanders", search_commanders)
    monkeypatch.setattr(scryfall_service, "get_commander_printings", get_commander_printings)


def assert_login(body: dict, player_id: str):
    assert set(body) == {"access_token", "refresh_token", "token_type", "expires_in", "player"}
    assert body["token_type"] == "bearer"
    assert isinstance(body["expires_in"], int)
    assert body["player"]["id"] == player_id
    assert set(body["player"]) == {"id", "name", "email", "avatar", "picture"}


# ---------- auth ----------

@pytest.mark.asyncio
async def test_token_refresh_logout(client):
    alice = await make_player("Alice")
    r = await client.post("/api/auth/token", json={"code": await create_auth_code(str(alice.id))})
    assert r.status_code == 200
    assert_login(r.json(), str(alice.id))

    r = await client.post("/api/auth/refresh", json={"refresh_token": r.json()["refresh_token"]})
    assert r.status_code == 200
    assert set(r.json()) == {"access_token", "refresh_token", "token_type", "expires_in"}

    r = await client.post("/api/auth/logout", json={"refresh_token": r.json()["refresh_token"]})
    assert r.status_code == 200
    assert r.json() == {"message": "Logged out successfully"}


@pytest.mark.asyncio
async def test_native_logins(client, monkeypatch):
    async def google(token):
        return VerifiedIdentity(provider="google", subject="g-1", email="g@example.com", name="Gee",
                                picture="https://example.com/g.png")

    async def apple(token, name):
        return VerifiedIdentity(provider="apple", subject="a-1", email=None, name=name)

    monkeypatch.setattr(auth_router, "verify_google_id_token", google)
    monkeypatch.setattr(auth_router, "verify_apple_identity_token", apple)

    r = await client.post("/api/auth/google/native", json={"id_token": "x", "client": "ios"})
    assert r.status_code == 200
    assert r.json()["player"]["email"] == "g@example.com"

    r = await client.post("/api/auth/apple/native",
                          json={"identity_token": "x", "client": "android", "name": "Ay"})
    assert r.status_code == 200
    assert r.json()["player"]["email"] is None


@pytest.mark.asyncio
async def test_dev_login(client, monkeypatch):
    monkeypatch.setattr(settings, "environment", "development")
    r = await client.post("/api/auth/dev/login")
    assert r.status_code == 200
    assert r.json()["player"]["name"] == "Dev User"


@pytest.mark.asyncio
async def test_export_me(client):
    alice = await make_player("Alice")
    bob = await make_player("Bob")
    pid = str(alice.id)
    pod = Pod(name="Pod", creator_id=pid, admin_ids=[pid], member_ids=[pid, str(bob.id)])
    await pod.insert()
    deck = Deck(name="Goblins", player_id=pid, commander=KRENKO["name"], colors=["R"])
    await deck.insert()
    other = Deck(name="Fish", player_id=str(bob.id), commander=TALRAND["name"])
    await other.insert()
    await alice.set({"deck_ids": [str(deck.id)], "pod_ids": [str(pod.id)], "current_pod_id": str(pod.id)})
    match = Match(
        players=[
            MatchPlayer(player_id=pid, player_name="Alice", deck_id=str(deck.id), deck_name="Goblins",
                        deck_colors=["R"], elimination_order=1, is_winner=True),
            MatchPlayer(player_id=str(bob.id), player_name="Bob", deck_id=str(other.id), deck_name="Fish",
                        elimination_order=2, eliminated_by_player_id=pid, elimination_type="kill"),
        ],
        winner_player_id=pid, winner_deck_id=str(deck.id), pod_id=str(pod.id), match_date=date(2026, 7, 1),
        duration_seconds=1200,
    )
    await match.insert()
    await PlayerEloRating(player_id=pid, pod_id=str(pod.id), current_elo=1016.0, games_rated=1).insert()
    await EloHistoryEntry(player_id=pid, pod_id=str(pod.id), match_id=str(match.id),
                          elo_before=1000.0, elo_after=1016.0, elo_change=16.0).insert()
    await SeasonAward(pod_id=str(pod.id), season=1, award_type="player_placement", placement=1,
                      player_id=pid, player_name="Alice",
                      stats={"games_played": 1, "wins": 1, "win_rate": 100.0, "elo": 1016, "peak_elo": None}).insert()

    r = await client.get("/api/auth/me/export", headers=auth(alice))
    assert r.status_code == 200
    body = r.json()
    assert body["exported_at"].endswith("Z")
    assert body["profile"]["id"] == pid
    assert body["pods"] == [{"id": str(pod.id), "name": "Pod", "is_admin": True}]
    assert [d["id"] for d in body["decks"]] == [str(deck.id)]
    assert body["matches"][0]["players"][1]["elimination_type"] == "kill"
    assert body["matches"][0]["match_date"] == "2026-07-01"
    assert body["elo_ratings"][0]["current_elo"] == 1016.0
    assert body["elo_history"][0]["elo_change"] == 16.0
    assert body["season_awards"][0]["stats"] == {"games_played": 1, "wins": 1, "win_rate": 100.0,
                                                 "elo": 1016, "peak_elo": None}


# ---------- players ----------

@pytest.mark.asyncio
async def test_update_player(client):
    alice = await make_player("Alice")
    r = await client.put(f"/api/players/{alice.id}", headers=auth(alice),
                         json={"name": "Alicia", "avatar": "Z", "deck_ids": []})
    assert r.status_code == 200
    assert set(r.json()) == {"id", "name", "avatar", "deck_ids", "created_at"}
    assert r.json()["name"] == "Alicia"


# ---------- decks ----------

DECK_KEYS = {"id", "name", "player_id", "commander", "commander_image_url", "colors", "disabled",
             "is_quick_deck", "created_by_player_id", "dice", "created_at"}


@pytest.mark.asyncio
async def test_deck_lifecycle(client, fake_scryfall):
    alice = await make_player("Alice")
    bob = await make_player("Bob")

    r = await client.post("/api/decks/", headers=auth(alice), json={"name": "Goblins", "commander": KRENKO["name"]})
    assert r.status_code == 201
    assert set(r.json()) == DECK_KEYS
    assert r.json()["colors"] == ["R"]
    assert r.json()["commander_image_url"] == KRENKO["image_art_crop"]
    deck_id = r.json()["id"]

    r = await client.put(f"/api/decks/{deck_id}", headers=auth(alice),
                         json={"name": "Fish", "commander": TALRAND["name"]})
    assert r.status_code == 200
    assert r.json()["colors"] == ["U"]
    assert r.json()["commander_image_url"] == TALRAND["image_normal"]

    r = await client.post("/api/decks/quick", headers=auth(bob),
                          json={"target_player_id": str(alice.id), "name": "Gift", "commander": KRENKO["name"]})
    assert r.status_code == 201
    assert r.json()["is_quick_deck"] is True
    assert r.json()["created_by_player_id"] == str(bob.id)
    quick_id = r.json()["id"]

    r = await client.get("/api/decks/pending", headers=auth(alice))
    assert r.status_code == 200
    assert [d["id"] for d in r.json()] == [quick_id]
    assert set(r.json()[0]) == DECK_KEYS | {"created_by_player_name"}
    assert r.json()[0]["created_by_player_name"] == "Bob"

    r = await client.post(f"/api/decks/{quick_id}/accept", headers=auth(alice))
    assert r.status_code == 200
    assert r.json()["is_quick_deck"] is False
    assert r.json()["created_by_player_id"] is None


# ---------- scryfall ----------

@pytest.mark.asyncio
async def test_scryfall_proxy(client, fake_scryfall):
    r = await client.get("/api/scryfall/commanders/search", params={"q": "kr"})
    assert r.status_code == 200
    assert [c["name"] for c in r.json()["results"]] == [KRENKO["name"]]

    r = await client.get(f"/api/scryfall/commanders/{TALRAND['name']}")
    assert r.status_code == 200
    assert r.json()["color_identity"] == ["U"]
    assert r.json()["image_art_crop"] is None
    assert "oracle_text" in r.json()

    r = await client.get(f"/api/scryfall/commanders/{KRENKO['name']}/printings")
    assert r.status_code == 200
    assert [p["set_code"] for p in r.json()["printings"]] == ["dmu", "m13"]

    r = await client.get("/api/scryfall/commanders/Nobody/printings")
    assert r.status_code == 404
