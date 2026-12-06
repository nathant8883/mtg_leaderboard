#!/usr/bin/env python3
"""Re-record the card fixtures the demo seed reads instead of the network.

Reads decklists.json and writes, next to it:
  scryfall-cards.json  one Scryfall card object per card named in any list,
                       cut down to the fields the backend's enrich step reads
  spellbook.json       Commander Spellbook's estimate-bracket answer per deck,
                       cut down to the fields the backend's bracket estimate reads

Run it after changing decklists.json (needs the network):
  cd backend && uv run python ../tools/v2-check/seed/record_cards.py
"""
import json
import sys
import time
from pathlib import Path

import httpx

HERE = Path(__file__).parent
HEADERS = {"User-Agent": "card-fixture-recorder/1.0", "Accept": "application/json"}
SCRYFALL = "https://api.scryfall.com/cards/collection"
SPELLBOOK = "https://backend.commanderspellbook.com/estimate-bracket"
PLAYED = ("commanders", "mainboard")
CARD_FIELDS = (
    "id", "oracle_id", "name", "set", "collector_number", "type_line", "cmc", "color_identity",
    "layout", "mana_cost", "colors", "produced_mana", "game_changer", "keywords", "oracle_text",
)
FACE_FIELDS = ("name", "oracle_id", "type_line", "mana_cost", "colors", "oracle_text")


def parse_line(line: str) -> tuple[int, str]:
    head, _, rest = line.partition(" ")
    return (int(head), rest) if head.isdigit() and rest else (1, line)


def all_names(decks: list[dict]) -> list[str]:
    names: set[str] = set()
    for deck in decks:
        for lines in deck["boards"].values():
            names.update(parse_line(line)[1] for line in lines)
        for change in (deck.get("before_refresh") or {}).values():
            for lines in change.values():
                names.update(parse_line(line)[1] for line in lines)
    return sorted(names)


def trim_card(card: dict) -> dict:
    out = {k: card[k] for k in CARD_FIELDS if k in card}
    if card.get("card_faces"):
        out["card_faces"] = [{k: f[k] for k in FACE_FIELDS if k in f} for f in card["card_faces"]]
    return out


def trim_spellbook(answer: dict) -> dict:
    cards = []
    for entry in answer.get("cards") or []:
        name = ((entry or {}).get("card") or {}).get("name")
        flags = {k: True for k in ("gameChanger", "extraTurn", "massLandDenial") if entry.get(k)}
        if name and flags:
            cards.append({"card": {"name": name}, **flags})
    combos = []
    for entry in answer.get("combos") or []:
        combo = entry.get("combo") or {}
        combos.append({
            "relevant": entry.get("relevant", True),
            "definitelyTwoCard": bool(entry.get("definitelyTwoCard")),
            "combo": {
                "uses": [{"card": {"name": ((u or {}).get("card") or {}).get("name")}} for u in combo.get("uses") or []],
                "produces": [{"feature": {"name": ((p or {}).get("feature") or {}).get("name")}}
                             for p in (combo.get("produces") or [])[:3]],
            },
        })
    return {"cards": cards, "combos": combos}


def main() -> int:
    decks = json.loads((HERE / "decklists.json").read_text())["decks"]
    names = all_names(decks)
    found: dict[str, dict] = {}
    missing: list[str] = []
    with httpx.Client(timeout=30.0, headers=HEADERS) as client:
        for start in range(0, len(names), 75):
            chunk = names[start:start + 75]
            response = client.post(SCRYFALL, json={"identifiers": [{"name": n} for n in chunk]})
            response.raise_for_status()
            body = response.json()
            for card in body.get("data") or []:
                found[card["name"]] = trim_card(card)
            missing += [m.get("name", "?") for m in body.get("not_found") or []]
            time.sleep(0.2)

        spellbook = {}
        for deck in decks:
            body = {"commanders": [], "main": []}
            for board in PLAYED:
                for line in deck["boards"].get(board, []):
                    qty, name = parse_line(line)
                    body["commanders" if board == "commanders" else "main"].append({"card": name, "quantity": qty})
            response = client.post(SPELLBOOK, json=body)
            response.raise_for_status()
            spellbook[deck["deck"]] = trim_spellbook(response.json())

    if missing:
        print("Scryfall does not know:", ", ".join(missing), file=sys.stderr)
        return 1
    cards = [found[name] for name in sorted(found)]
    (HERE / "scryfall-cards.json").write_text(json.dumps(cards, indent=1, ensure_ascii=False) + "\n")
    (HERE / "spellbook.json").write_text(json.dumps(spellbook, indent=1, ensure_ascii=False) + "\n")
    print(f"{len(cards)} cards, {len(spellbook)} bracket answers")
    return 0


if __name__ == "__main__":
    sys.exit(main())
