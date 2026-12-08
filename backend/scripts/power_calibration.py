"""Print the list score of every exported decklist, to tune the list-score constants.

Read-only: works from mongoexport files and Scryfall's oracle-tags file, writes nothing.

    docker exec mtg-mongodb mongoexport --quiet --db mtg_leaderboard --collection deck_lists --jsonArray > deck_lists.json
    docker exec mtg-mongodb mongoexport --quiet --db mtg_leaderboard --collection decks --jsonArray \
        --fields name,commander,player_id > decks.json
    docker exec mtg-mongodb mongoexport --quiet --db mtg_leaderboard --collection players --jsonArray \
        --fields name > players.json
    uv run python -m scripts.power_calibration deck_lists.json decks.json players.json [oracle-tags.jsonl.gz]

Without a tags file the current one is downloaded from Scryfall.
"""
import asyncio
import gzip
import json
import sys
from pathlib import Path

import httpx

from app.models.decklist import DeckCard
from app.services.power.card_roles import _download_tags, roles_from_tags
from app.services.power.list_score import list_score


def _oid(value) -> str:
    return value["$oid"] if isinstance(value, dict) else str(value)


def _tag_lines(path: str | None) -> list[dict]:
    if path:
        return [json.loads(line) for line in gzip.open(path, "rt") if line.strip()]

    async def fetch():
        async with httpx.AsyncClient(timeout=30.0, follow_redirects=True) as client:
            return await _download_tags(client)

    return asyncio.run(fetch())


def main(lists_path: str, decks_path: str, players_path: str, tags_path: str | None = None) -> None:
    lists = json.loads(Path(lists_path).read_text())
    decks = {_oid(d["_id"]): d for d in json.loads(Path(decks_path).read_text())}
    players = {_oid(p["_id"]): p.get("name", "") for p in json.loads(Path(players_path).read_text())}
    roles = roles_from_tags(_tag_lines(tags_path))

    rows = []
    for dl in lists:
        cards = [DeckCard(**c) for c in dl.get("cards") or []]
        bracket = dl.get("bracket")
        result = list_score(cards, {c.oracle_id: roles[c.oracle_id] for c in cards if c.oracle_id in roles}, bracket)
        deck = decks.get(dl["deck_id"], {})
        top = sorted(result["components"], key=lambda c: -c["points"])[:3]
        rows.append((result["score"], deck.get("name", dl["deck_id"]), deck.get("commander", ""),
                     players.get(deck.get("player_id", ""), ""), (bracket or {}).get("bracket"),
                     ", ".join(f"{c['key']} {c['count']} ({c['points']:.2f})" for c in top)))

    print(f"{'List':>4}  {'Deck':<28} {'Commander':<30} {'Owner':<12} {'B':>2}  Top components")
    for score, name, commander, owner, b, top in sorted(rows, reverse=True):
        print(f"{score:>4}  {name[:28]:<28} {commander[:30]:<30} {owner[:12]:<12} {b if b else '-':>2}  {top}")


if __name__ == "__main__":
    main(*sys.argv[1:])
