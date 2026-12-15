"""Linked decklists: versions, weekly refresh, and hidden lists (needs a MongoDB).

Uses MTG_TEST_MONGO_URL (default mongodb://localhost:27099, the mtg-test-mongo
container) and a throwaway database; skipped if no MongoDB is reachable. The
Moxfield / ManaBox fetch is replaced by a fake so no network is used.
"""
import asyncio
import os
import uuid
from datetime import datetime, timedelta

import httpx
import pytest
from beanie import init_beanie

from app.database import DOCUMENT_MODELS
from fastapi import HTTPException
from pymongo import AsyncMongoClient

from app.database import init_db  # noqa: F401  (keeps the model list in one place)
from app.models.analytics import EloHistoryEntry, PlayerEloRating
from app.models.decklist import DeckList, DeckListVersion
from app.models.event import Event
from app.models.match import Match, MatchPlayer
from app.models.player import Deck, Player
from app.models.pod import Pod, PodInvite
from app.models.season import SeasonAward, SeasonFinalization
from app.routers import decklists as routes
from app.routers.decks import delete_deck
from app.routers.players import get_player_detail
from app.services.decklists import bracket as bracket_service
from app.services.decklists import sync
from app.services.decklists.common import DecklistError, ParsedDeck, make_card
from app.services.seasons import SeasonScope
from app.utils.jwt import create_access_token

MONGO_URL = os.environ.get("MTG_TEST_MONGO_URL", "mongodb://localhost:27099")
MODELS = DOCUMENT_MODELS
SECRET_CARD = "Zzyzx, Hidden Sentinel"
SECRET_ID = "SecretDeckId123"
URL = f"https://moxfield.com/decks/{SECRET_ID}"
T0 = datetime(2026, 12, 1, 12, 0)


class FakeSource:
    """Stands in for Moxfield/ManaBox: returns whatever list it currently holds."""

    def __init__(self):
        self.cards = [
            make_card("Kibo, Uktabi Prince", 1, "commander"),
            make_card("Sol Ring", 1, "mainboard"),
            make_card("Forest", 30, "mainboard"),
            make_card(SECRET_CARD, 1, "mainboard"),
            make_card("Monkey Cage", 1, "maybeboard"),
        ]
        self.error: DecklistError | None = None
        self.calls = 0

    async def pull(self, url, client=None):
        self.calls += 1
        if self.error:
            raise self.error
        return ParsedDeck(source="moxfield", source_deck_id=SECRET_ID, url=URL, name="Kibo",
                          cards=[c.model_copy() for c in self.cards])


async def setup_world():
    owner = await Player(name="Owner").insert()
    friend = await Player(name="Friend").insert()
    pod = await Pod(name="Pod", creator_id=str(owner.id), admin_ids=[str(owner.id)],
                    member_ids=[str(owner.id), str(friend.id)]).insert()
    for p in (owner, friend):
        await p.set({Player.pod_ids: [str(pod.id)], Player.current_pod_id: str(pod.id)})
    deck = await Deck(name="Bananas", player_id=str(owner.id), commander="Kibo, Uktabi Prince").insert()
    await owner.set({Player.deck_ids: [str(deck.id)]})
    return owner, friend, pod, deck


async def run_with_test_db(check, monkeypatch):
    client = AsyncMongoClient(MONGO_URL, serverSelectionTimeoutMS=1500)
    try:
        await client.admin.command("ping")
    except Exception:
        await client.close()
        return False
    name = f"test_decklists_{uuid.uuid4().hex[:8]}"
    source = FakeSource()
    monkeypatch.setattr(sync, "pull", source.pull)
    try:
        await init_beanie(database=client[name], document_models=MODELS)
        await check(source)
    finally:
        await client.drop_database(name)
        await client.close()
    return True


def run(check, monkeypatch):
    if not asyncio.run(run_with_test_db(check, monkeypatch)):
        pytest.skip(f"MongoDB not reachable at {MONGO_URL}")


# --- versions ----------------------------------------------------------------

def test_link_makes_version_one(monkeypatch):
    async def check(source):
        owner, _, _, deck = await setup_world()
        out = await routes.put_decklist(deck.id, routes.LinkRequest(url=URL), owner)
        assert out["version"] == 1 and out["source"] == "moxfield" and out["visibility"] == "shown"
        assert out["card_count"] == 33  # maybeboard not counted
        versions = await routes.list_versions(deck.id, owner)
        assert [(v["number"], v["added"], v["removed"]) for v in versions] == [(1, [], [])]

    run(check, monkeypatch)


def test_refresh_unchanged_keeps_version(monkeypatch):
    async def check(source):
        _, _, _, deck = await setup_world()
        dl = await sync.link_deck(deck, URL, now=T0)
        later = T0 + timedelta(days=7)
        # A new printing and a maybeboard change are not a new version
        source.cards[1] = make_card("Sol Ring", 1, "mainboard", scryfall_id="other-printing")
        source.cards[4] = make_card("Mox Diamond", 1, "maybeboard")
        dl = await sync.refresh_list(dl, now=later)
        assert dl.version == 1
        assert dl.last_checked_at == later and dl.last_changed_at == T0
        assert dl.next_check_at == later + timedelta(days=7)
        assert any(c.name == "Mox Diamond" for c in dl.cards)  # current list still updated
        assert await DeckListVersion.find(DeckListVersion.deck_id == str(deck.id)).count() == 1

    run(check, monkeypatch)


def test_refresh_changed_makes_new_version(monkeypatch):
    async def check(source):
        owner, _, _, deck = await setup_world()
        dl = await sync.link_deck(deck, URL, now=T0)
        source.cards[2] = make_card("Forest", 29, "mainboard")
        source.cards.append(make_card("Birds of Paradise", 1, "mainboard"))
        later = T0 + timedelta(days=7)
        dl = await sync.refresh_list(dl, now=later)
        assert dl.version == 2 and dl.last_changed_at == later
        versions = await routes.list_versions(deck.id, owner)
        assert [v["number"] for v in versions] == [2, 1]
        assert versions[0]["added"] == [{"name": "Birds of Paradise", "board": "mainboard", "quantity": 1}]
        assert versions[0]["removed"] == [{"name": "Forest", "board": "mainboard", "quantity": 1}]
        one = await routes.get_version(deck.id, 1, owner)
        assert next(c for c in one["cards"] if c["name"] == "Forest")["quantity"] == 30

    run(check, monkeypatch)


def test_refresh_failure_is_kept_and_retried_next_day(monkeypatch):
    async def check(source):
        _, _, _, deck = await setup_world()
        dl = await sync.link_deck(deck, URL, now=T0)
        source.error = DecklistError("Moxfield turned PodPal away.", 502)
        later = T0 + timedelta(days=7)
        with pytest.raises(DecklistError):
            await sync.refresh_list(dl, now=later)
        stored = await DeckList.find_one(DeckList.deck_id == str(deck.id))
        assert stored.last_error == "Moxfield turned PodPal away."
        assert stored.next_check_at == later + timedelta(days=1)
        assert stored.version == 1 and len(stored.cards) == 5  # list kept as it was

        source.error = None
        stored = await sync.refresh_list(stored, now=later + timedelta(days=1))
        assert stored.last_error is None

    run(check, monkeypatch)


def test_refresh_due_only_touches_due_lists(monkeypatch):
    async def check(source):
        owner, _, _, deck = await setup_world()
        other = await Deck(name="Other", player_id=str(owner.id), commander="X").insert()
        await sync.link_deck(deck, URL, now=T0)
        await sync.link_deck(other, URL, now=T0 + timedelta(days=3))
        source.calls = 0
        checked = await sync.refresh_due(now=T0 + timedelta(days=7), client=httpx.AsyncClient())
        assert checked == 1 and source.calls == 1
        assert await sync.refresh_due(now=T0 + timedelta(days=7, hours=1), client=httpx.AsyncClient()) == 0
        assert await sync.refresh_due(now=T0 + timedelta(days=10), client=httpx.AsyncClient()) == 1

    run(check, monkeypatch)


def test_relink_to_another_deck_is_compared(monkeypatch):
    async def check(source):
        _, _, _, deck = await setup_world()
        await sync.link_deck(deck, URL, now=T0)
        source.cards = [make_card("Kibo, Uktabi Prince", 1, "commander"), make_card("Island", 99, "mainboard")]
        dl = await sync.link_deck(deck, "https://manabox.app/decks/abc", now=T0 + timedelta(hours=1))
        assert dl.version == 2
        assert DeckList.find(DeckList.deck_id == str(deck.id))  # still one list
        assert await DeckList.find(DeckList.deck_id == str(deck.id)).count() == 1

    run(check, monkeypatch)


# --- owner-only actions ------------------------------------------------------

def test_only_owner_can_link_refresh_hide_or_unlink(monkeypatch):
    async def check(source):
        owner, friend, _, deck = await setup_world()
        await routes.put_decklist(deck.id, routes.LinkRequest(url=URL), owner)
        for call in (
            routes.put_decklist(deck.id, routes.LinkRequest(url=URL), friend),
            routes.patch_decklist(deck.id, routes.VisibilityRequest(visibility="hidden"), friend),
            routes.refresh_decklist(deck.id, friend),
            routes.delete_decklist(deck.id, friend),
        ):
            with pytest.raises(HTTPException) as err:
                await call
            assert err.value.status_code == 403

    run(check, monkeypatch)


def test_bad_link_is_refused(monkeypatch):
    async def check(source):
        owner, _, _, deck = await setup_world()
        monkeypatch.undo()  # use the real pull: the link is refused before any fetch
        with pytest.raises(HTTPException) as err:
            await routes.put_decklist(deck.id, routes.LinkRequest(url="https://tappedout.net/mtg-decks/kibo/"), owner)
        assert err.value.status_code == 400

    run(check, monkeypatch)


# --- hidden lists ------------------------------------------------------------

def test_hidden_list_owner_only(monkeypatch):
    async def check(source):
        owner, friend, _, deck = await setup_world()
        await routes.put_decklist(deck.id, routes.LinkRequest(url=URL), owner)

        shown = await routes.get_decklist(deck.id, friend)
        assert any(c["name"] == SECRET_CARD for c in shown["cards"])
        assert "last_error" not in shown and shown["is_owner"] is False

        out = await routes.patch_decklist(deck.id, routes.VisibilityRequest(visibility="hidden"), owner)
        assert out["visibility"] == "hidden"

        for viewer in (friend, None):
            for call in (
                routes.get_decklist(deck.id, viewer),
                routes.list_versions(deck.id, viewer),
                routes.get_version(deck.id, 1, viewer),
            ):
                with pytest.raises(HTTPException) as err:
                    await call
                assert err.value.status_code == 404 and err.value.detail == routes.NO_DECKLIST

        mine = await routes.get_decklist(deck.id, owner)
        assert mine["is_owner"] is True and any(c["name"] == SECRET_CARD for c in mine["cards"])

    run(check, monkeypatch)


def test_player_detail_flags_only_viewable_lists(monkeypatch):
    async def check(source):
        owner, friend, _, deck = await setup_world()
        scope = SeasonScope(kind="all")
        detail = await get_player_detail(owner.id, friend, scope)
        assert detail["decks"][0]["has_decklist"] is False

        await routes.put_decklist(deck.id, routes.LinkRequest(url=URL), owner)
        assert (await get_player_detail(owner.id, friend, scope))["decks"][0]["has_decklist"] is True

        await routes.patch_decklist(deck.id, routes.VisibilityRequest(visibility="hidden"), owner)
        assert (await get_player_detail(owner.id, friend, scope))["decks"][0]["has_decklist"] is False
        assert (await get_player_detail(owner.id, None, scope))["decks"][0]["has_decklist"] is False
        assert (await get_player_detail(owner.id, owner, scope))["decks"][0]["has_decklist"] is True

    run(check, monkeypatch)


def test_hidden_list_does_not_leak_through_any_get_route(monkeypatch):
    """Every GET route in the app, called as a pod-mate, never shows a hidden card or its link."""
    from app.main import app

    async def check(source):
        owner, friend, pod, deck = await setup_world()
        await routes.put_decklist(deck.id, routes.LinkRequest(url=URL), owner)
        await routes.patch_decklist(deck.id, routes.VisibilityRequest(visibility="hidden"), owner)
        match = await Match(
            players=[MatchPlayer(player_id=str(p.id), player_name=p.name, deck_id=str(deck.id), deck_name="Bananas")
                     for p in (owner, friend, owner)],
            winner_player_id=str(owner.id), winner_deck_id=str(deck.id), pod_id=str(pod.id),
            match_date=T0.date(),
        ).insert()
        values = {"deck_id": str(deck.id), "player_id": str(owner.id), "pod_id": str(pod.id),
                  "match_id": str(match.id), "number": "1"}
        headers = {"Authorization": f"Bearer {create_access_token(str(friend.id))}"}
        transport = httpx.ASGITransport(app=app)
        checked = 0
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            for route in app.routes:
                if "GET" not in getattr(route, "methods", set()) or not route.path.startswith("/api/"):
                    continue
                path = route.path
                for name in getattr(route, "param_convertors", {}):
                    path = path.replace("{" + name + "}", values.get(name, str(deck.id)))
                for h in (headers, {}):
                    response = await client.get(path, headers=h)
                    assert SECRET_CARD not in response.text, path
                    assert SECRET_ID not in response.text, path
                    checked += 1
        assert checked > 40

    run(check, monkeypatch)


def test_deleting_a_deck_removes_its_list(monkeypatch):
    async def check(source):
        owner, _, _, deck = await setup_world()
        await routes.put_decklist(deck.id, routes.LinkRequest(url=URL), owner)
        await delete_deck(deck.id, owner)
        assert await DeckList.find_all().count() == 0
        assert await DeckListVersion.find_all().count() == 0

    run(check, monkeypatch)


def test_hidden_list_still_shows_stats_and_bracket_without_card_names(monkeypatch):
    async def fake_spellbook(cards, client):
        return {"cards": [{"card": {"name": SECRET_CARD}, "gameChanger": True}], "combos": []}

    monkeypatch.setattr(bracket_service, "fetch_spellbook", fake_spellbook)
    # The Game Changers list is ours; the secret card stands in for one
    real = bracket_service.is_game_changer
    monkeypatch.setattr(bracket_service, "is_game_changer", lambda name: name == SECRET_CARD or real(name))

    async def check(source):
        owner, friend, _, deck = await setup_world()
        scope = SeasonScope(kind="all")
        await routes.put_decklist(deck.id, routes.LinkRequest(url=URL), owner)
        await routes.patch_decklist(deck.id, routes.VisibilityRequest(visibility="hidden"), owner)

        detail = await get_player_detail(owner.id, friend, scope)
        assert detail["decks"][0]["has_decklist"] is False
        assert detail["decks"][0]["has_deck_stats"] is True

        stats = await routes.get_stats(deck.id)
        assert stats["card_count"] == 33  # the maybeboard stays out
        assert SECRET_CARD not in str(stats)

        theirs = await routes.get_bracket(deck.id, friend)
        assert theirs["bracket"] == 3 and theirs["cards_hidden"] is True
        assert theirs["counts"]["game_changers"] == 1 and theirs["game_changers"] == []
        assert SECRET_CARD not in str(theirs)

        mine = await routes.get_bracket(deck.id, owner)
        assert mine["game_changers"] == [SECRET_CARD] and mine["cards_hidden"] is False

        monkeypatch.setattr(bracket_service, "HIDDEN_LIST_SHOWS_BRACKET_CARDS", True)
        assert (await routes.get_bracket(deck.id, friend))["game_changers"] == [SECRET_CARD]

        await routes.delete_decklist(deck.id, owner)
        with pytest.raises(HTTPException):
            await routes.get_stats(deck.id)

    run(check, monkeypatch)


def test_refresh_stale_brackets_recomputes_old_rules(monkeypatch):
    async def fake_spellbook(cards, client):
        return {"cards": [], "combos": []}

    monkeypatch.setattr(bracket_service, "fetch_spellbook", fake_spellbook)

    async def check(source):
        owner, _, _, deck = await setup_world()
        await routes.put_decklist(deck.id, routes.LinkRequest(url=URL), owner)
        deck_list = await DeckList.find_one(DeckList.deck_id == str(deck.id))
        await deck_list.set({DeckList.bracket: {"bracket": 2, "rules": 2, "combos": []},
                             DeckList.bracket_version: deck_list.version})

        assert await bracket_service.refresh_stale_brackets() == 1

        saved = await DeckList.find_one(DeckList.deck_id == str(deck.id))
        assert saved.bracket["rules"] == bracket_service.RULES_VERSION
        assert await bracket_service.refresh_stale_brackets() == 0

    run(check, monkeypatch)
