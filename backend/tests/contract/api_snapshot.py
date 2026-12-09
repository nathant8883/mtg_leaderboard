"""Record every API response against a deterministic seed, for before/after diffs.

Used to prove refactors (e.g. adding response_models) don't change what clients
receive. Needs the throwaway test MongoDB (see tests/conftest.py).

    uv run python -m tests.contract.api_snapshot before.json
    ... change code ...
    uv run python -m tests.contract.api_snapshot after.json
    diff before.json after.json
"""
import asyncio
import json
import os
import re
import sys
from datetime import date, datetime, timezone

os.environ["LOGFIRE_TOKEN"] = ""  # Keep snapshot traffic out of the real Logfire project
os.environ["STRICT_RESPONSE_MODELS"] = "1"  # Undeclared response fields fail loudly (app/schemas/base.py)

from beanie import PydanticObjectId
from httpx import ASGITransport, AsyncClient
from pymongo import AsyncMongoClient
import time_machine

from app.config import settings
from app.database import init_db
from app.main import app
from app.models.event import Event, EventPlayer, PlayerDeckInfo, PodAssignment, Round, RoundResult, StandingsEntry
from app.models.player import Deck, Player
from app.models.pod import Pod, PodInvite
from app.utils.jwt import create_access_token

MONGODB_URL = "mongodb://127.0.0.1:27099"
DATABASE = os.environ.get("SNAPSHOT_DATABASE", "mtg_leaderboard_snapshot")

OID = re.compile(r"\b[0-9a-f]{24}\b")
DATETIME = re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}")


def oid(n: int) -> PydanticObjectId:
    return PydanticObjectId(f"{n:024x}")


class Normalizer:
    """Replace generated IDs and timestamps with stable placeholders"""

    def __init__(self):
        self.ids: dict[str, str] = {}

    def _id(self, m: re.Match) -> str:
        return self.ids.setdefault(m.group(0), f"<id{len(self.ids)}>")

    def __call__(self, value):
        if isinstance(value, dict):
            return {self(k): self(v) for k, v in sorted(value.items())}
        if isinstance(value, list):
            return [self(v) for v in value]
        if isinstance(value, float):
            return round(value, 6)
        if isinstance(value, str):
            if DATETIME.match(value):
                return "<datetime>"
            if value == settings.api_version:
                return "<api_version>"
            return OID.sub(self._id, value)
        return value


PLAYERS = [("Alice", "A"), ("Bob", "B"), ("Cara", "C"), ("Dan", "D"), ("Eve", "E")]
COMMANDERS = [
    ("Atraxa, Praetors' Voice", ["W", "U", "B", "G"]),
    ("Krenko, Mob Boss", ["R"]),
    ("Meren of Clan Nel Toth", ["B", "G"]),
    ("Talrand, Sky Summoner", ["U"]),
    ("Edgar Markov", ["W", "B", "R"]),
]


async def seed() -> dict:
    players = []
    for i, (name, avatar) in enumerate(PLAYERS):
        p = Player(id=oid(100 + i), name=name, avatar=avatar, email=f"{name.lower()}@example.com",
                   kill_messages=["gg"] if i == 0 else [], created_at=datetime(2026, 6, 1))
        await p.insert()
        players.append(p)
    root = Player(id=oid(199), name="Root", avatar="R", is_superuser=True, created_at=datetime(2026, 6, 1))
    await root.insert()
    guest = Player(id=oid(198), name="Guesty", avatar="G", is_guest=True, created_at=datetime(2026, 6, 1))
    await guest.insert()

    decks = []
    for i, (cmd, colors) in enumerate(COMMANDERS):
        for j in range(2):
            d = Deck(id=oid(200 + i * 2 + j), name=f"{cmd.split(',')[0]} {j + 1}", player_id=str(players[i].id),
                     commander=cmd, commander_image_url=f"https://img.example/{i}.jpg", colors=colors,
                     disabled=(j == 1 and i == 4), created_at=datetime(2026, 6, 1))
            await d.insert()
            decks.append(d)
        await players[i].set({Player.deck_ids: [str(decks[-2].id), str(decks[-1].id)]})

    pod = Pod(id=oid(300), name="Friday Night", description="weekly", creator_id=str(players[0].id),
              admin_ids=[str(players[0].id), str(players[1].id)],
              member_ids=[str(p.id) for p in players], invite_code="KTR-492", created_at=datetime(2026, 6, 1))
    await pod.insert()
    for p in players:
        await p.set({Player.pod_ids: [str(pod.id)], Player.current_pod_id: str(pod.id)})
    await root.set({Player.current_pod_id: str(pod.id)})
    await PodInvite(id=oid(310), pod_id=str(pod.id), inviter_id=str(players[0].id),
                    invitee_email="newbie@example.com", created_at=datetime(2026, 6, 1)).insert()

    # A completed event and an active one
    event_players = [EventPlayer(player_id=str(p.id), player_name=p.name, avatar=p.avatar) for p in players[:4]]
    ids4 = [str(p.id) for p in players[:4]]
    deck_info = {str(players[i].id): PlayerDeckInfo(deck_name=decks[i * 2].name, colors=decks[i * 2].colors)
                 for i in range(4)}
    await Event(
        id=oid(400), name="Summer Cup", pod_id=str(pod.id), creator_id=str(players[0].id), player_count=4,
        round_count=1, players=event_players, status="completed", current_round=1,
        rounds=[Round(round_number=1, status="completed",
                      pods=[PodAssignment(pod_index=0, player_ids=ids4, match_status="completed",
                                          player_decks=deck_info)],
                      results=[RoundResult(player_id=pid, placement_points=4 - k, total=4 - k)
                               for k, pid in enumerate(ids4)])],
        standings=[StandingsEntry(player_id=ep.player_id, player_name=ep.player_name, total_points=4 - k,
                                  wins=1 if k == 0 else 0, round_points=[4 - k]) for k, ep in enumerate(event_players)],
        event_date=date(2026, 8, 15), created_at=datetime(2026, 8, 15), completed_at=datetime(2026, 8, 15),
    ).insert()
    await Event(
        id=oid(401), name="Fall Brawl", pod_id=str(pod.id), creator_id=str(players[1].id), player_count=4,
        round_count=2, players=event_players, status="active", current_round=1,
        rounds=[Round(round_number=1, status="in_progress",
                      pods=[PodAssignment(pod_index=0, player_ids=ids4, match_status="in_progress",
                                          player_decks=deck_info)])],
        standings=[StandingsEntry(player_id=ep.player_id, player_name=ep.player_name) for ep in event_players],
        event_date=date(2026, 10, 18), created_at=datetime(2026, 10, 18),
    ).insert()

    return {"players": players, "root": root, "decks": decks, "pod": pod}


def auth(player: Player) -> dict:
    return {"Authorization": f"Bearer {create_access_token(str(player.id))}"}


# (player index, deck index) per seat, winner first; dates span season 0 and season 1
MATCHES = [
    (date(2026, 7, 3), [(0, 0), (1, 2), (2, 4), (3, 6)]),
    (date(2026, 7, 10), [(1, 2), (0, 0), (3, 6), (4, 8)]),
    (date(2026, 7, 17), [(2, 4), (1, 3), (4, 8)]),
    (date(2026, 8, 1), [(0, 1), (2, 4), (3, 7), (4, 8), (1, 2)]),
    (date(2026, 8, 22), [(3, 6), (0, 0), (1, 2), (2, 5)]),
    (date(2026, 9, 5), [(0, 0), (4, 8), (2, 4), (1, 3)]),
    (date(2026, 9, 26), [(4, 8), (3, 6), (0, 1), (2, 4)]),
    (date(2026, 10, 3), [(1, 3), (0, 0), (2, 4), (3, 6)]),
    (date(2026, 10, 10), [(0, 0), (1, 2), (3, 7)]),
    (date(2026, 10, 17), [(2, 5), (4, 8), (0, 1), (1, 3), (3, 6)]),
]


async def run(out_path: str) -> None:
    mongo = AsyncMongoClient(MONGODB_URL, serverSelectionTimeoutMS=1000)
    await mongo.drop_database(DATABASE)
    settings.mongodb_url = MONGODB_URL
    settings.database_name = DATABASE
    settings.season_today_override = date(2026, 10, 20)
    await init_db()
    s = await seed()
    players, root, decks, pod = s["players"], s["root"], s["decks"], s["pod"]
    alice, bob = players[0], players[1]
    norm = Normalizer()
    results: list[dict] = []

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        async def call(method: str, path: str, who: Player | None = alice, **kw):
            headers = auth(who) if who else {}
            r = await c.request(method, path, headers=headers, **kw)
            try:
                body = r.json()
            except ValueError:
                body = r.text
            results.append({"req": f"{method} {norm(path)} as {who.name if who else 'anon'}",
                            "status": r.status_code, "body": norm(body)})
            return body

        # --- writes (their responses are part of the contract too) ---
        match_ids = []
        for k, (d, seats) in enumerate(MATCHES):
            body = {
                "player_deck_pairs": [{"player_id": str(players[p].id), "deck_id": str(decks[dk].id)}
                                      for p, dk in seats],
                "winner_player_id": str(players[seats[0][0]].id),
                "winner_deck_id": str(decks[seats[0][1]].id),
                "match_date": d.isoformat(),
                "duration_seconds": 1800 + k * 60,
                "first_player_position": k % len(seats),
                "elimination_orders": {str(players[p].id): i + 1 for i, (p, _) in enumerate(seats)},
                "elimination_details": {
                    str(players[p].id): (
                        {"eliminated_by_player_id": str(players[seats[0][0]].id), "elimination_type": "kill"}
                        if i % 2 else {"elimination_type": "scoop"}
                    )
                    for i, (p, _) in enumerate(seats) if i > 0
                },
            }
            created = await call("POST", "/api/matches/", alice, json=body)
            match_ids.append(created["id"])
        await call("PUT", f"/api/matches/{match_ids[0]}", root, json={"duration_seconds": 999})
        await call("PUT", "/api/auth/profile", bob, json={"name": "Bobby", "kill_messages": ["boom", "pow"]})
        await call("POST", "/api/players/guest", None, params={"name": "Walk-in"})
        await call("POST", "/api/players/", root, json={"name": "Manual", "avatar": "M"})
        await call("POST", "/api/auth/switch-pod", alice, params={"pod_id": str(pod.id)})
        await call("POST", "/api/seasons/0/finalize/", root)

        # --- reads ---
        pid, did, mid, ev = str(alice.id), str(decks[0].id), match_ids[3], str(oid(400))
        gets = [
            "/", "/api/auth/me", "/api/players/", "/api/players/search?q=a", f"/api/players/{pid}",
            f"/api/players/{pid}/detail", f"/api/players/{pid}/detail?season=0", f"/api/players/{pid}/event-placements",
            "/api/decks/", "/api/decks/pending", "/api/decks/match-counts", f"/api/decks/{did}",
            "/api/matches/", "/api/matches/?limit=3&skip=2", "/api/matches/recent", f"/api/matches/{mid}",
            "/api/leaderboard/players", "/api/leaderboard/players?season=0", "/api/leaderboard/decks",
            "/api/leaderboard/stats", "/api/leaderboard/stats?season=all",
            "/api/analytics/elo/leaderboard", "/api/analytics/pod-balance", "/api/analytics/rising-star",
            f"/api/analytics/players/{pid}/kingmaker", "/api/analytics/elo/leader",
            "/api/pod-dynamics/elo-history", "/api/pod-dynamics/player-trends", "/api/pod-dynamics/overview",
            "/api/pod-dynamics/matchups", "/api/pod-dynamics/games-together", "/api/pod-dynamics/deck-stats",
            "/api/pod-dynamics/color-stats", "/api/pod-dynamics/insights", "/api/pod-dynamics/calendar",
            "/api/pod-dynamics/elimination-stats", "/api/pod-dynamics/overview?season=0",
            "/api/pods/", f"/api/pods/{pod.id}", f"/api/pods/{pod.id}/members", "/api/pods/invites/",
            f"/api/pods/{pod.id}/invite-code",
            "/api/events/busy-players", f"/api/events/{ev}", f"/api/events/{oid(401)}", f"/api/events/{ev}/live",
            f"/api/events/pod/{pod.id}",
            "/api/seasons/", f"/api/seasons/awards/?pod_id={pod.id}", f"/api/seasons/awards/?player_id={pid}", "/api/seasons/hall-of-fame/", "/api/seasons/recap/pending/",
            "/api/seasons/0/recap/", "/api/seasons/0/standings/", "/api/seasons/1/standings/",
        ]
        for path in gets:
            await call("GET", path, alice)
        for path in ["/api/players/", "/api/leaderboard/players", "/api/matches/recent", "/api/seasons/"]:
            await call("GET", path, None)
        await call("GET", "/api/players/", root)

        # --- deletes last ---
        await call("POST", f"/api/pods/{pod.id}/members/{players[2].id}/promote", alice)
        await call("POST", f"/api/pods/{pod.id}/members/{players[2].id}/demote", alice)
        await call("DELETE", f"/api/matches/{match_ids[-1]}", alice)
        await call("GET", "/api/leaderboard/players", alice)
        # A game night over the games above, ended and read back (it links them, so it comes after the reads)
        night = await call("POST", "/api/game-nights/", alice, json={
            "pod_id": str(pod.id), "title": "Commander at Alice's", "location": "Alice's place",
            "starts_at": "2026-12-01T10:00:00Z", "ends_at": "2026-12-01T14:00:00Z"})
        await call("POST", f"/api/game-nights/{night['id']}/end", alice)
        await call("GET", f"/api/game-nights/{night['id']}", alice)
        await call("GET", f"/api/game-nights/pod/{pod.id}", alice)
        # Adds a member, so it comes after every read
        await call("POST", "/api/pods/join", root, json={"code": "ktr492"})

    await mongo.drop_database(DATABASE)
    await mongo.close()
    with open(out_path, "w") as f:
        json.dump(results, f, indent=1, sort_keys=True)
    bad = [r for r in results if r["status"] >= 500]
    print(f"{len(results)} calls recorded to {out_path}; {len(bad)} server errors")


# The day the snapshot is taken on: answers that count from today (calendars, days since the last game) stay the same
SNAPSHOT_DAY = datetime(2026, 12, 1, 12, tzinfo=timezone.utc)

if __name__ == "__main__":
    with time_machine.travel(SNAPSHOT_DAY):
        asyncio.run(run(sys.argv[1] if len(sys.argv) > 1 else "api_snapshot.json"))
