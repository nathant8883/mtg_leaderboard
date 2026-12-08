"""Card roles from Scryfall's oracle tags (the Tagger tree), refreshed weekly.

A role is the cards on a tag and all its descendants, less the exclusions below.
"""
import gzip
import json
import logging
from datetime import datetime, timedelta
from typing import Iterable, Optional

import httpx

from app.models.power_data import CardRoles, DataRefresh

logger = logging.getLogger(__name__)

BULK_DATA_URL = "https://api.scryfall.com/bulk-data"
HEADERS = {"User-Agent": "PodPal/1.0", "Accept": "application/json"}
REFRESH_KEY = "card_roles"
REFRESH_EVERY = timedelta(days=7)
BATCH = 1000

_LAND_ONLY_UNLESS = ("removal-creature", "removal-artifact", "removal-enchantment", "removal-planeswalker",
                     "removal-nonland", "sweeper", "counterspell")


def roles_from_tags(lines: Iterable[dict]) -> dict[str, set[str]]:
    """oracle_id → role keys, from the oracle-tags file's tag lines."""
    tags = {t["id"]: t for t in lines}
    by_slug = {t["slug"]: t["id"] for t in tags.values()}

    def subtree(slug: str) -> set[str]:
        """Tag ids of `slug` and everything under it; nothing for a slug the file lacks."""
        found: set[str] = set()
        stack = [by_slug[slug]] if slug in by_slug else []
        while stack:
            tag_id = stack.pop()
            if tag_id in found or tag_id not in tags:
                continue
            found.add(tag_id)
            stack.extend(tags[tag_id].get("child_ids") or [])
        return found

    def cards(tag_ids: set[str]) -> set[str]:
        return {g["oracle_id"] for tag_id in tag_ids for g in tags[tag_id].get("taggings") or []}

    def under(*slugs: str) -> set[str]:
        return cards(set().union(*(subtree(s) for s in slugs)))

    # Tutors leave out the "tutor-to" and "tutor-land" branches (Demonic Tutor sits on both
    # tutor-card and tutor-to-hand, so whole branches go, not their cards).
    tutor = cards(subtree("tutor") - subtree("tutor-to") - subtree("tutor-land"))
    ramp = under("ramp") - under("donate-rampant-growth")
    land_only = under("removal-land") - under(*_LAND_ONLY_UNLESS)
    interaction = under("removal", "counterspell") - land_only
    free_interaction = under("counterspell-free", "pitch-spell", "cycle-c20-free-spell")
    draw_engine = under("draw-engine")

    roles: dict[str, set[str]] = {}
    for key, members in (("tutor", tutor), ("ramp", ramp), ("interaction", interaction),
                         ("free_interaction", free_interaction), ("draw_engine", draw_engine)):
        for oracle_id in members:
            roles.setdefault(oracle_id, set()).add(key)
    return roles


async def roles_for(oracle_ids: Iterable[str]) -> dict[str, set[str]]:
    ids = list({i for i in oracle_ids if i})
    if not ids:
        return {}
    found = await CardRoles.find({"oracle_id": {"$in": ids}}).to_list()
    return {c.oracle_id: set(c.roles) for c in found}


async def _is_due(key: str, every: timedelta, collection, now: datetime) -> bool:
    last = await DataRefresh.find_one(DataRefresh.key == key)
    if last is None or now - last.refreshed_at > every:
        return True
    return await collection.find_all().count() == 0


async def _mark_refreshed(key: str, now: datetime) -> None:
    await DataRefresh.get_pymongo_collection().update_one(
        {"key": key}, {"$set": {"refreshed_at": now}}, upsert=True)


async def _replace(model, docs: list) -> None:
    await model.get_pymongo_collection().delete_many({})
    for start in range(0, len(docs), BATCH):
        await model.insert_many(docs[start:start + BATCH])


async def _download_tags(client: httpx.AsyncClient) -> list[dict]:
    response = await client.get(BULK_DATA_URL, headers=HEADERS)
    response.raise_for_status()
    entry = next(e for e in response.json()["data"] if e.get("type") == "oracle_tags")
    response = await client.get(entry["jsonl_download_uri"], headers=HEADERS)
    response.raise_for_status()
    body = response.content
    if body[:2] == b"\x1f\x8b":
        body = gzip.decompress(body)
    return [json.loads(line) for line in body.decode("utf-8").splitlines() if line.strip()]


async def refresh_roles_if_due(now: Optional[datetime] = None, client: Optional[httpx.AsyncClient] = None) -> bool:
    """Download the tag file and rebuild `card_roles` when a week has passed (or none are stored)."""
    now = now or datetime.utcnow()
    if not await _is_due(REFRESH_KEY, REFRESH_EVERY, CardRoles, now):
        return False
    own = client is None
    client = client or httpx.AsyncClient(timeout=30.0, follow_redirects=True)
    try:
        roles = roles_from_tags(await _download_tags(client))
    finally:
        if own:
            await client.aclose()
    await _replace(CardRoles, [CardRoles(oracle_id=o, roles=sorted(r)) for o, r in roles.items()])
    await _mark_refreshed(REFRESH_KEY, now)
    logger.info("Card roles refreshed: %d cards", len(roles))
    return True
