"""Commander synergy from EDHREC's commander pages, behind the EDHREC_CARD_SALT setting."""
import json
from datetime import datetime, timedelta
from pathlib import Path

import httpx
import pytest

from app.config import settings
from app.models.power_data import CommanderSynergy
from app.services.decklists.common import make_card
from app.services.power.commander_synergy import (PAGE_BASE, commander_slug, deck_synergy, list_slug, page_synergy,
                                                  page_table, refresh_synergy_if_due, synergy_tables)

FIXTURES = Path(__file__).parent / "fixtures"
PAIR = json.loads((FIXTURES / "edhrec_commander_pair.json").read_text())
PAIR_SLUG = "thrasios-triton-hero-tymna-the-weaver"
NOW = datetime(2026, 12, 9, 12, 0)


def page(*cards: tuple[str, float]) -> dict:
    return {"container": {"json_dict": {"cardlists": [
        {"tag": "creatures", "cardviews": [{"name": n, "synergy": s} for n, s in cards]}]}}}


def edhrec(pages: dict[str, dict], calls: list[str]) -> httpx.AsyncClient:
    """EDHREC answering the given pages by URL path; anything else is a 403, as EDHREC answers."""
    def handler(request: httpx.Request) -> httpx.Response:
        calls.append(request.url.path)
        assert request.headers["user-agent"] == "PodPal/1.0"
        body = pages.get(request.url.path)
        return httpx.Response(200, json=body) if body is not None else httpx.Response(403, text="<Error/>")

    return httpx.AsyncClient(transport=httpx.MockTransport(handler))


def path(slug: str) -> str:
    return httpx.URL(f"{PAGE_BASE}/commanders/{slug}.json").path


def spell(name: str, qty: int = 1, board: str = "mainboard", **kw):
    card = make_card(name, qty, board)
    for k, v in kw.items():
        setattr(card, k, v)
    return card


def test_slugs_follow_edhrec():
    assert commander_slug(["Atraxa, Praetors' Voice"]) == "atraxa-praetors-voice"
    assert commander_slug(["Cloud, Ex-SOLDIER"]) == "cloud-ex-soldier"
    assert commander_slug(["Lim-Dûl the Necromancer"]) == "lim-dul-the-necromancer"
    assert commander_slug(["Esika, God of the Tree // The Prismatic Bridge"]) == "esika-god-of-the-tree"
    # A pair in alphabetical order, whichever the list names first
    assert commander_slug(["Tymna the Weaver", "Thrasios, Triton Hero"]) == PAIR_SLUG
    assert commander_slug([]) is None
    assert list_slug([spell("Tymna the Weaver", board="commander"), spell("Thrasios, Triton Hero", board="commander"),
                      spell("Sol Ring")]) == PAIR_SLUG


def test_page_synergy_reads_every_list_once():
    cards = dict(page_synergy(PAIR))
    assert cards["Thassa's Oracle"] == pytest.approx(0.618, abs=0.001)
    assert cards["Command Tower"] == pytest.approx(0.045, abs=0.001)
    assert len(cards) == 12
    doubled = page(("Sol Ring", 0.1), ("Sol Ring", 0.5))
    assert page_synergy(doubled) == [("Sol Ring", 0.1)]
    assert page_synergy({"redirect": "/commanders/x"}) == []


@pytest.mark.asyncio
async def test_a_pair_follows_the_redirect_and_is_kept_a_month(client, monkeypatch):
    monkeypatch.setattr(settings, "edhrec_card_salt", True)
    calls: list[str] = []
    background = "raised-by-giants-wilson-refined-grizzly"
    pages = {path(background): {"redirect": "/commanders/wilson-refined-grizzly-raised-by-giants"},
             path("wilson-refined-grizzly-raised-by-giants"): page(("Giant Growth", 0.3))}
    async with edhrec(pages, calls) as http:
        tables = await synergy_tables([background], NOW, http)
        assert tables == {background: {"giant growth": 0.3}}
        assert calls == [path(background), path("wilson-refined-grizzly-raised-by-giants")]
        await synergy_tables([background], NOW + timedelta(days=29), http)
        assert len(calls) == 2
        await synergy_tables([background], NOW + timedelta(days=31), http)
        assert len(calls) == 4
    kept = await CommanderSynergy.find_one(CommanderSynergy.slug == background)
    assert kept.found and kept.fetched_at == NOW + timedelta(days=31)
    assert await CommanderSynergy.find_all().count() == 1


@pytest.mark.asyncio
async def test_partner_pair_table(client, monkeypatch):
    monkeypatch.setattr(settings, "edhrec_card_salt", True)
    calls: list[str] = []
    async with edhrec({path(PAIR_SLUG): PAIR}, calls) as http:
        tables = await synergy_tables([PAIR_SLUG, None], NOW, http)
    assert calls == [path(PAIR_SLUG)]
    assert tables[PAIR_SLUG]["thassa's oracle"] == pytest.approx(0.618, abs=0.001)


@pytest.mark.asyncio
async def test_a_missing_page_is_kept_as_missing(client, monkeypatch):
    monkeypatch.setattr(settings, "edhrec_card_salt", True)
    calls: list[str] = []
    async with edhrec({}, calls) as http:
        assert await synergy_tables(["nobody-knows"], NOW, http) == {"nobody-knows": None}
        assert await synergy_tables(["nobody-knows"], NOW + timedelta(days=1), http) == {"nobody-knows": None}
    assert calls == [path("nobody-knows")]
    kept = await CommanderSynergy.find_one(CommanderSynergy.slug == "nobody-knows")
    assert kept.found is False and kept.cards == []


@pytest.mark.asyncio
async def test_a_failed_fetch_keeps_the_old_page(client, monkeypatch):
    monkeypatch.setattr(settings, "edhrec_card_salt", True)
    async with edhrec({path("tom-bombadil"): page(("The One Ring", 0.2))}, []) as http:
        await synergy_tables(["tom-bombadil"], NOW, http)

    def down(request: httpx.Request) -> httpx.Response:
        return httpx.Response(500)

    async with httpx.AsyncClient(transport=httpx.MockTransport(down)) as http:
        later = NOW + timedelta(days=40)
        assert await synergy_tables(["tom-bombadil"], later, http) == {"tom-bombadil": {"the one ring": 0.2}}
        assert await synergy_tables(["never-seen"], later, http) == {}


@pytest.mark.asyncio
async def test_synergy_off_makes_no_request(client, monkeypatch):
    monkeypatch.setattr(settings, "edhrec_card_salt", False)
    await CommanderSynergy(slug="tom-bombadil", found=True, fetched_at=NOW - timedelta(days=90)).insert()

    def handler(request: httpx.Request) -> httpx.Response:
        pytest.fail(f"EDHREC was called with the setting off: {request.url}")

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as http:
        assert await synergy_tables(["tom-bombadil", "atraxa-praetors-voice"], NOW, http) == {}
        assert await refresh_synergy_if_due(NOW, http, pause=0) is False


@pytest.mark.asyncio
async def test_monthly_refresh_pulls_only_old_pages(client, monkeypatch):
    monkeypatch.setattr(settings, "edhrec_card_salt", True)
    await CommanderSynergy(slug="old", found=True, fetched_at=NOW - timedelta(days=31)).insert()
    await CommanderSynergy(slug="new", found=True, fetched_at=NOW - timedelta(days=2)).insert()
    calls: list[str] = []
    async with edhrec({path("old"): page(("Sol Ring", 0.01))}, calls) as http:
        assert await refresh_synergy_if_due(NOW, http, pause=0) is True
        assert calls == [path("old")]
        assert await refresh_synergy_if_due(NOW, http, pause=0) is False
    old = await CommanderSynergy.find_one(CommanderSynergy.slug == "old")
    assert old.fetched_at == NOW and [c.name_key for c in old.cards] == ["sol ring"]


def test_deck_synergy_is_a_trimmed_mean_with_unknown_cards_at_zero():
    table = page_table(page(*[(f"On {i}", 0.5) for i in range(8)], ("Signature", 0.9), ("Odd", -0.4),
                            ("Delver of Secrets // Insectile Aberration", 0.3), ("Forest", 0.6), ("Boss", 0.8)))
    cards = ([spell("Boss", board="commander")] + [spell(f"On {i}") for i in range(8)]
             + [spell("Signature"), spell("Odd"), spell("Unknown", qty=8), spell("Delver of Secrets")]
             + [spell("Forest", qty=30, type_line="Basic Land — Forest"), spell("Sideboard Card", board="sideboard")])
    # 19 spells, one value a copy: the lowest and highest one (a tenth, rounded down) are left out
    values = sorted([0.5] * 8 + [0.9, -0.4] + [0.0] * 8 + [0.3])[1:-1]
    assert deck_synergy(cards, table) == pytest.approx(sum(values) / len(values))
    # A page that lists nothing of the deck: every spell counts 0
    assert deck_synergy(cards, page_table(page(("Nothing Here", 0.7)))) == 0
    assert deck_synergy(cards, None) is None
    assert deck_synergy([spell("Boss", board="commander")], table) is None
