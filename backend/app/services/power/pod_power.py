"""Deck power for the Power tab and the pod's power rankings.

One in-memory result per pod and scope ("all" or a season number), rebuilt after clear()
(matches, decks and lists changing call it) or when the pod's members change.
"""
from dataclasses import dataclass, field
from datetime import date, datetime
from statistics import mean
from typing import Any, Optional

import httpx
from beanie import PydanticObjectId

from app.config import settings
from app.models.decklist import DeckCard, DeckList
from app.models.match import Match
from app.models.player import Deck, Player
from app.services.decklists.access import can_view
from app.services.decklists.bracket import bracket_for
from app.services.decklists.stats import played
from app.services.pod_data import fetch_pod_matches, get_pod, get_pod_decks
from app.services.power import precons
from app.services.power.card_roles import roles_for
from app.services.power.card_salt import salt_for
from app.services.power.combo_odds import odds_for
from app.services.power.commander_synergy import list_slug, synergy_tables
from app.services.power.list_score import list_score
from app.services.power.ratings import (
    MU_BASE, POINTS_PER_POWER, DeckRating, PlayerRating, performance, replay, to_power)
from app.services.power.scale import shown, stretch
from app.services.power.style import TYPE_KEYS, card_types, construction, deck_style, salty_cards, synergy
from app.services.seasons import SeasonScope, current_season, season_today

DEFAULT_L_REF = 5.0
ROLE_ROWS = ("combos", "fast_mana", "tutors", "interaction", "free_interaction", "draw_engines", "ramp")
SALT_ITEMS = 5
ALL_TIME = SeasonScope(kind="all")
# Deck tiers: the lowest Pilot Score move from the pod's average (raw power points) for each tier; below C is D
TIER_CUTS: tuple[tuple[str, float], ...] = (("S", 1.5), ("A", 0.5), ("B", -0.5), ("C", -1.5))
TIER_MIN_GAMES = 5  # fewer rated games than this is "?"


@dataclass
class DeckInfo:
    deck_name: str
    player_id: str
    player_name: str
    commander: str = ""
    commander_image_url: Optional[str] = None


@dataclass
class PodEntry:
    members: tuple[str, ...]
    pod_deck_ids: set[str]
    l_ref: float
    scores: dict[str, dict[str, Any]]
    brackets: dict[str, dict[str, Any]]
    ratings: dict[str, DeckRating]
    ranking: list[tuple[str, float]]
    info: dict[str, DeckInfo] = field(default_factory=dict)
    # Salt Sum of every list in the pod, saltiest first; empty with card salt off
    salt_ranking: list[tuple[str, float]] = field(default_factory=list)
    # Each ranked deck's move since the pod's last game night; a deck that held, or wasn't ranked before it, has none
    moves: dict[str, float] = field(default_factory=dict)
    # Each pilot's skill in the composite rating, by player id
    players: dict[str, PlayerRating] = field(default_factory=dict)
    # Each listed deck's style (deck_style) with its colours, by deck id
    styles: dict[str, dict[str, Any]] = field(default_factory=dict)


_cache: dict[tuple[str, Any], PodEntry] = {}
# Moved on by every clear(): a build that a clear overtook is answered but not kept
_generation = 0


def clear(pod_id: Optional[str] = None) -> None:
    """Forget the pod's results (every scope), or every pod's."""
    global _generation
    _generation += 1
    if pod_id is None:
        _cache.clear()
        return
    for key in [k for k in _cache if k[0] == pod_id]:
        del _cache[key]


def _scope_key(scope: SeasonScope) -> Any:
    return "all" if scope.is_all or scope.season is None else scope.season.number


async def _brackets(lists: list[DeckList]) -> dict[str, dict[str, Any]]:
    """Each list's cached bracket whatever its rules; worked out when there is none, or the list has
    changed since it was worked out."""
    out: dict[str, dict[str, Any]] = {}
    missing = [dl for dl in lists if dl.bracket is None or dl.bracket_version != dl.version]
    for dl in lists:
        if dl not in missing:
            out[dl.deck_id] = dl.bracket
    if missing:
        async with httpx.AsyncClient(timeout=30.0) as client:
            for dl in missing:
                out[dl.deck_id] = await bracket_for(dl, client)
    return out


async def _scores(lists: list[DeckList], brackets: dict[str, dict[str, Any]]) -> dict[str, dict[str, Any]]:
    roles = await roles_for(c.oracle_id for dl in lists for c in played(dl.cards) if c.oracle_id)
    slugs = {dl.deck_id: list_slug(played(dl.cards)) for dl in lists}
    tables = await synergy_tables(slugs.values())
    # Stored on each list; simulated (off the event loop) only for a list that has none for its version
    odds = {dl.deck_id: await odds_for(dl, brackets.get(dl.deck_id), roles) for dl in lists}
    return {dl.deck_id: list_score(dl.cards, roles, brackets.get(dl.deck_id), tables.get(slugs[dl.deck_id] or ""),
                                   odds[dl.deck_id])
            for dl in lists}


def _power(deck_id: str, mu: Optional[float], scores: dict[str, dict[str, Any]], l_ref: float,
           scope: SeasonScope) -> Optional[float]:
    """A deck's shown power: from the rating `mu` its games left, or all-time from its list alone without
    games; None when the rankings leave it out."""
    if mu is not None:
        return to_power(mu, l_ref, _start(scores, deck_id))
    if scope.is_all and deck_id in scores:
        return shown(scores[deck_id]["exact"])
    return None


def _powers(enabled: set[str], ratings: dict[str, DeckRating], scores: dict[str, dict[str, Any]], l_ref: float,
            scope: SeasonScope) -> dict[str, float]:
    """The power of every deck the rankings show: from its games, or all-time from its list alone."""
    out: dict[str, float] = {}
    for deck_id in enabled:
        rating = ratings.get(deck_id)
        power = _power(deck_id, rating.mu if rating is not None and rating.games else None, scores, l_ref, scope)
        if power is not None:
            out[deck_id] = power
    return out


def _day(when: date) -> date:
    return when.date() if isinstance(when, datetime) else when


def _moves(matches: list[Match], powers: dict[str, float], ratings: dict[str, DeckRating],
           scores: dict[str, dict[str, Any]], l_ref: float, scope: SeasonScope) -> dict[str, float]:
    """Each deck's shown power now minus before the pod's last game night (the latest date with a game in the
    scope): the rating its last game before that night left (`DeckRating.steps`). A move that rounds to 0.0 is
    left out."""
    if not matches:
        return {}
    night = max(_day(m.match_date) for m in matches)
    moves: dict[str, float] = {}
    for deck_id, now in powers.items():
        rating = ratings.get(deck_id)
        earlier = [mu for day, mu, _ in rating.steps if _day(day) < night] if rating is not None else []
        before = _power(deck_id, earlier[-1] if earlier else None, scores, l_ref, scope)
        move = round(now - before, 1) if before is not None else 0
        if move != 0:
            moves[deck_id] = move
    return moves


async def _build(pod_id: str, scope: SeasonScope) -> Optional[PodEntry]:
    pod = await get_pod(pod_id)
    if pod is None:
        return None
    decks = await get_pod_decks(pod, include_disabled=True)
    enabled = {str(d.id) for d in decks if not getattr(d, "disabled", False)}
    deck_ids = [str(d.id) for d in decks]
    lists = await DeckList.find({"deck_id": {"$in": deck_ids}}).to_list()
    brackets = await _brackets(lists)
    scores = await _scores(lists, brackets)
    listed = [scores[d]["exact"] for d in scores if d in enabled]
    l_ref = mean(listed) if listed else DEFAULT_L_REF

    matches = await fetch_pod_matches(pod_id, scope)
    rated = replay(matches, {d: s["exact"] for d, s in scores.items()}, l_ref)
    ratings = rated.decks

    info: dict[str, DeckInfo] = {}
    for match in sorted(matches, key=lambda m: (m.match_date, m.created_at)):
        for seat in match.players:  # snapshots: names for decks no longer in the pod
            if seat.deck_id:
                info[seat.deck_id] = DeckInfo(deck_name=seat.deck_name, player_id=seat.player_id,
                                              player_name=seat.player_name)
    outside = [d for d in ratings if d not in set(deck_ids) and PydanticObjectId.is_valid(d)]
    live = decks + (await Deck.find({"_id": {"$in": [PydanticObjectId(d) for d in outside]}}).to_list() if outside else [])
    owners = {str(p.id): p.name for p in await Player.find(
        {"_id": {"$in": [PydanticObjectId(d.player_id) for d in live if PydanticObjectId.is_valid(d.player_id)]}}
    ).to_list()}
    for d in live:
        info[str(d.id)] = DeckInfo(deck_name=d.name, player_id=d.player_id,
                                   player_name=owners.get(d.player_id, info.get(str(d.id), DeckInfo("", "", "")).player_name),
                                   commander=d.commander or "", commander_image_url=d.commander_image_url)

    powers = _powers(enabled, ratings, scores, l_ref, scope)
    ranked = sorted(powers.items(), key=lambda r: (-r[1], info[r[0]].deck_name.lower()))
    moves = _moves(matches, powers, ratings, scores, l_ref, scope)

    salt_ranking: list[tuple[str, float]] = []
    salts: dict[str, float] = {}
    if settings.edhrec_card_salt:
        salts = await salt_for({c.name for dl in lists for c in played(dl.cards)})
        salt_ranking = [(dl.deck_id, salt_sum(dl.cards, salts)) for dl in lists if dl.deck_id in enabled]
        salt_ranking.sort(key=lambda r: (-r[1], info[r[0]].deck_name.lower()))
    colours = {str(d.id): list(d.colors or []) for d in decks}
    arts = {str(d.id): d.commander_image_url for d in decks}
    styles = {dl.deck_id: {**deck_style(dl.cards, scores[dl.deck_id]), "colors": colours.get(dl.deck_id, []),
                           "list": shown(scores[dl.deck_id]["exact"]), "counts": construction(scores[dl.deck_id]),
                           "commander_image_url": arts.get(dl.deck_id), "types": card_types(dl.cards),
                           "synergy": synergy(scores[dl.deck_id]),
                           "salt": salt_sum(dl.cards, salts) if settings.edhrec_card_salt else None,
                           "salty": salty_cards(dl.cards, salts), "hidden": dl.visibility == "hidden"}
              for dl in lists if dl.deck_id in scores}
    return PodEntry(members=tuple(sorted(pod.member_ids)), pod_deck_ids=set(deck_ids), l_ref=l_ref, scores=scores,
                    brackets=brackets, ratings=ratings, ranking=ranked, info=info, salt_ranking=salt_ranking,
                    moves=moves, players=rated.players, styles=styles)


async def _entry(pod_id: Optional[str], scope: SeasonScope) -> Optional[PodEntry]:
    if not pod_id:
        return None
    key = (pod_id, _scope_key(scope))
    cached = _cache.get(key)
    if cached is not None:
        pod = await get_pod(pod_id)
        if pod is not None and tuple(sorted(pod.member_ids)) == cached.members:
            return cached
    started = _generation
    entry = await _build(pod_id, scope)
    if entry is not None and started == _generation:
        _cache[key] = entry
    return entry


def _start(scores: dict[str, dict[str, Any]], deck_id: str) -> Optional[float]:
    """The list score a deck's rating started from; None (the pod's average) for a deck without one."""
    return scores[deck_id]["exact"] if deck_id in scores else None


def _components(score: Optional[dict[str, Any]], hidden: bool) -> list[dict[str, Any]]:
    if score is None:
        return []
    return [{"key": c["key"], "count": c["count"], "cards": [] if hidden else c["cards"],
             **({"combo_odds": None if c["value"] is None else round(c["value"], 3)} if c["key"] == "combos" else {})}
            for c in score["components"] if c["key"] in ROLE_ROWS]


def _average(score: Optional[dict[str, Any]]) -> Optional[float]:
    curve = next((c for c in score["components"] if c["key"] == "curve"), None) if score else None
    return round(curve["value"], 2) if curve and curve["value"] is not None else None


def _synergy(score: Optional[dict[str, Any]]) -> Optional[float]:
    found = next((c for c in score["components"] if c["key"] == "synergy"), None) if score else None
    return round(found["value"], 3) if found and found["value"] is not None else None


def _mana_base(score: Optional[dict[str, Any]]) -> Optional[dict[str, Any]]:
    found = next((c for c in score["components"] if c["key"] == "mana"), None) if score else None
    detail = found and found["detail"]
    if not detail:
        return None
    return {"score": round(detail["score"] * 10, 1), "lands": detail["lands"],
            "recommended_lands": detail["recommended_lands"], "untapped": detail["untapped"],
            "sources": detail["sources"]}


def salt_sum(cards: list[DeckCard], salts: dict[str, float]) -> float:
    """The Salt Sum, as Archidekt gives it: every played card's salt times its copies, one decimal."""
    return round(sum(salts.get(c.name, 0.0) * c.quantity for c in played(cards)), 1)


async def _salt(deck_list: DeckList, bracket: Optional[dict[str, Any]],
                pod_salt: Optional[list[tuple[str, float]]], entry: Optional[PodEntry]) -> Optional[dict[str, Any]]:
    """The Salt section. `pod_salt` is the pod's Salt Sums when the deck is one of the pod's lists."""
    items = [{"kind": "combo", "cards": c["cards"], "salt": round(c["salt"], 2)}
             for c in (bracket or {}).get("combos") or [] if (c.get("salt") or 0) > 0]
    names = sorted({c.name for c in played(deck_list.cards)})
    salts = await salt_for(names)
    items += [{"kind": "card", "cards": [name], "salt": round(salt, 2)}
              for name, salt in salts.items() if salt > 0]
    if not items:
        return None
    items.sort(key=lambda i: -i["salt"])
    items = items[:SALT_ITEMS]
    total = salt_sum(deck_list.cards, salts) if settings.edhrec_card_salt else None
    ranked = pod_salt if total is not None and pod_salt else []
    rank = next((i + 1 for i, (d, _) in enumerate(ranked) if d == deck_list.deck_id), None)
    return {"top": items[0]["salt"], "items": items, "total": total, "rank": rank,
            "ranked_of": len(ranked) if rank else 0,
            "pod": [{"deck_id": d, "player_id": entry.info[d].player_id, "salt": v} for d, v in ranked] if rank else []}


async def _deck(deck_id: str) -> Optional[Deck]:
    if not PydanticObjectId.is_valid(deck_id):
        return None
    return await Deck.get(PydanticObjectId(deck_id))


async def deck_power(deck_id: str, viewer: Optional[Player]) -> Optional[dict[str, Any]]:
    """The Power tab, always all-time. None when the deck doesn't exist."""
    deck = await _deck(deck_id)
    if deck is None:
        return None
    deck_list = await DeckList.find_one(DeckList.deck_id == deck_id)
    hidden = deck_list is not None and not can_view(deck_list, viewer)
    entry = await _entry(viewer.current_pod_id if viewer else None, ALL_TIME)
    in_pod = entry is not None and deck_id in entry.pod_deck_ids
    rating = entry.ratings.get(deck_id) if entry is not None else None
    if not in_pod and (rating is None or not rating.games):
        rating = None
    # A deck that has played in the pod (its owner since gone, or a guest) keeps its games there
    played_here = in_pod or rating is not None

    if in_pod:
        score = entry.scores.get(deck_id)
        bracket = entry.brackets.get(deck_id)
    elif deck_list is not None:
        bracket = (await _brackets([deck_list]))[deck_list.deck_id]
        score = (await _scores([deck_list], {deck_id: bracket}))[deck_id]
    else:
        score = bracket = None

    games = rating.games if rating else 0
    list_value = shown(score["exact"]) if score else None
    if games:
        power = to_power(rating.mu, entry.l_ref, _start(entry.scores, deck_id))
    else:
        power = list_value
    rank = next((i + 1 for i, (d, _) in enumerate(entry.ranking) if d == deck_id), None) if in_pod else None

    opponents = []
    if rating:
        for other, (together, wins, theirs) in rating.opponents.items():
            who = entry.info.get(other) or DeckInfo(deck_name="", player_id="", player_name="")
            opponents.append({"deck_id": other, "deck_name": who.deck_name, "player_name": who.player_name,
                              "commander_image_url": who.commander_image_url,
                              "games": together, "wins": wins, "their_wins": theirs,
                              "results": list(rating.meetings.get(other, []))})
        opponents.sort(key=lambda o: (-o["games"], o["deck_name"].lower()))

    return {
        "power": power,
        "list": list_value,
        "results": to_power(rating.flat_mu, entry.l_ref) if games else None,
        "games": games,
        "wins": rating.wins if rating else 0,
        "expected_wins": round(rating.expected_wins, 1) if games else None,
        "vs_meta": round((rating.wins - rating.expected_wins) / games, 3) if games else None,
        "performance": performance(rating.wins, rating.expected_wins, rating.expected_variance) if games else None,
        "rank": rank,
        "ranked_of": len(entry.ranking) if played_here else 0,
        "pod": [{"deck_id": d, "player_id": entry.info[d].player_id, "power": p} for d, p in entry.ranking] if played_here else [],
        "card_count": score["card_count"] if score else None,
        "average_mana_value": _average(score),
        "components": _components(score, hidden),
        "synergy": _synergy(score),
        "mana_base": _mana_base(score),
        "salt": None if hidden or deck_list is None else await _salt(
            deck_list, bracket, entry.salt_ranking if in_pod else None, entry),
        "opponents": opponents,
        "cards_hidden": hidden,
        "precons": precons.against(score["score"] if score else None),
        "history": _history(rating, entry.l_ref, _start(entry.scores, deck_id)) if games else None,
        # The owner's skill in the pod's games, where the deck's games are seen
        "pilot": _skill(entry.players.get(deck.player_id)) if played_here else None,
    }


def _skill(rating: Optional[PlayerRating]) -> Optional[float]:
    """A pilot's skill in power points, one decimal; None without a rated game."""
    if rating is None or not rating.games:
        return None
    return round(rating.mu / POINTS_PER_POWER, 1) + 0.0  # + 0.0: never -0.0


def _history(rating: DeckRating, l_ref: float, start: Optional[float]) -> dict[str, Any]:
    """The composite power the deck started from (its list score, or the pod's average list without one) and
    where each game left it, on the scale `power` is shown on: the last point is `power`."""
    return {"start": round(min(10.0, max(1.0, stretch(l_ref if start is None else start))), 1),
            "games": [{"date": day, "power": to_power(mu, l_ref, start), "won": won} for day, mu, won in rating.steps]}


async def pod_rankings(viewer: Optional[Player], scope: SeasonScope) -> dict[str, Any]:
    season = current_season(season_today())
    out: dict[str, Any] = {"current_season": {"number": season.number, "label": season.label} if season else None,
                           "decks": [], "precons": precons.marker()}
    entry = await _entry(viewer.current_pod_id if viewer else None, scope)
    if entry is None:
        return out
    for deck_id, power in entry.ranking:
        who = entry.info[deck_id]
        out["decks"].append({
            "deck_id": deck_id, "deck_name": who.deck_name, "commander": who.commander,
            "commander_image_url": who.commander_image_url, "player_id": who.player_id,
            "player_name": who.player_name, "power": power,
            "bracket": (entry.brackets.get(deck_id) or {}).get("bracket"),
            "move": entry.moves.get(deck_id),
        })
    return out


def _spread(values: list[float]) -> Optional[dict[str, float]]:
    if not values:
        return None
    m = mean(values)
    return {"mean": m, "sd": (sum((v - m) ** 2 for v in values) / len(values)) ** 0.5, "min": min(values), "max": max(values)}


async def player_style(player_id: str, viewer: Optional[Player]) -> dict[str, Any]:
    """The Style tab: each of the player's enabled listed decks in the pod (the viewer's, else the player's own),
    and the spread of every enabled listed deck in that pod. From lists alone, so all-time and unweighted."""
    player = await Player.get(PydanticObjectId(player_id)) if PydanticObjectId.is_valid(player_id) else None
    pod_id = (viewer.current_pod_id if viewer else None) or (player.current_pod_id if player else None)
    entry = await _entry(pod_id, SeasonScope(kind="all")) if player else None
    out: dict[str, Any] = {"player_id": player_id, "decks": [], "pod": None, "saltiest": None}
    if entry is None:
        return out
    live = {str(d.id): d for d in await Deck.find({"_id": {"$in": [PydanticObjectId(d) for d in entry.styles]}}).to_list()}
    listed = {d: s for d, s in entry.styles.items()
              if d in entry.pod_deck_ids and d in live and not getattr(live[d], "disabled", False)}
    for deck_id, style in sorted(listed.items(), key=lambda r: live[r[0]].name.lower()):
        if live[deck_id].player_id != player_id:
            continue
        out["decks"].append({"deck_id": deck_id, "deck_name": live[deck_id].name, "speed": style["speed"],
                             "interaction": style["interaction"], "strategy": style["strategy"],
                             "colors": style["colors"], "bracket": (entry.brackets.get(deck_id) or {}).get("bracket"),
                             "list": style["list"], "counts": style["counts"],
                             "commander_image_url": style["commander_image_url"], "types": style["types"],
                             "synergy": style["synergy"], "salt": style["salt"]})
    out["saltiest"] = _saltiest([listed[d["deck_id"]] for d in out["decks"]],
                                shown_all=viewer is not None and str(viewer.id) == player_id)
    if listed:
        keys = list(next(iter(listed.values()))["counts"])
        out["pod"] = {"decks": len(listed), "speed": _spread([s["speed"] for s in listed.values()]),
                      "interaction": _spread([s["interaction"] for s in listed.values()]),
                      "list": _spread([s["list"] for s in listed.values()]),
                      "counts": {k: _spread([s["counts"][k] for s in listed.values() if s["counts"][k] is not None])
                                 for k in keys},
                      "types": {k: _spread([s["types"][k] for s in listed.values()]) for k in TYPE_KEYS},
                      "synergy": _spread([s["synergy"] for s in listed.values() if s["synergy"] is not None]),
                      "salt": _spread([s["salt"] for s in listed.values() if s["salt"] is not None]),
                      "salts": sorted(round(s["salt"], 1) for s in listed.values() if s["salt"] is not None)}
    return out


def _saltiest(styles: list[dict[str, Any]], shown_all: bool) -> Optional[dict[str, Any]]:
    """The saltiest card across a player's lists, the one in more of them on a tie (salt times lists made it Sol Ring
    for everyone). A hidden list's cards count only for its owner."""
    found: dict[str, dict[str, Any]] = {}
    for style in styles:
        if style["hidden"] and not shown_all:
            continue
        for card in style["salty"]:
            row = found.setdefault(card["name"], {**card, "decks": 0})
            row["decks"] += 1
            row["scryfall_id"] = row["scryfall_id"] or card["scryfall_id"]
    if not found:
        return None
    top = max(found.values(), key=lambda r: (r["salt"], r["decks"], r["name"]))
    return {"name": top["name"], "scryfall_id": top["scryfall_id"], "salt": round(top["salt"], 2), "decks": top["decks"]}


@dataclass
class PilotTier:
    name: str  # the deck's current name, or its last snapshot's
    pilot: float  # Pilot Score as the Power tab shows it
    move: float  # how far games moved it from the pod's average, in raw power points
    tier: str


def tier_for(move: float, games: int) -> str:
    if games < TIER_MIN_GAMES:
        return "?"
    return next((tier for tier, cut in TIER_CUTS if move >= cut), "D")


async def pilot_tiers(pod_id: Optional[str], scope: SeasonScope) -> dict[str, PilotTier]:
    """Every deck rated by the pod's games in the scope, by deck id: its Pilot Score and tier."""
    entry = await _entry(pod_id, scope)
    if entry is None:
        return {}
    out: dict[str, PilotTier] = {}
    for deck_id, rating in entry.ratings.items():
        if not rating.games:
            continue
        move = (rating.flat_mu - MU_BASE) / POINTS_PER_POWER
        who = entry.info.get(deck_id)
        out[deck_id] = PilotTier(name=who.deck_name if who else "", pilot=to_power(rating.flat_mu, entry.l_ref),
                                 move=move, tier=tier_for(move, rating.games))
    return out
