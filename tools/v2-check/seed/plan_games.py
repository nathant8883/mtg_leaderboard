#!/usr/bin/env python3
"""Plan the demo pod's games and write games.json.

The mocks give records, not games: Jess 13-22, Nathan 9-25 on three named
decks, 43 games in the season, 48 in the pod, who knocks out whom. This
script searches for a list of games that adds up to those records and keeps
the handful of games the mocks show outright. Its output, games.json, holds
only what a tracker would record: who sat where, who went first, who went out
to whom, who won, how long it took. The seed turns that into data through the
app's own code.

Run it only to change the story (the result is committed):
  cd backend && uv run python ../tools/v2-check/seed/plan_games.py
"""
import json
import random
import sys
from collections import Counter
from pathlib import Path

HERE = Path(__file__).parent
sys.path.insert(0, str(HERE.parents[2] / "backend"))

from app.services.elo_calculator import DEFAULT_ELO, calculate_multiplayer_elo_changes  # noqa: E402

SEED = 20261206
TRIES = 60000

POD = json.loads((HERE / "pod.json").read_text())
OWNER = {d["key"]: d["owner"] for d in POD["decks"]}
REGULARS = ["nathan", "jess", "priya", "theo", "owen"]

# Season record per deck as the mocks show it: (games, wins)
DECK_RECORD = {
    "narset": (17, 6), "yuriko": (11, 2), "kenrith": (6, 1),
    "teysa": (12, 4), "marath": (11, 6), "omnath": (12, 3),
    "yidris": (5, 2), "zur": (16, 4), "niv": (14, 3),
    "xenagos": (15, 4), "rakdos": (10, 1), "kozilek": (10, 1),
    "breya": (14, 2), "krenko": (13, 3), "rhys": (9, 1),
    "mimeoplasm": (2, 0),
}
TABLES = {3: 7, 4: 24, 5: 12}  # games by table size
KNOCKOUTS = {"jess": 24, "nathan": 17, "priya": 15, "theo": 11, "owen": 9, "kai": 0}
MOSTLY = {"jess": "owen", "nathan": "theo", "priya": "nathan", "theo": "jess", "owen": "priya"}
HEAD_TO_HEAD = {("nathan", "jess"): (4, 7), ("nathan", "theo"): (8, 5)}  # wins each in shared games
ELO = {"jess": 1032, "priya": 1007, "nathan": 998, "theo": 982, "owen": 980}
AVERAGE_MINUTES = 70
MINUTES = {3: (40, 70), 4: (50, 88), 5: (72, 108)}


def game(days_ago, minutes, seats, winner, first=None, out=None):
    return {"days_ago": days_ago, "minutes": minutes, "seats": [list(s) for s in seats],
            "winner": winner, "first": first, "out": out}


# The games the mocks show, newest first (days before SEED_TODAY)
SHOWN = [
    game(2, 86, [("owen", "breya"), ("jess", "teysa"), ("nathan", "yuriko")], "jess", first="owen",
         out=[["owen", "jess"], ["nathan", None]]),
    game(3, 50, [("owen", "krenko"), ("jess", "omnath"), ("theo", "kozilek")], "owen"),
    game(4, 42, [("nathan", "yuriko"), ("theo", "rakdos"), ("priya", "zur"), ("owen", "krenko")], "nathan"),
    game(9, 64, [("priya", "yidris"), ("jess", "teysa"), ("theo", "xenagos"), ("nathan", "narset")], "priya"),
    game(10, 58, [("jess", "marath"), ("nathan", "kenrith"), ("owen", "rhys")], "jess"),
    game(12, 91, [("theo", "xenagos"), ("priya", "niv"), ("jess", "teysa"), ("nathan", "yuriko"),
                  ("owen", "breya")], "theo"),
    game(14, 47, [("nathan", "narset"), ("kai", "mimeoplasm"), ("owen", "krenko")], "nathan"),
]

# Fall Brawl: one table of four, three rounds, Nathan takes it on the last
EVENT_DAYS_AGO = 20
EVENT_PLAYERS = ["nathan", "jess", "priya", "theo"]
EVENT_ROUNDS = [
    game(EVENT_DAYS_AGO, 61, [("nathan", "narset"), ("jess", "teysa"), ("priya", "zur"), ("theo", "xenagos")], "nathan"),
    game(EVENT_DAYS_AGO, 74, [("jess", "marath"), ("nathan", "yuriko"), ("priya", "niv"), ("theo", "rakdos")], "jess"),
    game(EVENT_DAYS_AGO, 67, [("nathan", "kenrith"), ("jess", "omnath"), ("priya", "yidris"), ("theo", "kozilek")], "nathan"),
]
# Second place each round (the rest is planned): keeps Nathan ahead on points
EVENT_SECOND = ["jess", "nathan", "priya"]

# The season before: five September games, Nathan 2-2 on The Returned King
EARLIER = [
    game(27, 66, [("nathan", "kenrith"), ("jess", "teysa"), ("priya", "zur"), ("owen", "breya")], "nathan"),
    game(20, 58, [("jess", "teysa"), ("nathan", "kenrith"), ("theo", "xenagos"), ("owen", "breya")], "jess"),
    game(13, 49, [("nathan", "kenrith"), ("priya", "zur"), ("theo", "xenagos")], "nathan"),
    game(13, 71, [("priya", "zur"), ("jess", "teysa"), ("theo", "xenagos"), ("owen", "breya")], "priya"),
    game(6, 77, [("theo", "xenagos"), ("nathan", "kenrith"), ("jess", "teysa"), ("priya", "zur")], "theo"),
]

# Game nights for the planned games, oldest first: (days ago, games that night)
NIGHTS = [(66, 3), (64, 1), (59, 3), (57, 1), (52, 3), (50, 1), (45, 3), (43, 1), (38, 3), (36, 1),
          (31, 3), (29, 1), (24, 3), (22, 1), (17, 3), (15, 2)]


def remaining():
    """What the planned games must add up to once the shown games are taken out."""
    games, wins, tables = Counter(), Counter(), Counter(TABLES)
    for deck, (g, w) in DECK_RECORD.items():
        games[deck], wins[deck] = g, w
    for fixed in SHOWN + EVENT_ROUNDS:
        tables[len(fixed["seats"])] -= 1
        for player, deck in fixed["seats"]:
            games[deck] -= 1
            if player == fixed["winner"]:
                wins[deck] -= 1
    assert min(games.values()) >= 0 and min(wins.values()) >= 0 and min(tables.values()) >= 0
    return games, wins, tables


def plan_tables(rng, games, wins, tables):
    """Who plays which deck at each planned table, and who wins it. None when the draw dead-ends."""
    sizes = [n for n, count in tables.items() for _ in range(count)]
    rng.shuffle(sizes)
    count = len(sizes)
    played = Counter()
    for deck, g in games.items():
        played[OWNER[deck]] += g
    absent = {p: count - played[p] for p in REGULARS}
    kai_left = played["kai"]

    tables_out = []
    for size in sizes:
        with_kai = kai_left > 0 and size == 4 and rng.random() < 0.5
        missing = 5 - size + (1 if with_kai else 0)
        pool = [p for p in REGULARS if absent[p] > 0]
        if len(pool) < missing:
            return None
        away = set()
        while len(away) < missing:
            pick = rng.choices(pool, weights=[absent[p] for p in pool])[0]
            away.add(pick)
            pool.remove(pick)
        for p in away:
            absent[p] -= 1
        if with_kai:
            kai_left -= 1
        tables_out.append([p for p in REGULARS if p not in away] + (["kai"] if with_kai else []))
    if any(absent.values()) or kai_left:
        return None

    # Decks: each player's remaining deck games, dealt over the tables they sit at
    hands = {}
    for player in REGULARS + ["kai"]:
        hand = [deck for deck, g in games.items() if OWNER[deck] == player for _ in range(g)]
        rng.shuffle(hand)
        hands[player] = hand
    seated = [[(p, hands[p].pop()) for p in table] for table in tables_out]

    # Winners: one win token per remaining deck win, matched to a table that deck sits at
    tokens = [deck for deck, w in wins.items() for _ in range(w)]
    rng.shuffle(tokens)
    table_of_token = {}
    token_of_table = {}

    def place(token, seen):
        for index, table in enumerate(seated):
            if index in seen or tokens[token] not in [d for _, d in table]:
                continue
            seen.add(index)
            if index not in token_of_table or place(token_of_table[index], seen):
                token_of_table[index] = token
                table_of_token[token] = index
                return True
        return False

    for token in range(len(tokens)):
        if not place(token, set()):
            return None
    planned = []
    for index, table in enumerate(seated):
        deck = tokens[token_of_table[index]]
        rng.shuffle(table)
        planned.append({"seats": [list(s) for s in table], "winner": OWNER[deck]})
    return planned


def season_order(planned):
    """Planned games on their nights, then the event and the shown games, oldest first."""
    ordered = []
    it = iter(planned)
    for days_ago, count in NIGHTS:
        for _ in range(count):
            ordered.append({**next(it), "days_ago": days_ago})
    full = ordered + [dict(g, event_round=i + 1) for i, g in enumerate(EVENT_ROUNDS)] + list(reversed(SHOWN))
    full.sort(key=lambda g: -g["days_ago"])  # stable: keeps the order within a night
    return full


def elo_after(games):
    elo = Counter()
    for g in games:
        ratings = [(p, elo[p] + DEFAULT_ELO) for p, _ in g["seats"]]
        for player, change in calculate_multiplayer_elo_changes(ratings, g["winner"]).items():
            elo[player] += change
    return {p: DEFAULT_ELO + elo[p] for p in REGULARS}


def shared_wins(games, a, b):
    both = [g for g in games if {a, b} <= {p for p, _ in g["seats"]}]
    return sum(g["winner"] == a for g in both), sum(g["winner"] == b for g in both)


def score(games):
    """Lower is closer to the mocks; None when the standings come out in the wrong order."""
    elo = elo_after(games)
    order = sorted(REGULARS, key=lambda p: -elo[p])
    if order != ["jess", "priya", "nathan", "theo", "owen"]:
        return None
    total = sum(abs(elo[p] - want) for p, want in ELO.items()) / 6
    for (a, b), (wins_a, wins_b) in HEAD_TO_HEAD.items():
        got_a, got_b = shared_wins(games, a, b)
        total += 3 * (abs(got_a - wins_a) + abs(got_b - wins_b))
    return total


def plan_knockouts(rng, games):
    """Knockout order and who did it, pulled toward the mocks' knockout counts."""
    slots = []  # (game index, position in out list)
    for gi, g in enumerate(games):
        if g.get("out"):
            continue
        losers = [p for p, _ in g["seats"] if p != g["winner"]]
        rng.shuffle(losers)
        second = g.get("second")
        if second:
            losers.remove(second)
            losers.append(second)
        g["out"] = [[p, None] for p in losers]
        slots += [(gi, i) for i in range(len(losers))]

    def alive(gi, i):
        g = games[gi]
        return [p for p, _ in g["out"][i + 1:]] + [g["winner"]]

    for gi, i in slots:
        # Later knockouts are more often a concession to whoever is about to win
        scoop = 0.3 + 0.3 * (i / max(1, len(games[gi]["out"]) - 1))
        games[gi]["out"][i][1] = None if rng.random() < scoop else rng.choice(alive(gi, i))

    def cost():
        kills, victims = Counter(), {p: Counter() for p in KNOCKOUTS}
        for g in games:
            for who, by in g["out"]:
                if by:
                    kills[by] += 1
                    victims[by][who] += 1
        total = sum(abs(kills[p] - want) for p, want in KNOCKOUTS.items())
        for killer, target in MOSTLY.items():
            ranked = victims[killer].most_common()
            top = ranked[0][1] if ranked else 0
            if victims[killer][target] < top or sum(1 for _, n in ranked if n == top) > 1:
                total += 2 + top - victims[killer][target]
        return total

    current = cost()
    for _ in range(60000):
        if current == 0:
            break
        gi, i = rng.choice(slots)
        before = games[gi]["out"][i][1]
        games[gi]["out"][i][1] = rng.choice(alive(gi, i) + [None])
        after = cost()
        if after <= current:
            current = after
        else:
            games[gi]["out"][i][1] = before
    return current


def finish(rng, games, average=None):
    """First player and length for every game that doesn't have them yet."""
    for g in games:
        if not g.get("first"):
            g["first"] = rng.choice([p for p, _ in g["seats"]])
        if not g.get("minutes"):
            low, high = MINUTES[len(g["seats"])]
            g["minutes"] = rng.randint(low, high)
            g["planned_length"] = True
        g["spare_seconds"] = rng.randint(0, 59)

    def mean_minutes():
        return sum(g["minutes"] * 60 + g["spare_seconds"] for g in games) / len(games) / 60

    if average:
        # Nudge the planned lengths until the season averages what the mock says
        loose = [g for g in games if g.get("planned_length")]
        while abs(mean_minutes() - average) >= 0.25 and loose:
            rng.choice(loose)["minutes"] += 1 if mean_minutes() < average else -1
    for g in games:
        g.pop("planned_length", None)
        g["seconds"] = g.pop("minutes") * 60 + g.pop("spare_seconds")


def tidy(g, keys):
    return {k: g[k] for k in keys if k in g}


def main():
    games_left, wins_left, tables_left = remaining()
    best = None
    for attempt in range(TRIES):
        rng = random.Random(SEED + attempt)
        planned = plan_tables(rng, games_left, wins_left, tables_left)
        if planned is None:
            continue
        season = season_order(planned)
        s = score(season)
        if s is not None and (best is None or s < best[0]):
            best = (s, attempt, season)
    if best is None:
        sys.exit("No plan found: loosen the records or raise TRIES")
    s, attempt, season = best

    rng = random.Random(SEED + attempt)
    for g, second in zip(EVENT_ROUNDS, EVENT_SECOND):
        next(x for x in season if x.get("event_round") and x["seats"] == g["seats"])["second"] = second
    knockout_miss = plan_knockouts(rng, season)
    finish(rng, season, AVERAGE_MINUTES)
    earlier = [dict(g) for g in EARLIER]
    plan_knockouts(rng, earlier)
    finish(rng, earlier)

    keys = ["days_ago", "seconds", "seats", "first", "winner", "out"]
    out = {
        "earlier_season": [dict(tidy(g, keys[1:]), days_before_end=g["days_ago"]) for g in earlier],
        "season": [tidy(g, keys) for g in season if not g.get("event_round")],
        "events": [
            {"key": "fall-brawl", "name": "Fall Brawl", "days_ago": EVENT_DAYS_AGO, "organiser": "nathan",
             "players": EVENT_PLAYERS,
             "rounds": [tidy(g, keys[1:]) for g in season if g.get("event_round")]},
            {"key": "winter-cup", "name": "Winter Cup", "days_ahead": 8, "organiser": "nathan",
             "players": ["jess", "priya", "nathan", "theo"], "round_count": 3},
        ],
    }
    lines = ["{"]
    for section in ("earlier_season", "season"):
        lines.append(f' "{section}": [')
        lines += [f"  {json.dumps(g)}{',' if i < len(out[section]) - 1 else ''}" for i, g in enumerate(out[section])]
        lines.append(" ],")
    lines.append(' "events": ' + json.dumps(out["events"], indent=1).replace("\n", "\n "))
    lines.append("}")
    (HERE / "games.json").write_text("\n".join(lines) + "\n")

    elo = elo_after(season)
    print(f"plan {attempt}: score {s:.2f}, knockout miss {knockout_miss}")
    print("elo", {p: round(v) for p, v in elo.items()})
    for pair in HEAD_TO_HEAD:
        print(pair, shared_wins(season, *pair))
    print("average minutes", round(sum(g["seconds"] for g in season) / len(season) / 60, 1))


if __name__ == "__main__":
    main()
