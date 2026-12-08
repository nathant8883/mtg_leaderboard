"""Reading decklists from ManaBox pages and Moxfield JSON (saved samples, no network)."""
import asyncio
import json
from pathlib import Path

import httpx
import pytest

from app.models.decklist import DeckCard
from app.services.decklists.common import DecklistError, make_card, normalize_card_name
from app.services.decklists.links import parse_link
from app.services.decklists.manabox import fetch_manabox, parse_manabox_page
from app.services.decklists.moxfield import fetch_moxfield, parse_moxfield_deck
from app.services.decklists.scryfall_cards import enrich_cards
from app.services.decklists.versions import diff_cards

FIXTURES = Path(__file__).parent / "fixtures" / "decklists"
MANABOX_URL = "https://manabox.app/decks/8nbclAg4QAONeTpCSYaZaA"


def manabox_page() -> str:
    return (FIXTURES / "manabox_bananas.html").read_text()


def moxfield_json() -> dict:
    return json.loads((FIXTURES / "moxfield_handmade_boards.json").read_text())


def moxfield_real() -> dict:
    return json.loads((FIXTURES / "moxfield_real_trimmed.json").read_text())


# --- links -------------------------------------------------------------------

@pytest.mark.parametrize("url, expected", [
    ("https://moxfield.com/decks/Xk3fT2mPq0aBcDeFgHiJkL",
     ("moxfield", "Xk3fT2mPq0aBcDeFgHiJkL", "https://moxfield.com/decks/Xk3fT2mPq0aBcDeFgHiJkL")),
    ("https://www.moxfield.com/decks/Xk3fT2mPq0aBcDeFgHiJkL/primer?x=1",
     ("moxfield", "Xk3fT2mPq0aBcDeFgHiJkL", "https://moxfield.com/decks/Xk3fT2mPq0aBcDeFgHiJkL")),
    ("moxfield.com/decks/abc-DEF_123", ("moxfield", "abc-DEF_123", "https://moxfield.com/decks/abc-DEF_123")),
    ("  https://manabox.app/decks/8nbclAg4QAONeTpCSYaZaA  ", ("manabox", "8nbclAg4QAONeTpCSYaZaA", MANABOX_URL)),
    ("https://www.manabox.app/decks/8nbclAg4QAONeTpCSYaZaA#cards", ("manabox", "8nbclAg4QAONeTpCSYaZaA", MANABOX_URL)),
])
def test_parse_link(url, expected):
    assert parse_link(url) == expected


@pytest.mark.parametrize("url", [
    "", "https://archidekt.com/decks/baby_lasagna", "https://archidekt.com/u/someone",
    "https://moxfield.com/users/someone",
    "https://moxfield.com/decks/", "https://evil.example/moxfield.com/decks/abc",
])
def test_parse_link_rejects(url):
    with pytest.raises(DecklistError):
        parse_link(url)


# --- names -------------------------------------------------------------------

def test_normalize_card_name():
    assert normalize_card_name("Lim-Dûl's Vault") == "lim-dul's vault"
    assert normalize_card_name("  Growing Rites of Itlimoc //Itlimoc, Cradle of the Sun ") == \
        "growing rites of itlimoc // itlimoc, cradle of the sun"
    assert normalize_card_name("Fire/Ice") == "fire // ice"
    assert normalize_card_name("Æther Vial") == normalize_card_name("Æther  Vial")


# --- ManaBox -----------------------------------------------------------------

def test_manabox_page_parses_whole_deck():
    deck = parse_manabox_page(manabox_page(), "8nbclAg4QAONeTpCSYaZaA", MANABOX_URL)
    assert deck.source == "manabox"
    assert deck.name == "Bananas!"
    assert sum(c.quantity for c in deck.cards) == 100
    commanders = [c for c in deck.cards if c.board == "commander"]
    assert [c.name for c in commanders] == ["Kibo, Uktabi Prince"]
    assert {c.board for c in deck.cards} == {"commander", "mainboard"}
    # Every card carries its Scryfall printing id (taken from its Scryfall image)
    assert all(c.scryfall_id and len(c.scryfall_id) == 36 for c in deck.cards)
    dfc = next(c for c in deck.cards if c.name.startswith("Growing Rites"))
    assert dfc.name_key == "growing rites of itlimoc // itlimoc, cradle of the sun"
    # One line per card per board
    keys = [(c.board, c.name_key) for c in deck.cards]
    assert len(keys) == len(set(keys))


def test_manabox_board_numbers():
    def island(cards):
        enc = [[0, {"name": [0, n], "quantity": [0, q], "boardCategory": [0, b], "images": [1, []]}]
               for n, q, b in cards]
        props = json.dumps({"deck": [0, {"name": [0, "T"], "cards": [1, enc]}]}).replace('"', "&quot;")
        return f'<astro-island uid="x" props="{props}"></astro-island>'

    page = island([("A", 1, 0), ("B", 1, 1), ("C", 1, 2), ("D", 2, 3), ("E", 1, 4), ("F", 1, 5)])
    deck = parse_manabox_page(page, "id", "u")
    assert {c.name: c.board for c in deck.cards} == {
        "A": "commander", "B": "oathbreaker", "C": "signature_spell",
        "D": "mainboard", "E": "sideboard", "F": "maybeboard",
    }


def test_manabox_page_without_deck():
    with pytest.raises(DecklistError) as err:
        parse_manabox_page("<html><body>Not found</body></html>", "id", "u")
    assert err.value.status_code == 404


def test_fetch_manabox_not_found():
    transport = httpx.MockTransport(lambda request: httpx.Response(404, text="nope"))

    async def run():
        async with httpx.AsyncClient(transport=transport) as client:
            await fetch_manabox("x", "https://manabox.app/decks/x", client)

    with pytest.raises(DecklistError) as err:
        asyncio.run(run())
    assert err.value.status_code == 404


# --- Moxfield ----------------------------------------------------------------

def test_moxfield_deck_parses_boards():
    deck = parse_moxfield_deck(moxfield_json(), "Xk3fT2mPq0aBcDeFgHiJkL", "https://moxfield.com/decks/Xk3fT2mPq0aBcDeFgHiJkL")
    by_name = {(c.board, c.name): c for c in deck.cards}
    assert deck.name == "Kibo Monkey Business"
    assert by_name[("commander", "Kibo, Uktabi Prince")].scryfall_id == "dcf7a304-4a45-42ed-9b1e-d36ae1963b66"
    # Two printings of Forest become one line of 3
    assert by_name[("mainboard", "Forest")].quantity == 3
    assert by_name[("mainboard", "Sol Ring")].foil is True
    assert by_name[("mainboard", "Sol Ring")].set_code == "cmm"
    assert by_name[("mainboard", "Lim-Dûl's Vault")].name_key == "lim-dul's vault"
    assert ("sideboard", "Lightning Greaves") in by_name
    assert ("maybeboard", "Monkey Cage") in by_name
    # Tokens aren't part of the deck
    assert not any(c.name == "Banana" for c in deck.cards)


def test_moxfield_real_response():
    data = moxfield_real()
    deck = parse_moxfield_deck(data, "oEWXWHM5eEGMmopExLWRCA", "https://moxfield.com/decks/oEWXWHM5eEGMmopExLWRCA")
    assert deck.name == "Commander Tier List - [cEDH]"
    expected = sum(e["quantity"] for b in data["boards"].values() for e in b["cards"].values())
    assert sum(c.quantity for c in deck.cards) == expected
    assert {c.board for c in deck.cards} == {"mainboard", "maybeboard"}
    kroxa = next(c for c in deck.cards if c.name == "Kroxa, Titan of Death's Hunger")
    assert (kroxa.scryfall_id, kroxa.set_code, kroxa.collector_number) == (
        "cee0459b-9aac-4d2f-abe4-4d5fedde7eb8", "thb", "221")


def test_moxfield_not_a_deck():
    with pytest.raises(DecklistError):
        parse_moxfield_deck({"error": "nope"}, "x", "u")


@pytest.mark.parametrize("status_code, status_out", [(403, 502), (404, 404), (500, 502)])
def test_fetch_moxfield_errors(status_code, status_out):
    transport = httpx.MockTransport(lambda request: httpx.Response(status_code, text="<html>Attention Required! | Cloudflare</html>"))

    async def run():
        async with httpx.AsyncClient(transport=transport) as client:
            await fetch_moxfield("x", "https://moxfield.com/decks/x", client)

    with pytest.raises(DecklistError) as err:
        asyncio.run(run())
    assert err.value.status_code == status_out


def test_fetch_moxfield_sends_configured_user_agent(monkeypatch):
    from app.config import settings
    monkeypatch.setattr(settings, "moxfield_user_agent", "PodPal-approved/1.0")
    seen = {}

    def handler(request):
        seen["ua"] = request.headers["user-agent"]
        seen["url"] = str(request.url)
        return httpx.Response(200, json=moxfield_json())

    async def run():
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
            return await fetch_moxfield("Xk3", "https://moxfield.com/decks/Xk3", client)

    deck = asyncio.run(run())
    assert seen == {"ua": "PodPal-approved/1.0", "url": "https://api2.moxfield.com/v3/decks/all/Xk3"}
    assert deck.cards


# --- Scryfall enrichment -----------------------------------------------------

def test_enrich_cards_from_scryfall_collection():
    sample = json.loads((FIXTURES / "scryfall_collection.json").read_text())
    cards = [
        make_card("Kibo, Uktabi Prince", 1, "commander"),
        make_card("Growing Rites of Itlimoc", 1, "mainboard"),
        make_card("Sol Ring", 1, "mainboard", scryfall_id="fc817e07-c1f3-469f-9cf7-0945dea7400f"),
        make_card("Not A Real Card", 1, "mainboard"),
    ]
    sent = {}

    def handler(request):
        sent["identifiers"] = json.loads(request.content)["identifiers"]
        return httpx.Response(200, json=sample)

    async def run():
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
            await enrich_cards(cards, client)

    asyncio.run(run())
    assert sent["identifiers"][2] == {"id": "fc817e07-c1f3-469f-9cf7-0945dea7400f"}
    kibo, rites, sol, fake = cards
    assert kibo.oracle_id == "0b9be4fa-5238-4afd-a9f6-f9022e67e5ab"
    assert kibo.type_line == "Legendary Creature — Monkey Noble"
    assert kibo.mana_value == 3.0
    assert rites.name == "Growing Rites of Itlimoc // Itlimoc, Cradle of the Sun"
    assert rites.name_key == "growing rites of itlimoc // itlimoc, cradle of the sun"
    assert sol.oracle_id == "6ad8011d-3471-4369-9d68-b264cc027487"
    assert fake.oracle_id is None


def test_enrich_cards_falls_back_to_name_for_unknown_printing():
    sample = json.loads((FIXTURES / "scryfall_collection.json").read_text())
    sol = next(c for c in sample["data"] if c["name"] == "Sol Ring")
    card = make_card("Sol Ring", 1, "mainboard", scryfall_id="fd6994d7-e47f-4634-b8fe-4de02e2c9cba")
    asked = []

    def handler(request):
        ident = json.loads(request.content)["identifiers"]
        asked.append(ident)
        if "id" in ident[0]:
            return httpx.Response(200, json={"object": "list", "not_found": ident, "data": []})
        return httpx.Response(200, json={"object": "list", "not_found": [], "data": [sol]})

    async def run():
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
            await enrich_cards([card], client)

    asyncio.run(run())
    assert asked == [[{"id": "fd6994d7-e47f-4634-b8fe-4de02e2c9cba"}], [{"name": "Sol Ring"}]]
    assert card.oracle_id == "6ad8011d-3471-4369-9d68-b264cc027487"
    assert card.scryfall_id == "fd6994d7-e47f-4634-b8fe-4de02e2c9cba"  # the deck's own printing is kept


def test_enrich_cards_survives_scryfall_outage():
    cards = [make_card("Sol Ring", 1, "mainboard")]

    async def run():
        transport = httpx.MockTransport(lambda request: httpx.Response(503))
        async with httpx.AsyncClient(transport=transport) as client:
            await enrich_cards(cards, client)

    asyncio.run(run())
    assert cards[0].oracle_id is None and cards[0].name == "Sol Ring"


# --- what changed ------------------------------------------------------------

def _c(name, qty=1, board="mainboard", sid=None) -> DeckCard:
    return make_card(name, qty, board, scryfall_id=sid)


def test_diff_added_removed_and_quantities():
    old = [_c("Kibo, Uktabi Prince", board="commander"), _c("Sol Ring"), _c("Forest", 30), _c("Llanowar Elves")]
    new = [_c("Kibo, Uktabi Prince", board="commander"), _c("Sol Ring"), _c("Forest", 28), _c("Elvish Mystic"),
           _c("Birds of Paradise")]
    added, removed = diff_cards(old, new)
    assert [(c.name, c.quantity) for c in added] == [("Birds of Paradise", 1), ("Elvish Mystic", 1)]
    assert [(c.name, c.quantity) for c in removed] == [("Forest", 2), ("Llanowar Elves", 1)]


def test_diff_ignores_printing_and_maybeboard():
    old = [_c("Sol Ring", sid="a"), _c("Monkey Cage", board="maybeboard")]
    new = [_c("Sol Ring", sid="b"), _c("Mox Diamond", board="maybeboard")]
    assert diff_cards(old, new) == ([], [])


def test_diff_board_move_is_a_change():
    added, removed = diff_cards([_c("Lightning Greaves", board="sideboard")], [_c("Lightning Greaves")])
    assert [(c.name, c.board) for c in added] == [("Lightning Greaves", "mainboard")]
    assert [(c.name, c.board) for c in removed] == [("Lightning Greaves", "sideboard")]
