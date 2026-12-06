#!/usr/bin/env python3
"""Fill a database with the sample pod the v2 mocks show.

The pod's history is replayed through the app's own code: pod and invites
through the pod routes, every game through the match route (which runs the
Elo), the event through the event routes, the finished season through the
season finalisation, the decklists through the sync code. The script only
supplies what a person or a tracker would have entered; every derived number
comes out of the app.

    cd backend && uv run python scripts/seed_v2_demo.py

Environment:
    MONGODB_URL    default mongodb://127.0.0.1:27099
    DATABASE_NAME  default podpal_v2_demo. The database is dropped and rebuilt on every run.
    SEED_TODAY     YYYY-MM-DD; default today in the season timezone. Every date is relative to it.
    SEED_BACKEND_DIR  seed a different checkout's backend code (default: the one this file is in)

The story (who played what, who went out to whom) is tools/v2-check/seed/:
pod.json, games.json (written by plan_games.py), decklists.json, and the
recorded card data the decklist sync reads instead of the network.
"""
import asyncio
import json
import os
import random
import sys
from datetime import date, datetime, time, timedelta, timezone
from pathlib import Path

HERE = Path(__file__).resolve()
DATA = HERE.parents[2] / "tools" / "v2-check" / "seed"
BACKEND = Path(os.environ.get("SEED_BACKEND_DIR") or HERE.parents[1]).resolve()

MONGODB_URL = os.environ.get("MONGODB_URL") or "mongodb://127.0.0.1:27099"
DATABASE_NAME = os.environ.get("DATABASE_NAME") or "podpal_v2_demo"
RANDOM_SEED = 20261206

# The app's settings load ./.env on import. Import them from a directory that
# has none, with the target in the environment, so a developer's backend/.env
# can't point the seed anywhere else.
os.environ.update(MONGODB_URL=MONGODB_URL, DATABASE_NAME=DATABASE_NAME, LOGFIRE_TOKEN="")
os.chdir(DATA)
sys.path.insert(0, str(BACKEND))

import httpx  # noqa: E402
from beanie import PydanticObjectId  # noqa: E402
from pymongo import AsyncMongoClient  # noqa: E402

from app.config import settings  # noqa: E402
from app.database import init_db  # noqa: E402
from app.models.decklist import DeckList  # noqa: E402
from app.models.event import Event  # noqa: E402
from app.models.match import Match  # noqa: E402
from app.models.player import Deck, Player  # noqa: E402
from app.models.pod import Pod, PodInvite  # noqa: E402
from app.routers import auth as auth_routes  # noqa: E402
from app.routers import decklists as decklist_routes  # noqa: E402
from app.routers import events as event_routes  # noqa: E402
from app.routers import matches as match_routes  # noqa: E402
from app.routers import pods as pod_routes  # noqa: E402
from app.routers import seasons as season_routes  # noqa: E402
from app.services import elo_service, season_awards  # noqa: E402
from app.services.decklists import sync as decklist_sync  # noqa: E402
from app.services.seasons import current_season, get_season, season_today  # noqa: E402

DEV_LOGIN_EMAIL = "dev@test.local"  # the address POST /api/auth/dev/login signs in
BREAK_BETWEEN_GAMES = timedelta(minutes=12)


def load(name: str):
    return json.loads((DATA / name).read_text())


# --- time -------------------------------------------------------------------

class Clock:
    """The moment the app believes it is while the pod's history is replayed."""

    def __init__(self, moment: datetime):
        self.moment = moment

    def set(self, moment: datetime) -> datetime:
        self.moment = moment
        settings.season_today_override = moment.date()
        return moment

    def install(self) -> None:
        """Make the modules that stamp records with utcnow() read this clock."""
        clock = self

        class ReplayedDatetime(datetime):
            @classmethod
            def utcnow(cls):
                return clock.moment

        for module in (elo_service, season_awards, event_routes, pod_routes):
            module.datetime = ReplayedDatetime


async def stamp(model, doc_id, moment: datetime) -> None:
    """created_at comes from the real clock inside the routes; set it to the replayed moment."""
    await model.find_one({"_id": PydanticObjectId(str(doc_id))}).update({"$set": {"created_at": moment}})


def at(day: date, hour: int, minute: int = 0) -> datetime:
    return datetime.combine(day, time(hour, minute))


def saved_moments(day: date, seconds: list[int]) -> list[datetime]:
    """When each game of one day was saved: an evening of games back to back.

    More games than fit in a day (a squeezed season) are spread across it.
    """
    lengths = [timedelta(seconds=s) for s in seconds]
    total = sum(lengths, timedelta()) + BREAK_BETWEEN_GAMES * max(0, len(lengths) - 1)
    if total > timedelta(hours=23):
        step = timedelta(hours=23) / len(lengths)
        return [at(day, 0, 15) + step * (i + 1) for i in range(len(lengths))]
    moments, cursor = [], min(at(day, 18, 30), at(day, 23, 30) - total)
    for length in lengths:
        cursor += length
        moments.append(cursor)
        cursor += BREAK_BETWEEN_GAMES
    return moments


# --- the pod ------------------------------------------------------------------

class World:
    def __init__(self, clock: Clock):
        self.clock = clock
        self.pod_id = ""
        self.players: dict[str, Player] = {}
        self.decks: dict[str, Deck] = {}

    def pid(self, key: str) -> str:
        return str(self.players[key].id)

    def did(self, key: str) -> str:
        return str(self.decks[key].id)


async def found_pod(world: World, spec: dict, moment: datetime) -> None:
    """Accounts, the pod (creator invites everyone else, they accept), and each player's decks."""
    world.clock.set(moment)
    for p in spec["players"]:
        # As app/services/identity.py makes an account at first sign-in
        world.players[p["key"]] = await Player(
            name=p["name"],
            email=p.get("email") or f"{p['key']}@test.local",
            avatar=p["name"][0].upper(),
            is_superuser=bool(p.get("superuser")),
            created_at=moment,
        ).insert()

    creator = world.players[spec["pod"]["creator"]]
    pod = await pod_routes.create_pod(name=spec["pod"]["name"], description=None, current_player=creator)
    world.pod_id = pod["id"]
    await stamp(Pod, world.pod_id, moment)
    # The pod mock shows this code; create_pod drew a random one
    await Pod.get_pymongo_collection().update_one(
        {"_id": PydanticObjectId(world.pod_id)}, {"$set": {"invite_code": spec["pod"]["invite_code"]}}
    )
    for player in world.players.values():
        if player is creator:
            continue
        invite = await pod_routes.invite_to_pod(
            PydanticObjectId(world.pod_id), invitee_email=None, invitee_player_id=str(player.id),
            current_player=creator,
        )
        await stamp(PodInvite, invite["id"], moment)
        await pod_routes.accept_invite(PydanticObjectId(invite["id"]), current_player=player)
        await auth_routes.switch_pod(world.pod_id, current_player=player)

    for d in spec["decks"]:
        world.decks[d["key"]] = await Deck(
            name=d["name"],
            player_id=world.pid(d["owner"]),
            commander=d["commander"],
            commander_image_url=d["image"],
            colors=d["colors"],
            created_at=moment,
        ).insert()


# --- games --------------------------------------------------------------------

def match_request(world: World, game: dict, day: date) -> match_routes.CreateMatchRequest:
    """What the tracker sends when a game is saved (packages/core buildMatchRequest)."""
    seats = [(player, deck) for player, deck in game["seats"]]
    winner_deck = next(deck for player, deck in seats if player == game["winner"])
    out = game["out"]  # [who, knocked out by | None when they scooped], first out first
    placements = {world.pid(game["winner"]): 1}
    details = {}
    for index, (who, by) in enumerate(out):
        placements[world.pid(who)] = len(out) - index + 1  # last one out is 2nd
        details[world.pid(who)] = (
            {"eliminated_by_player_id": world.pid(by), "elimination_type": "kill"} if by
            else {"elimination_type": "scoop"}
        )
    return match_routes.CreateMatchRequest(
        player_deck_pairs=[{"player_id": world.pid(p), "deck_id": world.did(d)} for p, d in seats],
        winner_player_id=world.pid(game["winner"]),
        winner_deck_id=world.did(winner_deck),
        match_date=day,
        duration_seconds=game["seconds"],
        first_player_position=[p for p, _ in seats].index(game["first"]),
        elimination_orders=placements,
        elimination_details=details,
    )


async def save_game(world: World, game: dict, moment: datetime) -> str:
    """One game, saved from the phone of whoever sat in the first seat."""
    world.clock.set(moment)
    recorder = world.players[game["seats"][0][0]]
    saved = await match_routes.create_match(match_request(world, game, moment.date()), current_player=recorder)
    await stamp(Match, saved["id"], moment)
    return saved["id"]


async def play_days(world: World, games: list[tuple[date, dict]], event: dict | None = None) -> None:
    """Every game on its night, in the order given. The rounds of `event` go through the event routes."""
    by_day: dict[date, list[dict]] = {}
    for day, game in games:
        by_day.setdefault(day, []).append(game)
    rounds = event["rounds"] if event else []
    for day in sorted(by_day):
        tonight = by_day[day]
        moments = saved_moments(day, [g["seconds"] for g in tonight])
        index = 0
        while index < len(tonight):
            if rounds and tonight[index] is rounds[0]:
                await run_event(world, event, day, moments[index:index + len(rounds)])
                index += len(rounds)
            else:
                await save_game(world, tonight[index], moments[index])
                index += 1


async def run_event(world: World, spec: dict, day: date, moments: list[datetime]) -> str:
    """A finished tournament: created, started, each round played and scored, closed."""
    organiser = world.players[spec["organiser"]]
    created = world.clock.set(at(day - timedelta(days=5), 20))
    event = await event_routes.create_event(
        event_routes.CreateEventRequest(
            name=spec["name"], pod_id=world.pod_id, player_ids=[world.pid(p) for p in spec["players"]],
            round_count=len(spec["rounds"]), event_date=day,
        ),
        current_player=organiser,
    )
    event_id = PydanticObjectId(event["id"])
    await stamp(Event, event_id, created)

    world.clock.set(moments[0] - timedelta(seconds=spec["rounds"][0]["seconds"]) - timedelta(minutes=10))
    await event_routes.start_tournament(event_id, current_player=organiser)
    for number, (game, moment) in enumerate(zip(spec["rounds"], moments), start=1):
        world.clock.set(moment - timedelta(seconds=game["seconds"]))
        await event_routes.start_pod_match(event_id, number, 0, current_player=organiser)
        for player, deck in game["seats"]:
            await event_routes.set_pod_deck(
                event_id, number, 0,
                event_routes.SetDeckRequest(player_id=world.pid(player), deck_id=world.did(deck)),
                current_player=organiser,
            )
        match_id = await save_game(world, game, moment)
        await event_routes.complete_pod_match(
            event_id, number, 0, event_routes.CompleteMatchRequest(match_id=match_id), current_player=organiser,
        )
        world.clock.set(moment + timedelta(minutes=3))
        if number < len(spec["rounds"]):
            await event_routes.advance_round(event_id, current_player=organiser)
        else:
            await event_routes.complete_tournament(event_id, current_player=organiser)
    return event["id"]


async def plan_event(world: World, spec: dict, day: date, created: datetime) -> str:
    """An upcoming tournament: created, not started."""
    world.clock.set(created)
    event = await event_routes.create_event(
        event_routes.CreateEventRequest(
            name=spec["name"], pod_id=world.pod_id, player_ids=[world.pid(p) for p in spec["players"]],
            round_count=spec["round_count"], event_date=day,
        ),
        current_player=world.players[spec["organiser"]],
    )
    await stamp(Event, event["id"], created)
    return event["id"]


# --- decklists ------------------------------------------------------------------

def parse_line(line: str) -> tuple[int, str]:
    head, _, rest = line.partition(" ")
    return (int(head), rest) if head.isdigit() and rest else (1, line)


class CardSources:
    """Moxfield, Scryfall and Commander Spellbook, answered from the recorded files.

    Handed to the app's decklist code as its HTTP client, so linking, the weekly
    check, card lookup and the bracket estimate all run for real, off the network.
    """

    BOARD_NAMES = ("commanders", "mainboard", "sideboard", "maybeboard")

    def __init__(self):
        self.cards = {c["name"]: c for c in load("scryfall-cards.json")}
        self.by_id = {c["id"]: c for c in self.cards.values()}
        self.spellbook = load("spellbook.json")
        self.lists: dict[str, dict] = {}  # Moxfield public id -> the deck as it stands there now

    def publish(self, spec: dict, boards: dict[str, list[str]]) -> None:
        self.lists[spec["source_id"]] = {"spec": spec, "boards": boards}

    def client(self) -> httpx.AsyncClient:
        return httpx.AsyncClient(transport=httpx.MockTransport(self._answer))

    def _answer(self, request: httpx.Request) -> httpx.Response:
        host, path = request.url.host, request.url.path
        if host == "api2.moxfield.com" and path.startswith("/v3/decks/all/"):
            entry = self.lists.get(path.rsplit("/", 1)[-1])
            return httpx.Response(200, json=self._moxfield(entry)) if entry else httpx.Response(404)
        if host == "api.scryfall.com" and path == "/cards/collection":
            found, missing = [], []
            for ident in json.loads(request.content)["identifiers"]:
                card = self.by_id.get(ident.get("id")) or self.cards.get(ident.get("name"))
                (found if card else missing).append(card or ident)
            return httpx.Response(200, json={"object": "list", "not_found": missing, "data": found})
        if host == "backend.commanderspellbook.com" and path == "/estimate-bracket":
            commander = json.loads(request.content)["commanders"][0]["card"]
            key = next(e["spec"]["deck"] for e in self.lists.values()
                       if parse_line(e["boards"]["commanders"][0])[1] == commander)
            return httpx.Response(200, json=self.spellbook[key])
        return httpx.Response(599, text=f"The demo seed has no recording for {request.url}")

    def _moxfield(self, entry: dict) -> dict:
        boards = {}
        for board in self.BOARD_NAMES:
            cards = {}
            for line in entry["boards"].get(board, []):
                quantity, name = parse_line(line)
                card = self.cards[name]
                cards[card["id"]] = {
                    "quantity": quantity,
                    "card": {"name": name, "scryfall_id": card["id"], "set": card["set"],
                             "cn": card["collector_number"]},
                }
            boards[board] = {"count": sum(c["quantity"] for c in cards.values()), "cards": cards}
        spec = entry["spec"]
        return {"name": spec["name"], "bracket": spec.get("bracket"), "autoBracket": spec.get("auto_bracket"),
                "boards": boards}


def before_refresh(spec: dict) -> dict[str, list[str]]:
    """The list as it stood when it was linked: the later edits undone."""
    boards = {board: list(lines) for board, lines in spec["boards"].items()}
    for board, change in (spec.get("before_refresh") or {}).items():
        boards[board] = [line for line in boards[board] if line not in change.get("remove", [])] + change.get("add", [])
    return boards


async def link_decklists(world: World, today: date, real_now: datetime) -> None:
    sources = CardSources()
    async with sources.client() as client:
        for spec in load("decklists.json")["decks"]:
            deck = world.decks[spec["deck"]]
            url = f"https://moxfield.com/decks/{spec['source_id']}"
            linked = at(today - timedelta(days=spec["linked_days_ago"]), 21, 10)
            refreshed = (at(today - timedelta(days=spec["refreshed_days_ago"]), 20, 40)
                         if "refreshed_days_ago" in spec else None)

            sources.publish(spec, before_refresh(spec))
            deck_list = await decklist_sync.link_deck(deck, url, client, now=linked)
            # The weekly check finds nothing new until the owner edits the list
            check = linked + decklist_sync.REFRESH_EVERY
            while check < (refreshed or at(today, 23, 59)):
                deck_list = await decklist_sync.refresh_list(deck_list, client, now=check)
                check += decklist_sync.REFRESH_EVERY
            if refreshed:
                sources.publish(spec, spec["boards"])
                deck_list = await decklist_sync.refresh_list(deck_list, client, now=refreshed)
            # Opening the Bracket tab works the estimate out and keeps it
            await decklist_routes.bracket_for(deck_list, client)

        # Whatever the running backend's refresh loop would find due right away is
        # checked here, against the recordings, so it has no reason to go to the network
        await decklist_sync.refresh_due(now=real_now, client=client)


# --- the whole story ------------------------------------------------------------

def squeeze(today: date, season_start: date, plan_days: int):
    """Days-ago to a date. A season younger than the plan gets the same games in less time."""
    room = (today - season_start).days
    scale = min(1.0, room / plan_days) if plan_days else 1.0
    return lambda days_ago: today - timedelta(days=round(days_ago * scale))


async def seed(today: date) -> dict:
    season = current_season(today)
    if season is None:
        raise SystemExit(f"SEED_TODAY {today} is before Season 1; there is no finished season to seed")
    earlier = get_season(season.number - 1)
    spec, games = load("pod.json"), load("games.json")
    random.seed(RANDOM_SEED)  # the event routes shuffle seats

    client = AsyncMongoClient(MONGODB_URL)
    await client.drop_database(DATABASE_NAME)
    await client.close()
    settings.mongodb_url, settings.database_name = MONGODB_URL, DATABASE_NAME
    await init_db()

    real_now = datetime.now(timezone.utc).replace(tzinfo=None)
    clock = Clock(real_now)
    clock.install()
    world = World(clock)

    # The season before: founded a week ahead of its first game
    earlier_games = [(earlier.end_inclusive - timedelta(days=g["days_before_end"]), g) for g in games["earlier_season"]]
    await found_pod(world, spec, at(min(day for day, _ in earlier_games) - timedelta(days=7), 12))
    await play_days(world, earlier_games)

    # First look at the app in the new season: the old one is finalised, Nathan closes his recap
    clock.set(at(season.start, 9))
    await season_awards.ensure_pod_seasons_finalized(world.pod_id)
    await season_routes.mark_recap_seen(earlier.number, current_player=world.players[spec["pod"]["creator"]])

    # This season, oldest game first, the finished event on its night
    played = next(e for e in games["events"] if "rounds" in e)
    upcoming = next(e for e in games["events"] if "rounds" not in e)
    day_of = squeeze(today, season.start, max(g["days_ago"] for g in games["season"]))
    nights = [(played["days_ago"], r) for r in played["rounds"]] + [(g["days_ago"], g) for g in games["season"]]
    nights.sort(key=lambda night: -night[0])  # stable: a night keeps its order, the event opens its own
    await play_days(world, [(day_of(days_ago), g) for days_ago, g in nights], event=played)
    await plan_event(world, upcoming, today + timedelta(days=upcoming["days_ahead"]),
                     created=at(today - timedelta(days=3), 19, 30))

    await link_decklists(world, today, real_now)

    return {
        "database": DATABASE_NAME,
        "today": today.isoformat(),
        "season": season.label,
        "earlier_season": earlier.label,
        "pod": spec["pod"]["name"],
        "players": await Player.count(),
        "decks": await Deck.count(),
        "games": await Match.count(),
        "events": await Event.count(),
        "decklists": await DeckList.count(),
        "dev_login": next(p["name"] for p in spec["players"] if p.get("email") == DEV_LOGIN_EMAIL),
    }


def main() -> None:
    raw = os.environ.get("SEED_TODAY")
    today = date.fromisoformat(raw) if raw else season_today()
    summary = asyncio.run(seed(today))
    print(json.dumps(summary))


if __name__ == "__main__":
    main()
