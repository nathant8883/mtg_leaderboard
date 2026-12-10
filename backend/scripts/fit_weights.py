"""Fit the list score's component weights to the brackets deck owners declare on Archidekt.

Stages, each its own flag, each resumable (every response is kept on disk under DIR):

    uv run python -m scripts.fit_weights --collect             # Archidekt, Spellbook and EDHREC, as one pipeline
    uv run python -m scripts.fit_weights --features            # each deck's component fills → features.csv
    uv run python -m scripts.fit_weights --precons             # the same for the precons → precon_features.csv
    uv run --with scipy python -m scripts.fit_weights --fit    # ordinal fit, cross-validation, rescaling → fit.json
    uv run python -m scripts.fit_weights --pod deck_lists.json decks.json players.json  # the pod, old and current

`--collect --after PID` holds the Spellbook and EDHREC queues until another script on those hosts
(precon_scores.py) has finished. `--pod` reads mongoexport files, made as power_calibration.py says.

`--dir` (default /mnt/hdisk1/tmp/podpal-weightfit) holds everything: Scryfall's bulk files in bulk/,
Archidekt's search pages and decks in archidekt/, Spellbook's answers in spellbook/, EDHREC's commander
pages in edhrec/, and precon_scores.py's cache in precon_cache/ (for --precons).

**The sample.** Archidekt's `edhBracket` is the bracket the owner picked: the deck's create and
settings forms write it, it is empty until they do, and Archidekt's own estimate is worked out
in the browser and only lands in `edhBracket` when the owner presses "Set deck to N". For each
bracket the collector walks Archidekt's search for Commander decks with that bracket, most viewed
first, and keeps a deck when it has at least FLOOR_VIEWS views, was updated on or after
BRACKETS_LAUNCHED, has a commander and at least MIN_CARDS cards in the commander zone and main deck,
and isn't a near-copy (same owner, same commander(s), JACCARD_SAME of the main deck shared) of a deck
already kept. It stops at PER_BRACKET decks or at the floor.

**The pipeline.** Archidekt, Commander Spellbook and EDHREC each have their own queue: one
request at a time per host, Archidekt at least 1 s apart, Spellbook and EDHREC at least 3 s apart,
all as `PodPal/1.0`. Each kept deck goes to Spellbook (estimate-bracket, as a linked list's bracket)
and its commander to EDHREC as soon as Archidekt returns it. Cards are filled from Scryfall's
oracle-cards bulk file, offline, with the fields scryfall_cards.py sets.

**Features.** The real pipeline: bracket.estimate on the Spellbook answer, combo_odds.simulate,
the commander's EDHREC table (absent with `settings.edhrec_card_salt` off, as in the app) and
list_score run with every weight 1, so each component's points are its 0–1 fill.

**The fit.** A cumulative-link (proportional-odds) logistic model: P(bracket ≤ j) = σ(θ_j − η),
η = Σ β_k · fill_k, β ≥ 0. One linear predictor is exactly the list score's shape, and the
thresholds take up the uneven gaps between brackets. 5-fold cross-validation, folds by owner.
"""
import argparse
import asyncio
import csv
import gzip
import json
import math
import os
import random
import sys
import time
from concurrent.futures import ProcessPoolExecutor
from contextlib import contextmanager
from pathlib import Path
from typing import Any, Optional

import httpx

import app.services.power.list_score as ls
from app.config import settings
from app.models.decklist import DeckCard
from app.services.decklists.archidekt import parse_archidekt_deck
from app.services.decklists.bracket import estimate, fetch_spellbook
from app.services.decklists.common import normalize_card_name
from app.services.decklists.scryfall_cards import _apply
from app.services.decklists.stats import played
from app.services.power.card_roles import roles_from_tags
from app.services.power.combo_odds import simulate
from app.services.power.commander_synergy import list_slug, page_table
from scripts import edhrec_pages

DIR = Path("/mnt/hdisk1/tmp/podpal-weightfit")
HEADERS = {"User-Agent": "PodPal/1.0", "Accept": "application/json"}
SEARCH_URL = "https://archidekt.com/api/decks/v3/"
DECK_URL = "https://archidekt.com/api/decks/{deck_id}/"
COMMANDER_FORMAT = 3

PER_BRACKET = 300
FLOOR_VIEWS = 500  # Archidekt's search sorts by views (orderBy=-viewCount); likes can't be sorted on
BRACKETS_LAUNCHED = "2025-02-11"
MIN_CARDS = 95
JACCARD_SAME = 0.9

ARCHIDEKT_SPACING = 1.0
SPELLBOOK_SPACING = 3.0
BACKOFF = 30.0  # after a Spellbook call that didn't answer
SPELLBOOK_TRIES = 3

FILL_KEYS = ("game_changers", "combos", "fast_mana", "tutors", "interaction", "free_interaction",
             "draw_engines", "ramp", "curve", "synergy", "mana")
# The weights before this fit (December 2026), to compare against
OLD_BASE = 1.45
OLD_WEIGHTS = {"game_changers": 1.75, "combos": 2.0, "fast_mana": 1.25, "tutors": 0.75, "interaction": 0.75,
               "free_interaction": 0.5, "draw_engines": 0.5, "ramp": 0.5, "curve": 0.5, "synergy": 0.5,
               "mana": 0.75}
FOLDS = 5
RIDGE = 1e-3  # a whisker of L2 on the weights, so a component no deck separates stays put
PRECONS_SINCE = "2023-01-01"
PRECON_MEDIAN = 4.0
STEP = 0.05  # weights and base are rounded to this
BOOTSTRAP = 200  # owner-level resamples for each weight's interval


def log(*args) -> None:
    print(time.strftime("%H:%M:%S"), *args, flush=True)


# ---------- cards, offline from Scryfall's bulk files ----------

def bulk_file(root: Path, kind: str) -> Path:
    """oracle_cards or oracle_tags, downloaded once into root/bulk."""
    path = root / "bulk" / f"{kind.replace('_', '-')}.jsonl.gz"
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        index = httpx.get("https://api.scryfall.com/bulk-data", headers=HEADERS, timeout=60).json()
        entry = next(e for e in index["data"] if e["type"] == kind)
        url = entry.get("jsonl_download_uri") or entry["download_uri"]
        with httpx.stream("GET", url, headers=HEADERS, timeout=600, follow_redirects=True) as response:
            response.raise_for_status()
            with path.open("wb") as out:
                for chunk in response.iter_bytes():
                    out.write(chunk)
    return path


def _jsonl(path: Path) -> list[dict]:
    with gzip.open(path, "rt") as lines:
        return [json.loads(line) for line in lines if line.strip()]


class Oracle:
    """Scryfall's oracle cards by oracle id and by name, for filling cards as scryfall_cards does."""
    SKIP_LAYOUTS = {"token", "double_faced_token", "emblem", "art_series", "vanguard", "scheme", "planar"}

    def __init__(self, root: Path):
        self.by_id: dict[str, dict] = {}
        self.by_name: dict[str, dict] = {}
        for card in _jsonl(bulk_file(root, "oracle_cards")):
            oracle_id = card.get("oracle_id") or ((card.get("card_faces") or [{}])[0].get("oracle_id"))
            if oracle_id:
                self.by_id[oracle_id] = card
            if card.get("layout") in self.SKIP_LAYOUTS:
                continue
            key = normalize_card_name(card.get("name", ""))
            self.by_name.setdefault(key, card)
            self.by_name.setdefault(key.split(" // ")[0], card)

    def fill(self, cards: list[DeckCard], oracle_of: dict[str, str]) -> None:
        """`oracle_of`: printing id → oracle id, as the source gave them."""
        for card in cards:
            found = self.by_id.get(oracle_of.get(card.scryfall_id or "", ""))
            if found is None:
                found = self.by_name.get(card.name_key) or self.by_name.get(card.name_key.split(" // ")[0])
            if found is not None:
                _apply(card, found, keep_printing=True)


def archidekt_cards(raw: dict, deck_id: str, oracle: Oracle) -> list[DeckCard]:
    parsed = parse_archidekt_deck(raw, deck_id, f"https://archidekt.com/decks/{deck_id}")
    oracle_of = {}
    for entry in raw.get("cards") or []:
        card = (entry or {}).get("card") or {}
        if card.get("uid") and (card.get("oracleCard") or {}).get("uid"):
            oracle_of[card["uid"]] = card["oracleCard"]["uid"]
    oracle.fill(parsed.cards, oracle_of)
    return parsed.cards


# ---------- collection: three hosts, three queues ----------

class Host:
    """One request at a time, at least `spacing` seconds after the last one ended."""

    def __init__(self, name: str, spacing: float):
        self.name, self.spacing = name, spacing
        self.lock = asyncio.Lock()
        self.last = 0.0
        self.sent = 0
        self.first: Optional[float] = None
        self.done: Optional[float] = None

    async def __aenter__(self):
        await self.lock.acquire()
        wait = self.last + self.spacing - time.monotonic()
        if wait > 0:
            await asyncio.sleep(wait)
        self.first = self.first or time.monotonic()
        self.sent += 1

    async def __aexit__(self, *exc):
        self.last = time.monotonic()
        self.done = self.last
        self.lock.release()


def _read(path: Path) -> Optional[Any]:
    return json.loads(path.read_text()) if path.exists() else None


def _write(path: Path, data: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".part")
    tmp.write_text(json.dumps(data))
    tmp.replace(path)


async def _archidekt_get(url: str, params: Optional[dict], host: Host, client: httpx.AsyncClient) -> Optional[dict]:
    """The JSON at `url`; None for a deck that is gone or private. Waits and asks again on 429 and 5xx."""
    while True:
        try:
            async with host:
                response = await client.get(url, params=params, headers=HEADERS)
        except httpx.TransportError as exc:
            log(f"archidekt {type(exc).__name__}, waiting {BACKOFF:.0f}s")
            await asyncio.sleep(BACKOFF)
            continue
        if response.status_code in (401, 403, 404):
            return None
        if response.status_code == 429 or response.status_code >= 500:
            log(f"archidekt {response.status_code}, waiting {BACKOFF:.0f}s")
            await asyncio.sleep(BACKOFF)
            continue
        response.raise_for_status()
        return response.json()


def _main_keys(cards: list[DeckCard]) -> set[str]:
    return {c.name_key for c in cards if c.board == "mainboard"}


async def _archidekt(root: Path, oracle: Oracle, host: Host, client: httpx.AsyncClient,
                     to_spellbook: asyncio.Queue, to_edhrec: asyncio.Queue) -> dict:
    """Walk each bracket's search, most viewed first; keep decks and hand them on as they come."""
    kept: list[dict] = []
    skipped: dict[str, int] = {}
    shortfall: dict[int, dict] = {}
    by_owner: dict[tuple[int, tuple[str, ...]], list[tuple[str, set[str]]]] = {}
    slugs_sent: set[str] = set()

    def skip(reason: str) -> None:
        skipped[reason] = skipped.get(reason, 0) + 1

    for bracket in range(1, 6):
        count, page, lowest = 0, 1, None
        reached_floor = False
        while count < PER_BRACKET:
            path = root / "archidekt" / "search" / f"b{bracket}_p{page}.json"
            data = _read(path)
            if data is None:
                params = {"deckFormat": COMMANDER_FORMAT, "edhBracket": bracket, "orderBy": "-viewCount",
                          "page": page}
                data = await _archidekt_get(SEARCH_URL, params, host, client) or {"results": []}
                _write(path, data)
            results = data.get("results") or []
            for hit in results:
                if count >= PER_BRACKET:
                    break
                if (hit.get("viewCount") or 0) < FLOOR_VIEWS:
                    reached_floor = True
                    break
                if (hit.get("updatedAt") or "") < BRACKETS_LAUNCHED:
                    skip("updated before brackets")
                    continue
                if (hit.get("size") or 0) < MIN_CARDS or hit.get("cardPackage") or hit.get("private"):
                    skip("size, package or private (search)")
                    continue
                deck_id = str(hit["id"])
                deck_path = root / "archidekt" / "decks" / f"{deck_id}.json"
                raw = _read(deck_path)
                if raw is None:
                    url = DECK_URL.format(deck_id=deck_id)
                    raw = await _archidekt_get(url, None, host, client) or {"missing": True}
                    _write(deck_path, raw)
                if raw.get("missing"):
                    skip("deck gone")
                    continue
                if raw.get("deckFormat") != COMMANDER_FORMAT or raw.get("edhBracket") != bracket:
                    skip("format or bracket changed")
                    continue
                cards = archidekt_cards(raw, deck_id, oracle)
                deck = played(cards)
                commanders = tuple(sorted(c.name for c in deck if c.board == "commander"))
                if not commanders:
                    skip("no commander")
                    continue
                if len(commanders) > 2:  # a Commander category holding the deck's other cards
                    skip("more than two commanders")
                    continue
                if sum(c.quantity for c in deck) < MIN_CARDS:
                    skip(f"under {MIN_CARDS} cards")
                    continue
                owner = (raw.get("owner") or {}).get("id")
                main = _main_keys(cards)
                twins = by_owner.setdefault((owner, commanders), [])
                if any(len(main & other) / max(len(main | other), 1) >= JACCARD_SAME for _, other in twins):
                    skip("near-copy")
                    continue
                twins.append((deck_id, main))
                views = hit.get("viewCount") or 0
                lowest = views
                count += 1
                kept.append({"id": deck_id, "bracket": bracket, "owner": owner, "commanders": list(commanders),
                             "views": views, "updated_at": hit.get("updatedAt"), "name": raw.get("name"),
                             "theorycrafted": bool(raw.get("theorycrafted"))})
                await to_spellbook.put(deck_id)
                slug = list_slug(deck)
                if slug and slug not in slugs_sent:
                    slugs_sent.add(slug)
                    await to_edhrec.put(slug)
            if reached_floor or not data.get("next") or not results:
                break
            page += 1
        shortfall[bracket] = {"kept": count, "lowest_views": lowest, "reached_floor": reached_floor}
        log(f"archidekt: bracket {bracket} kept {count}, lowest views {lowest}")
        _write(root / "sample.json", {"decks": kept, "skipped": skipped, "brackets": shortfall})
    await to_spellbook.put(None)
    await to_edhrec.put(None)
    return {"decks": kept, "skipped": skipped, "brackets": shortfall}


def deck_cards(root: Path, deck_id: str, oracle: Oracle) -> list[DeckCard]:
    return archidekt_cards(_read(root / "archidekt" / "decks" / f"{deck_id}.json"), deck_id, oracle)


async def _after(pid: Optional[int]) -> None:
    """Wait for another script on the same hosts (precon_scores.py) to finish: one request per host at a time."""
    while pid and os.path.exists(f"/proc/{pid}"):
        await asyncio.sleep(10)


async def _spellbook(root: Path, oracle: Oracle, host: Host, client: httpx.AsyncClient, queue: asyncio.Queue,
                     after: Optional[int]) -> int:
    failed = 0
    while (deck_id := await queue.get()) is not None:
        path = root / "spellbook" / f"{deck_id}.json"
        if path.exists():
            continue
        await _after(after)
        cards = deck_cards(root, deck_id, oracle)
        for attempt in range(SPELLBOOK_TRIES):
            async with host:
                answer = await fetch_spellbook(cards, client)
            if answer is not None:
                _write(path, answer)
                break
            log(f"spellbook: no answer for {deck_id}, waiting {BACKOFF:.0f}s")
            await asyncio.sleep(BACKOFF)
        else:
            failed += 1
        if host.sent % 50 == 0:
            log(f"spellbook: {host.sent} asked")
    return failed


async def _edhrec(root: Path, client: httpx.AsyncClient, queue: asyncio.Queue, host: Host,
                  after: Optional[int]) -> None:
    """Commander pages through edhrec_pages.cached_page (its own 3 s spacing), one at a time."""
    while (slug := await queue.get()) is not None:
        if not settings.edhrec_card_salt:
            continue
        if (root / "edhrec" / f"{slug}.json").exists():
            continue
        await _after(after)
        host.first = host.first or time.monotonic()
        try:
            await edhrec_pages.cached_page(slug, root / "edhrec", client)
            host.sent += 1
        except (httpx.HTTPError, OSError) as exc:
            log(f"edhrec: {slug} failed: {exc}")
        host.done = time.monotonic()


async def collect(root: Path, after: Optional[int] = None) -> None:
    started = time.monotonic()
    oracle = Oracle(root)
    log(f"oracle cards loaded ({time.monotonic() - started:.0f}s)")
    hosts = {"archidekt": Host("archidekt", ARCHIDEKT_SPACING), "spellbook": Host("spellbook", SPELLBOOK_SPACING),
             "edhrec": Host("edhrec", edhrec_pages.SPACING)}
    to_spellbook: asyncio.Queue = asyncio.Queue()
    to_edhrec: asyncio.Queue = asyncio.Queue()
    async with httpx.AsyncClient(timeout=60.0, follow_redirects=True) as client:
        sample, failed, _ = await asyncio.gather(
            _archidekt(root, oracle, hosts["archidekt"], client, to_spellbook, to_edhrec),
            _spellbook(root, oracle, hosts["spellbook"], client, to_spellbook, after),
            _edhrec(root, client, to_edhrec, hosts["edhrec"], after))
    timings = {name: {"requests": h.sent, "seconds": round((h.done or started) - (h.first or started))}
               for name, h in hosts.items()}
    timings["total_seconds"] = round(time.monotonic() - started)
    _write(root / "collect_timings.json", timings)
    log(f"collected {len(sample['decks'])} decks; spellbook unanswered {failed}; {json.dumps(timings)}")


# ---------- features ----------

@contextmanager
def unit_weights():
    """list_score with every weight 1, no base and no cap: each component's points are its fill."""
    saved = (ls.CAPPED, ls.COMBO_WEIGHT, ls.CURVE_WEIGHT, ls.SYNERGY_WEIGHT, ls.MANA_WEIGHT, ls.LIST_BASE,
             ls.MAX_SCORE)
    ls.CAPPED = {key: (cap, 1.0) for key, (cap, _) in saved[0].items()}
    ls.COMBO_WEIGHT = ls.CURVE_WEIGHT = ls.SYNERGY_WEIGHT = ls.MANA_WEIGHT = 1.0
    ls.LIST_BASE, ls.MAX_SCORE = 0.0, math.inf
    try:
        yield
    finally:
        (ls.CAPPED, ls.COMBO_WEIGHT, ls.CURVE_WEIGHT, ls.SYNERGY_WEIGHT, ls.MANA_WEIGHT, ls.LIST_BASE,
         ls.MAX_SCORE) = saved


def current_weights() -> tuple[float, dict[str, float]]:
    weights = {key: weight for key, (_, weight) in ls.CAPPED.items()}
    weights.update(combos=ls.COMBO_WEIGHT, curve=ls.CURVE_WEIGHT, synergy=ls.SYNERGY_WEIGHT, mana=ls.MANA_WEIGHT)
    return ls.LIST_BASE, weights


def score(fills: dict[str, float], base: float, weights: dict[str, float]) -> float:
    return round(min(ls.MAX_SCORE, base + sum(weights[k] * fills[k] for k in FILL_KEYS)), 1)


def deck_fills(cards: list[DeckCard], spellbook: Optional[dict], roles: dict[str, set[str]],
               synergy: Optional[dict[str, float]]) -> dict[str, Any]:
    """The pipeline the app runs for a linked list, with each component's fill and the app's own score."""
    bracket = estimate(cards, spellbook)
    mine = {c.oracle_id: roles[c.oracle_id] for c in cards if c.oracle_id in roles}
    odds = simulate(cards, bracket, mine)
    with unit_weights():
        unit = ls.list_score(cards, mine, bracket, synergy, odds)
    fills = {c["key"]: c["points"] for c in unit["components"]}
    app_score = ls.list_score(cards, mine, bracket, synergy, odds)["score"]
    base, weights = current_weights()
    assert abs(score(fills, base, weights) - app_score) < 0.051, (score(fills, base, weights), app_score)
    counts = {c["key"]: c["count"] for c in unit["components"] if c["key"] in ls.CAPPED or c["key"] == "combos"}
    return {"fills": fills, "score": app_score, "rules_bracket": bracket["bracket"], "combo_odds": odds,
            "counts": counts, "card_count": unit["card_count"]}


_roles: dict[str, set[str]] = {}
_oracle: Optional[Oracle] = None


def _init_worker(root: str, oracle: bool) -> None:
    global _roles, _oracle
    _roles = roles_from_tags(_jsonl(bulk_file(Path(root), "oracle_tags")))
    _oracle = Oracle(Path(root)) if oracle else None


def _synergy(root: Path, cards: list[DeckCard]) -> Optional[dict[str, float]]:
    if not settings.edhrec_card_salt:
        return None
    slug = list_slug(played(cards))
    page = _read(root / "edhrec" / f"{slug}.json") if slug else None
    return page_table(page) if page and not page.get("missing") else None


def _deck_row(root: str, deck: dict) -> Optional[dict]:
    path = Path(root)
    spellbook = _read(path / "spellbook" / f"{deck['id']}.json")
    if spellbook is None:
        return None
    cards = deck_cards(path, deck["id"], _oracle)
    out = deck_fills(cards, spellbook, _roles, _synergy(path, cards))
    return {"deck_id": deck["id"], "bracket": deck["bracket"], "commander": " + ".join(deck["commanders"]),
            "owner": deck["owner"], "views": deck["views"], "rules_bracket": out["rules_bracket"],
            "app_score": out["score"], "combo_odds": round(out["combo_odds"], 4),
            **{f"n_{k}": v for k, v in out["counts"].items()},
            **{k: round(out["fills"][k], 6) for k in FILL_KEYS}}


def features(root: Path) -> None:
    started = time.monotonic()
    sample = _read(root / "sample.json")["decks"]
    rows = []
    with ProcessPoolExecutor(max_workers=8, initializer=_init_worker, initargs=(str(root), True)) as pool:
        for row in pool.map(_deck_row, [str(root)] * len(sample), sample, chunksize=4):
            if row is not None:
                rows.append(row)
    _csv(root / "features.csv", rows)
    log(f"features: {len(rows)} of {len(sample)} decks ({time.monotonic() - started:.0f}s)")


def _precon_row(root: str, entry: dict) -> Optional[dict]:
    saved = _read(Path(root) / "precon_cache" / f"{entry['fileName']}.json")
    if saved is None:
        return None
    cards = [DeckCard(**c) for c in saved["cards"]]
    out = deck_fills(cards, saved["spellbook"], _roles, _synergy(Path(root) / "precon_cache", cards))
    return {"file": entry["fileName"], "name": entry["name"], "release_date": entry["releaseDate"],
            "app_score": out["score"], "rules_bracket": out["rules_bracket"],
            **{k: round(out["fills"][k], 6) for k in FILL_KEYS}}


def precons(root: Path) -> None:
    """Fills for the precons precon_scores.py pulled into root/precon_cache, since PRECONS_SINCE."""
    from scripts.precon_scores import MTGJSON, precon_index
    index = precon_index(httpx.get(f"{MTGJSON}/DeckList.json", headers=HEADERS, timeout=60).json())
    entries = [e for e in index if e["releaseDate"] >= PRECONS_SINCE]
    with ProcessPoolExecutor(max_workers=8, initializer=_init_worker, initargs=(str(root), False)) as pool:
        rows = [r for r in pool.map(_precon_row, [str(root)] * len(entries), entries) if r is not None]
    _csv(root / "precon_features.csv", rows)
    log(f"precons: {len(rows)} of {len(entries)}")


def pod(root: Path, lists_path: str, decks_path: str, players_path: str) -> None:
    """The pod's linked lists (mongoexport files, as power_calibration.py reads them) under the old and
    the current weights. Writes nothing but pod.json in root."""
    from scripts.power_calibration import _oid
    lists = json.loads(Path(lists_path).read_text())
    decks = {_oid(d["_id"]): d for d in json.loads(Path(decks_path).read_text())}
    players = {_oid(p["_id"]): p.get("name", "") for p in json.loads(Path(players_path).read_text())}
    roles = roles_from_tags(_jsonl(bulk_file(root, "oracle_tags")))

    async def pages():
        async with httpx.AsyncClient(timeout=30.0, follow_redirects=True) as client:
            for dl in lists:
                slug = list_slug(played(DeckCard(**c) for c in dl.get("cards") or []))
                if slug and settings.edhrec_card_salt:
                    await edhrec_pages.cached_page(slug, root / "edhrec", client)

    asyncio.run(pages())
    base, weights = current_weights()
    rows = []
    for dl in lists:
        cards = [DeckCard(**c) for c in dl.get("cards") or []]
        bracket = dl.get("bracket")  # the stored bracket, as the app and power_calibration.py score it
        mine = {c.oracle_id: roles[c.oracle_id] for c in cards if c.oracle_id in roles}
        odds = simulate(cards, bracket, mine)
        with unit_weights():
            unit = ls.list_score(cards, mine, bracket, _synergy(root, cards), odds)
        out = {"fills": {c["key"]: c["points"] for c in unit["components"]}}
        deck = decks.get(dl["deck_id"], {})
        rows.append({"deck": deck.get("name", dl["deck_id"]), "commander": deck.get("commander", ""),
                     "owner": players.get(deck.get("player_id", ""), ""),
                     "declared": dl.get("source_bracket"), "rules_bracket": (dl.get("bracket") or {}).get("bracket"),
                     "old": score(out["fills"], OLD_BASE, OLD_WEIGHTS), "new": score(out["fills"], base, weights)})
    rows.sort(key=lambda r: -r["new"])
    _write(root / "pod.json", rows)
    print(f"{'Old':>4} {'New':>4}  {'B':>2} {'Own':>3}  {'Deck':<30} {'Commander':<32} Owner")
    for r in rows:
        print(f"{r['old']:>4} {r['new']:>4}  {r['rules_bracket'] or '-':>2} {r['declared'] or '-':>3}  "
              f"{r['deck'][:30]:<30} {r['commander'][:32]:<32} {r['owner']}")


def _csv(path: Path, rows: list[dict]) -> None:
    with path.open("w", newline="") as out:
        writer = csv.DictWriter(out, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)


def _rows(path: Path) -> list[dict]:
    with path.open() as f:
        return list(csv.DictReader(f))


# ---------- the fit ----------

class Ordinal:
    """Proportional-odds logistic regression with non-negative coefficients."""

    def __init__(self, levels: int = 5, ridge: float = RIDGE):
        self.levels, self.ridge = levels, ridge

    def _unpack(self, params, k):
        import numpy as np
        beta = params[:k]
        cuts = np.cumsum(np.concatenate([[params[k]], np.exp(params[k + 1:])]))
        return beta, cuts

    def _nll(self, params, x, y):
        import numpy as np
        from scipy.special import expit
        k = x.shape[1]
        beta, cuts = self._unpack(params, k)
        eta = x @ beta
        upper = np.append(cuts, np.inf)[y - 1]
        lower = np.insert(cuts, 0, -np.inf)[y - 1]
        p = np.clip(expit(upper - eta) - expit(lower - eta), 1e-12, None)
        return -np.log(p).sum() + self.ridge * (beta ** 2).sum()

    def fit(self, x, y):
        import numpy as np
        from scipy.optimize import minimize
        k = x.shape[1]
        start = np.concatenate([np.full(k, 0.5), [0.0], np.zeros(self.levels - 2)])
        bounds = [(0, None)] * k + [(None, None)] * (self.levels - 1)
        best = minimize(self._nll, start, args=(x, y), method="L-BFGS-B", bounds=bounds,
                        options={"maxiter": 5000, "maxfun": 200000})
        self.beta, self.cuts = self._unpack(best.x, k)
        self.loglik = -best.fun
        return self

    def probabilities(self, x):
        import numpy as np
        from scipy.special import expit
        eta = x @ self.beta
        below = expit(self.cuts[None, :] - eta[:, None])
        below = np.concatenate([np.zeros((len(eta), 1)), below, np.ones((len(eta), 1))], axis=1)
        return np.diff(below, axis=1)

    def predict(self, x):
        return self.probabilities(x).argmax(axis=1) + 1


def _folds(owners: list[str], brackets: list[int]) -> list[int]:
    """Each deck's fold: whole owners at a time, owners dealt to the fold that needs their brackets most."""
    rng = random.Random(20261209)
    decks_of: dict[str, list[int]] = {}
    for i, owner in enumerate(owners):
        decks_of.setdefault(owner, []).append(i)
    order = sorted(decks_of, key=lambda o: (-len(decks_of[o]), rng.random()))
    load = [[0] * 6 for _ in range(FOLDS)]
    fold = [0] * len(owners)
    for owner in order:
        mine = [brackets[i] for i in decks_of[owner]]
        target = min(range(FOLDS), key=lambda f: (sum(load[f][b] for b in mine), sum(load[f]), f))
        for i in decks_of[owner]:
            fold[i] = target
            load[target][brackets[i]] += 1
    return fold


def _metrics(predicted, actual, eta) -> dict:
    import numpy as np
    from scipy.stats import spearmanr
    predicted, actual = np.asarray(predicted), np.asarray(actual)
    return {"exact": float((predicted == actual).mean()), "within_one": float((abs(predicted - actual) <= 1).mean()),
            "spearman": float(spearmanr(eta, actual).statistic)}


def _cross_validate(x, y, folds) -> dict:
    import numpy as np
    predicted = np.zeros(len(y), dtype=int)
    eta = np.zeros(len(y))
    per_fold = []
    for f in range(FOLDS):
        train, test = folds != f, folds == f
        model = Ordinal().fit(x[train], y[train])
        predicted[test] = model.predict(x[test])
        eta[test] = x[test] @ model.beta
        per_fold.append(_metrics(predicted[test], y[test], eta[test]))
    pooled = _metrics(predicted, y, eta)
    pooled["confusion"] = [[int(((y == a) & (predicted == p)).sum()) for p in range(1, 6)] for a in range(1, 6)]
    pooled["folds"] = per_fold
    pooled["spearman_mean_of_folds"] = float(np.mean([p["spearman"] for p in per_fold]))
    return pooled


def _round(value: float) -> float:
    return round(round(value / STEP) * STEP, 2)


def _base_for(precon_x, weights) -> float:
    """The base (to STEP) that puts the precons' median list score at PRECON_MEDIAN."""
    import numpy as np
    raw = precon_x @ weights
    base = _round(PRECON_MEDIAN - float(np.median(raw)))
    for nudge in (0, STEP, -STEP, 2 * STEP, -2 * STEP):
        b = round(base + nudge, 2)
        if round(float(np.median(np.minimum(ls.MAX_SCORE, np.round(b + raw, 1)))), 1) == PRECON_MEDIAN:
            return b
    return base


def fit(root: Path) -> None:
    import numpy as np
    started = time.monotonic()
    rows = _rows(root / "features.csv")
    x = np.array([[float(r[k]) for k in FILL_KEYS] for r in rows])
    y = np.array([int(r["bracket"]) for r in rows])
    folds = np.array(_folds([r["owner"] for r in rows], list(y)))
    old_w = np.array([OLD_WEIGHTS[k] for k in FILL_KEYS])
    old_score = np.minimum(ls.MAX_SCORE, np.round(OLD_BASE + x @ old_w, 1))

    cv_old = _cross_validate(old_score[:, None], y, folds)  # thresholds (and a scale) fitted on the old score
    cv_new = _cross_validate(x, y, folds)
    rules = np.array([int(r["rules_bracket"]) for r in rows])
    rules_metrics = _metrics(rules, y, rules)

    model = Ordinal().fit(x, y)
    beta = model.beta
    precon = _rows(root / "precon_features.csv")
    px = np.array([[float(r[k]) for k in FILL_KEYS] for r in precon])

    # Same spread as before over the sample, the precons' median at 4.0
    scale = float(np.std(old_score)) / float(np.std(x @ beta))
    weights = np.array([_round(scale * b) for b in beta])
    base = _base_for(px, weights)
    new_score = np.minimum(ls.MAX_SCORE, np.round(base + x @ weights, 1))
    precon_new = np.minimum(ls.MAX_SCORE, np.round(base + px @ weights, 1))
    precon_old = np.minimum(ls.MAX_SCORE, np.round(OLD_BASE + px @ old_w, 1))

    rounded = Ordinal()  # the rounded weights, on the fit's own thresholds
    rounded.beta = weights / scale
    rounded.cuts = model.cuts

    def by_bracket(scores):
        return {b: {"n": int((y == b).sum()), "median": float(np.median(scores[y == b])),
                    "p10": float(np.percentile(scores[y == b], 10)), "p90": float(np.percentile(scores[y == b], 90))}
                for b in range(1, 6)}

    def spread(scores):
        return {"median": float(np.median(scores)), "p10": float(np.percentile(scores, 10)),
                "p90": float(np.percentile(scores, 90)), "min": float(scores.min()), "max": float(scores.max())}

    # Each component alone (a one-feature ordinal fit, in-sample): what it says without the others
    alone = {}
    from scipy.stats import spearmanr
    for i, key in enumerate(FILL_KEYS):
        alone[key] = {"spearman": float(spearmanr(x[:, i], y).statistic),
                      "mean_fill_by_bracket": [round(float(x[y == b, i].mean()), 3) for b in range(1, 6)]}

    # How firm each weight is: refits on owners drawn with replacement, on the list-score scale
    rng = np.random.default_rng(20261209)
    owners = np.array([r["owner"] for r in rows])
    unique = np.unique(owners)
    rows_of = {o: np.flatnonzero(owners == o) for o in unique}
    draws = []
    for _ in range(BOOTSTRAP):
        picked = np.concatenate([rows_of[o] for o in rng.choice(unique, len(unique))])
        draws.append(Ordinal().fit(x[picked], y[picked]).beta * scale)
    draws = np.array(draws)
    interval = {k: [round(float(np.percentile(draws[:, i], 5)), 2), round(float(np.percentile(draws[:, i], 95)), 2)]
                for i, k in enumerate(FILL_KEYS)}

    result = {
        "sample": {b: int((y == b).sum()) for b in range(1, 6)}, "decks": len(rows),
        "weight_90pct_interval": interval,
        "owners": len({r["owner"] for r in rows}),
        "fold_sizes": [int((folds == f).sum()) for f in range(FOLDS)],
        "cv_old": cv_old, "cv_new": cv_new, "rules_bracket_vs_declared": rules_metrics,
        "beta": dict(zip(FILL_KEYS, map(float, beta))), "cuts": list(map(float, model.cuts)),
        "loglik": model.loglik, "scale": scale,
        "old": {"base": OLD_BASE, "weights": OLD_WEIGHTS},
        "new": {"base": base, "weights": dict(zip(FILL_KEYS, map(float, weights)))},
        "in_sample_rounded": _metrics(rounded.predict(x), y, x @ weights),
        "declared_old": by_bracket(old_score), "declared_new": by_bracket(new_score),
        "precons_old": spread(precon_old), "precons_new": spread(precon_new), "precon_count": len(precon),
        "at_cap": {"old": int((old_score >= ls.MAX_SCORE).sum()), "new": int((new_score >= ls.MAX_SCORE).sum())},
        "components_alone": alone,
        "seconds": round(time.monotonic() - started),
    }
    _write(root / "fit.json", result)
    print(json.dumps(result, indent=1))


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--dir", type=Path, default=DIR)
    parser.add_argument("--collect", action="store_true", help="Archidekt, Spellbook and EDHREC, as one pipeline")
    parser.add_argument("--after", type=int, help="with --collect: Spellbook and EDHREC wait for this process to end")
    parser.add_argument("--features", action="store_true", help="component fills for the sample → features.csv")
    parser.add_argument("--precons", action="store_true", help="component fills for the precons → precon_features.csv")
    parser.add_argument("--fit", action="store_true", help="fit, cross-validate and rescale → fit.json")
    parser.add_argument("--pod", nargs=3, metavar=("DECK_LISTS", "DECKS", "PLAYERS"),
                        help="mongoexport files: each linked list under the old and the current weights")
    args = parser.parse_args()
    if not (args.collect or args.features or args.precons or args.fit or args.pod):
        parser.print_help()
        sys.exit(2)
    args.dir.mkdir(parents=True, exist_ok=True)
    if args.collect:
        asyncio.run(collect(args.dir, args.after))
    if args.features:
        features(args.dir)
    if args.precons:
        precons(args.dir)
    if args.fit:
        fit(args.dir)
    if args.pod:
        pod(args.dir, *args.pod)


if __name__ == "__main__":
    main()
