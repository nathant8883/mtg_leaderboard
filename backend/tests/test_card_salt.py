"""Card salt from EDHREC's salt ranking, behind the EDHREC_CARD_SALT setting."""
import json
from datetime import datetime, timedelta
from pathlib import Path

import httpx
import pytest

from app.config import settings
from app.models.power_data import CardSalt
from app.services.power import card_salt
from app.services.power.card_salt import page_cards, refresh_salt_if_due, salt_for

FIXTURES = Path(__file__).parent / "fixtures"
PAGE0 = json.loads((FIXTURES / "edhrec_salt_page0.json").read_text())
PAGE1 = json.loads((FIXTURES / "edhrec_salt_page1.json").read_text())


def test_page_cards_reads_both_shapes():
    cards, more = page_cards(PAGE0)
    assert [n for n, _ in cards] == ["Stasis", "Rhystic Study", "Thassa's Oracle"]
    assert cards[1][1] == 2.82
    assert more == "top/salt--1.json"
    cards, more = page_cards(PAGE1)
    assert len(cards) == 2 and more is None


def _edhrec(calls):
    def handler(request: httpx.Request) -> httpx.Response:
        calls.append(str(request.url))
        if str(request.url) == card_salt.SALT_FIRST_PAGE:
            return httpx.Response(200, json=PAGE0)
        assert str(request.url) == card_salt.SALT_PAGE_BASE + "top/salt--1.json"
        return httpx.Response(200, json=PAGE1)

    return httpx.AsyncClient(transport=httpx.MockTransport(handler))


@pytest.mark.asyncio
async def test_refresh_follows_more_and_stores(client, monkeypatch):
    monkeypatch.setattr(settings, "edhrec_card_salt", True)
    calls: list[str] = []
    now = datetime(2026, 12, 8, 12, 0)
    async with _edhrec(calls) as http:
        assert await refresh_salt_if_due(now, http) is True
        assert len(calls) == 2
        assert await CardSalt.find_all().count() == 5
        assert await refresh_salt_if_due(now + timedelta(days=29), http) is False
        assert len(calls) == 2
        assert await refresh_salt_if_due(now + timedelta(days=31), http) is True
        assert len(calls) == 4
    assert await salt_for(["Rhystic Study", "Sol Ring"]) == {"Rhystic Study": 2.82}


@pytest.mark.asyncio
async def test_salt_off_makes_no_request(client, monkeypatch):
    monkeypatch.setattr(settings, "edhrec_card_salt", False)
    await CardSalt(name_key="rhystic study", salt=2.82).insert()

    def handler(request: httpx.Request) -> httpx.Response:
        pytest.fail(f"EDHREC was called with the setting off: {request.url}")

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as http:
        assert await refresh_salt_if_due(datetime(2026, 12, 8), http) is False
    assert await salt_for(["Rhystic Study"]) == {}


@pytest.mark.asyncio
async def test_salt_for_matches_front_face(client, monkeypatch):
    monkeypatch.setattr(settings, "edhrec_card_salt", True)
    async with _edhrec([]) as http:
        await refresh_salt_if_due(datetime(2026, 12, 8), http)
    front = "Delver of Secrets"
    full = "Delver of Secrets // Insectile Aberration"
    assert await salt_for([front, full]) == {front: 0.42, full: 0.42}
