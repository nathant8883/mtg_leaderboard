"""Score every Commander precon with the list score, for a precon baseline.

Precon lists come from MTGJSON (DeckList.json, then one file per deck); cards are filled in
from Scryfall, the bracket from Commander Spellbook, roles from Scryfall's oracle tags, as
for a linked list. Collector's Editions repeat their deck's list and are skipped. Writes the
baseline the Power tab compares lists with (app/services/power/precons.json); run it again
when new precons come out, or after the list score or bracket rules change.

    uv run python -m scripts.precon_scores [OUT.json] [CACHE_DIR] [oracle-tags.jsonl.gz]

Each deck's pulled cards and Spellbook answer are cached in CACHE_DIR, and each commander's EDHREC
page (for synergy) in CACHE_DIR/edhrec, so a re-run after a list-score change makes no requests.
"""
import asyncio
import gzip
import json
import sys
from pathlib import Path

import httpx

from app.models.decklist import DeckCard
from app.services.decklists.bracket import estimate, fetch_spellbook
from app.services.decklists.common import make_card, merge_duplicates
from app.services.decklists.scryfall_cards import enrich_cards
from app.services.decklists.stats import played
from app.services.power.card_roles import _download_tags, roles_from_tags
from app.services.power.combo_odds import simulate
from app.services.power.commander_synergy import list_slug, page_table
from app.services.power.list_score import list_score
from app.services.power.precons import DATA_FILE
from scripts.edhrec_pages import cached_page

MTGJSON = "https://mtgjson.com/api/v5"
HEADERS = {"User-Agent": "PodPal/1.0"}
BOARDS = {"commander": "commander", "mainBoard": "mainboard"}


def precon_index(deck_list: dict) -> list[dict]:
    """The Commander precons in MTGJSON's DeckList.json, oldest first, Collector's Editions left out."""
    decks = [d for d in deck_list["data"] if d.get("type") == "Commander Deck"
             and "collector" not in d["name"].lower()]
    return sorted(decks, key=lambda d: (d["releaseDate"], d["name"]))


def precon_cards(deck: dict) -> list[DeckCard]:
    cards = []
    for board, key in BOARDS.items():
        for card in deck.get(board) or []:
            cards.append(make_card(name=card["name"], quantity=card.get("count") or 1, board=key,
                                   scryfall_id=(card.get("identifiers") or {}).get("scryfallId"),
                                   set_code=card.get("setCode"), collector_number=card.get("number"),
                                   foil=bool(card.get("isFoil"))))
    return merge_duplicates(cards)


async def _pull(entry: dict, cache: Path, client: httpx.AsyncClient) -> tuple[list[DeckCard], dict | None]:
    path = cache / f"{entry['fileName']}.json"
    if path.exists():
        saved = json.loads(path.read_text())
        return [DeckCard(**c) for c in saved["cards"]], saved["spellbook"]
    response = await client.get(f"{MTGJSON}/decks/{entry['fileName']}.json", headers=HEADERS)
    response.raise_for_status()
    cards = precon_cards(response.json()["data"])
    await enrich_cards(cards, client)
    spellbook = await fetch_spellbook(cards, client)
    if spellbook is not None and all(c.oracle_id for c in cards):  # a rate-limited pull is tried again next run
        path.write_text(json.dumps({"cards": [c.model_dump() for c in cards], "spellbook": spellbook}))
    await asyncio.sleep(3.0)
    return cards, spellbook


async def score_all(out: str, cache_dir: str, tags_path: str | None) -> None:
    cache = Path(cache_dir)
    cache.mkdir(parents=True, exist_ok=True)
    async with httpx.AsyncClient(timeout=60.0, follow_redirects=True) as client:
        if tags_path:
            tag_lines = [json.loads(line) for line in gzip.open(tags_path, "rt") if line.strip()]
        else:
            tag_lines = await _download_tags(client)
        roles = roles_from_tags(tag_lines)
        index = (await client.get(f"{MTGJSON}/DeckList.json", headers=HEADERS)).json()
        rows = []
        for entry in precon_index(index):
            try:
                cards, spellbook = await _pull(entry, cache, client)
            except httpx.HTTPError as exc:
                print(f"skip {entry['fileName']}: {exc}", file=sys.stderr)
                continue
            if spellbook is None or not all(c.oracle_id for c in cards):
                print(f"skip {entry['fileName']}: Scryfall or Spellbook didn't answer; run again", file=sys.stderr)
                continue
            slug = list_slug(played(cards))
            page = await cached_page(slug, cache / "edhrec", client) if slug else None
            rows.append(precon_row(entry, cards, spellbook, roles, page_table(page) if page else None))
            row = rows[-1]
            print(f"{row['score']:>4}  B{row['bracket']}  {row['release_date']}  {row['set']:<4} {row['name']}")
    Path(out).write_text(json.dumps({"source": f"{MTGJSON}/DeckList.json", "decks": rows}, indent=1) + "\n")


def precon_row(entry: dict, cards: list[DeckCard], spellbook: dict, roles: dict[str, set[str]],
               synergy: dict[str, float] | None = None) -> dict:
    """One precon as the baseline keeps it: its list score, bracket and the Construction counts."""
    bracket = estimate(cards, spellbook)
    mine = {c.oracle_id: roles[c.oracle_id] for c in cards if c.oracle_id in roles}
    odds = simulate(cards, bracket, mine)
    result = list_score(cards, mine, bracket, synergy, odds)
    values = {c["key"]: c["value"] for c in result["components"] if c["key"] in ("synergy", "mana")}
    counts = {c["key"]: c["count"] for c in result["components"] if c["key"] not in ("curve", "synergy", "mana")}
    counts["mass_land_denial"] = len(bracket["mass_land_denial"])
    counts["extra_turns"] = len(bracket["extra_turns"])
    curve = next(c for c in result["components"] if c["key"] == "curve")
    return {
        "name": entry["name"], "set": entry["code"], "release_date": entry["releaseDate"],
        "commanders": [c.name for c in played(cards) if c.board == "commander"],
        "score": result["score"], "bracket": bracket["bracket"],
        "average_mana_value": round(curve["value"], 2) if curve["value"] is not None else None,
        "combo_odds": round(odds, 3),
        "synergy": round(values["synergy"], 3) if values["synergy"] is not None else None,
        "mana_base": round(values["mana"] * 10, 1) if values["mana"] is not None else None,
        "counts": counts,
    }


if __name__ == "__main__":
    args = sys.argv[1:]
    asyncio.run(score_all(args[0] if args else str(DATA_FILE), args[1] if len(args) > 1 else "precon_cache",
                          args[2] if len(args) > 2 else None))
