"""Card roles (tutor, ramp, interaction, free interaction, draw engine) from Scryfall oracle tags."""
import gzip
import json
from datetime import datetime, timedelta
from pathlib import Path

import httpx
import pytest

from app.models.power_data import CardRoles, DataRefresh
from app.services.power.card_roles import refresh_roles_if_due, roles_for, roles_from_tags

FIXTURE = Path(__file__).parent / "fixtures" / "oracle_tags_sample.jsonl"


def lines():
    return [json.loads(line) for line in FIXTURE.read_text().splitlines() if line.strip()]


@pytest.fixture
def roles():
    return roles_from_tags(lines())


def test_tutor_walks_children_and_drops_land_tutors(roles):
    assert "tutor" in roles["oid-demonic"]
    assert "tutor" in roles["oid-entomb"]
    assert "tutor" not in roles.get("oid-cultivate", set())


def test_ramp_drops_donated_land(roles):
    assert "ramp" not in roles.get("oid-path", set())
    assert "ramp" in roles["oid-sol-ring"]
    assert "ramp" in roles["oid-cultivate"]


def test_land_only_removal_is_not_interaction(roles):
    assert "interaction" not in roles.get("oid-strip-mine", set())
    assert "interaction" in roles["oid-boseiju"]
    assert "interaction" in roles["oid-swords"]
    assert "interaction" in roles["oid-counterspell"]


def test_free_interaction_and_draw_engine(roles):
    assert {"free_interaction", "interaction"} <= roles["oid-force-of-will"]
    assert "free_interaction" in roles["oid-snuff-out"]
    assert "draw_engine" in roles["oid-rhystic-study"]


def test_missing_slug_is_ignored():
    only_draw = [t for t in lines() if t["slug"] in ("draw", "repeatable-draw", "draw-engine")]
    roles = roles_from_tags(only_draw)
    assert roles == {"oid-rhystic-study": {"draw_engine"}}


def _scryfall(calls):
    body = gzip.compress(FIXTURE.read_bytes())

    def handler(request: httpx.Request) -> httpx.Response:
        calls.append(str(request.url))
        if request.url.path == "/bulk-data":
            return httpx.Response(200, json={"data": [
                {"type": "oracle_cards", "download_uri": "https://data.scryfall.io/oracle-cards.json"},
                {"type": "oracle_tags", "jsonl_download_uri": "https://data.scryfall.io/oracle-tags.jsonl.gz"},
            ]})
        assert request.url.path == "/oracle-tags.jsonl.gz"
        return httpx.Response(200, content=body)

    return httpx.AsyncClient(transport=httpx.MockTransport(handler))


@pytest.mark.asyncio
async def test_refresh_roles_stores_and_waits_a_week(client):
    calls: list[str] = []
    now = datetime(2026, 12, 8, 12, 0)
    async with _scryfall(calls) as http:
        assert await refresh_roles_if_due(now, http) is True
        assert len(calls) == 2
        assert await CardRoles.find_all().count() == 11
        found = await roles_for(["oid-demonic", "oid-rhystic-study", "oid-unknown"])
        assert found == {"oid-demonic": {"tutor"}, "oid-rhystic-study": {"draw_engine"}}

        assert await refresh_roles_if_due(now + timedelta(days=6), http) is False
        assert len(calls) == 2
        assert await refresh_roles_if_due(now + timedelta(days=8), http) is True
        assert await CardRoles.find_all().count() == 11
        assert (await DataRefresh.find_one(DataRefresh.key == "card_roles")).refreshed_at == now + timedelta(days=8)


@pytest.mark.asyncio
async def test_refresh_roles_runs_when_collection_empty(client):
    calls: list[str] = []
    now = datetime(2026, 12, 8, 12, 0)
    await DataRefresh(key="card_roles", refreshed_at=now).insert()
    async with _scryfall(calls) as http:
        assert await refresh_roles_if_due(now, http) is True
        assert await CardRoles.find_all().count() == 11


@pytest.mark.asyncio
async def test_scheduler_wake_runs_every_step_when_one_fails(monkeypatch):
    from app.services.decklists import scheduler

    ran = []

    async def broken():
        raise RuntimeError("Moxfield down")

    async def roles():
        ran.append("roles")
        return True

    async def salt():
        ran.append("salt")
        return False

    async def sweep():
        ran.append("sweep")
        return 0

    monkeypatch.setattr(scheduler, "refresh_due", broken)
    monkeypatch.setattr(scheduler, "refresh_roles_if_due", roles)
    monkeypatch.setattr(scheduler, "refresh_salt_if_due", salt)
    monkeypatch.setattr(scheduler, "refresh_stale_brackets", sweep)
    await scheduler.wake()
    assert ran == ["roles", "salt", "sweep"]
