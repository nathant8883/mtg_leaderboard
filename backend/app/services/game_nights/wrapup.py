"""The night's wrap-up, from its recorded games only. Pure: callers load the games, Elo entries,
decks and pictures."""
from collections import Counter, defaultdict
from typing import Iterable, Mapping, NamedTuple, Optional

from app.models.analytics import EloHistoryEntry
from app.models.game_night import GameNight
from app.models.match import Match
from app.services.game_nights.linking import match_start
from app.services.match_facts import first_blood_killer


class DeckArt(NamedTuple):
    """What the night shows of a deck that a game's snapshot doesn't carry: its commander and art."""
    commander: Optional[str]
    image_url: Optional[str]


def in_play_order(matches: Iterable[Match]) -> list[Match]:
    """The night's games in the order they started (two tables can finish out of that order)."""
    return sorted(matches, key=lambda m: (match_start(m), m.created_at))


def night_winners(matches: Iterable[Match], decks: Mapping[str, DeckArt]) -> list[dict]:
    """Each game's winner and their commander's art, in the order the games were played."""
    out = []
    for m in in_play_order(matches):
        winner = next((p for p in m.players if p.player_id == m.winner_player_id), None)
        if not winner:
            continue
        art = decks.get(winner.deck_id)
        out.append({"match_id": str(m.id), "player_id": winner.player_id, "player_name": winner.player_name,
                    "deck_name": winner.deck_name, "commander_image_url": art.image_url if art else None})
    return out


def build_wrapup(night: GameNight, matches: list[Match], elo_entries: Iterable[EloHistoryEntry],
                 decks: Optional[Mapping[str, DeckArt]] = None,
                 pictures: Optional[Mapping[str, Optional[str]]] = None) -> dict:
    deck_art = decks or {}
    pictures = pictures or {}
    matches = in_play_order(matches)  # ties for fastest and longest go to the earlier game
    names: dict[str, str] = {}
    games: Counter = Counter()
    wins: Counter = Counter()
    knockouts: Counter = Counter()
    scooped: Counter = Counter()
    first_bloods: Counter = Counter()
    elo: defaultdict[str, float] = defaultdict(float)
    winner_colors: Counter = Counter()
    decks: dict[str, dict] = {}
    alt_wins = 0
    went_first_games = 0
    went_first_wins = 0
    longest: Optional[dict] = None
    fastest_win: Optional[dict] = None

    for m in matches:
        winner = next((p for p in m.players if p.is_winner), None)
        for p in m.players:
            names[p.player_id] = p.player_name
            games[p.player_id] += 1
            if p.elimination_type == "kill" and p.eliminated_by_player_id:
                knockouts[p.eliminated_by_player_id] += 1
            elif p.elimination_type == "scoop":
                scooped[p.player_id] += 1
            art = deck_art.get(p.deck_id)
            deck = decks.setdefault(p.deck_id, {
                "deck_id": p.deck_id, "deck_name": p.deck_name, "player_id": p.player_id,
                "player_name": p.player_name, "colors": p.deck_colors, "games": 0, "wins": 0,
                "commander": art.commander if art else None,
                "commander_image_url": art.image_url if art else None,
            })
            deck["games"] += 1
            if p.is_winner:
                deck["wins"] += 1
        wins[m.winner_player_id] += 1
        if winner:
            winner_colors.update(winner.deck_colors or ["C"])
            alt_wins += 1 if winner.is_alt_win else 0
        killer = first_blood_killer(m)
        if killer:
            first_bloods[killer] += 1
        if m.first_player_position is not None and m.first_player_position < len(m.players):
            went_first_games += 1
            went_first_wins += 1 if m.players[m.first_player_position].is_winner else 0
        if m.duration_seconds:
            if not longest or m.duration_seconds > longest["seconds"]:
                longest = {"match_id": str(m.id), "seconds": m.duration_seconds}
            if winner and (not fastest_win or m.duration_seconds < fastest_win["seconds"]):
                fastest_win = {"match_id": str(m.id), "seconds": m.duration_seconds,
                               "player_id": winner.player_id, "player_name": winner.player_name,
                               "deck_name": winner.deck_name}

    match_ids = {str(m.id) for m in matches}
    for e in elo_entries:
        if e.match_id in match_ids:
            elo[e.player_id] += e.elo_change

    players = sorted(
        ({
            "player_id": pid,
            "player_name": names[pid],
            "avatar": pictures.get(pid),
            "games": games[pid],
            "wins": wins[pid],
            "knockouts": knockouts[pid],
            "scoops": scooped[pid],
            "first_bloods": first_bloods[pid],
            "elo_change": round(elo[pid], 1) if pid in elo else None,
        } for pid in games),
        key=lambda r: (-r["wins"], r["games"], -(r["elo_change"] or 0), r["player_name"]),
    )
    mvp = players[0] if players and players[0]["wins"] > 0 else None
    top_knockouts = max(players, key=lambda r: r["knockouts"], default=None)

    going = {r.player_id or r.discord_user_id: r.display_name for r in night.rsvps if r.answer == "going"}
    played_ids = set(games)

    return {
        "games": len(matches),
        "table_seconds": sum(m.duration_seconds or 0 for m in matches),
        "longest_game": longest,
        "fastest_win": fastest_win,
        "mvp": {"player_id": mvp["player_id"], "player_name": mvp["player_name"],
                "wins": mvp["wins"], "games": mvp["games"]} if mvp else None,
        "most_knockouts": {"player_id": top_knockouts["player_id"], "player_name": top_knockouts["player_name"],
                           "count": top_knockouts["knockouts"]}
        if top_knockouts and top_knockouts["knockouts"] > 0 else None,
        "players": players,
        "scoops": sum(scooped.values()),
        "alt_wins": alt_wins,
        "went_first_games": went_first_games,
        "went_first_wins": went_first_wins,
        "decks": sorted(decks.values(), key=lambda d: (-d["wins"], -d["games"], d["deck_name"])),
        "winner_colors": dict(winner_colors),
        "turnout": {
            "going": len(going),
            "played": len(played_ids),
            "no_shows": sorted(name for key, name in going.items() if key not in played_ids),
            "walk_ins": sorted(names[pid] for pid in played_ids if pid not in going),
        },
    }
