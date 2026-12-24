"""Shared setup for game-night tests: a pod of players with decks, games saved through the API,
and a fake Discord that records what the bot sent."""
import json
from datetime import date, datetime, timedelta
from email.parser import BytesParser
from email.policy import HTTP
from typing import Optional

import httpx

from app.models.game_night import utcnow
from app.models.player import Deck, Player
from app.models.pod import Pod
from app.services.discord import client as discord_client
from tests.conftest import auth, make_player


class Table:
    def __init__(self, pod: Pod, players: list[Player], decks: dict[str, Deck]):
        self.pod, self.players, self.decks = pod, players, decks

    def __getitem__(self, i: int) -> Player:
        return self.players[i]


async def make_table(*names: str, pod_name: str = "Friday Night") -> Table:
    players = [await make_player(n) for n in names]
    ids = [str(p.id) for p in players]
    pod = Pod(name=pod_name, creator_id=ids[0], admin_ids=[ids[0]], member_ids=ids)
    await pod.insert()
    decks = {}
    for p in players:
        deck = Deck(name=f"{p.name}'s deck", player_id=str(p.id), commander="Atraxa, Praetors' Voice",
                    colors=["W", "U", "B", "G"])
        await deck.insert()
        decks[str(p.id)] = deck
        await p.set({Player.pod_ids: [str(pod.id)], Player.current_pod_id: str(pod.id),
                     Player.deck_ids: [str(deck.id)]})
    return Table(pod, players, decks)


async def save_game(client: httpx.AsyncClient, table: Table, winner: int, started_at: Optional[datetime],
                    seats: Optional[list[int]] = None, duration: int = 3600,
                    kills: Optional[dict[int, int]] = None, first: Optional[int] = None) -> dict:
    """kills maps a knocked-out seat to the seat that knocked them out, first one out first."""
    seats = seats if seats is not None else list(range(len(table.players)))
    players = [table[i] for i in seats]
    win = table[winner]
    details = {}
    orders = {str(win.id): 1}
    for i, (victim, killer) in enumerate((kills or {}).items()):
        details[str(table[victim].id)] = {"eliminated_by_player_id": str(table[killer].id), "elimination_type": "kill"}
        orders[str(table[victim].id)] = len(seats) - i  # first out finishes last
    body = {
        "player_deck_pairs": [{"player_id": str(p.id), "deck_id": str(table.decks[str(p.id)].id)} for p in players],
        "winner_player_id": str(win.id),
        "winner_deck_id": str(table.decks[str(win.id)].id),
        "match_date": (started_at or utcnow()).date().isoformat(),
        "duration_seconds": duration,
        "elimination_orders": orders if kills else None,
        "elimination_details": details or None,
        "first_player_position": seats.index(first) if first is not None else None,
    }
    if started_at:
        body["started_at"] = started_at.isoformat() + "Z"
    r = await client.post("/api/matches/", json=body, headers=auth(players[0]))
    assert r.status_code == 201, r.text
    return r.json()


def iso(dt: datetime) -> str:
    return dt.isoformat() + "Z"


async def create_night(client, player: Player, pod: Pod, starts_at: datetime, hours: float = 3.5, **extra) -> dict:
    body = {"pod_id": str(pod.id), "starts_at": iso(starts_at), "ends_at": iso(starts_at + timedelta(hours=hours)),
            **extra}
    r = await client.post("/api/game-nights/", json=body, headers=auth(player))
    assert r.status_code == 201, r.text
    return r.json()


class FakeDiscord:
    """Stands in for discord.com: records each call and answers with message ids."""

    def __init__(self):
        self.calls: list[tuple[str, str, Optional[dict]]] = []
        self.files: list[dict[str, bytes]] = []  # Each call's uploads by form name ("files[0]"), in step with calls
        self.next_id = 1000

    def handler(self, request: httpx.Request) -> httpx.Response:
        request.read()
        kind = request.headers.get("content-type", "")
        body, files = None, {}
        if request.content and kind.startswith("application/json"):
            body = json.loads(request.content)
        elif kind.startswith("multipart/form-data"):
            form = BytesParser(policy=HTTP).parsebytes(f"Content-Type: {kind}\r\n\r\n".encode() + request.content)
            for part in form.iter_parts():
                name = part.get_param("name", header="content-disposition")
                if name == "payload_json":
                    body = json.loads(part.get_payload(decode=True))
                else:
                    files[name] = part.get_payload(decode=True)
        self.calls.append((request.method, request.url.path, body))
        self.files.append(files)
        path = request.url.path
        if path.endswith("/oauth2/token"):
            return httpx.Response(200, json={"access_token": "x", "guild": {"id": "G1", "name": "The Uptons"}})
        if path.endswith("/channels") and request.method == "GET":
            return httpx.Response(200, json=[
                {"id": "C1", "name": "general", "type": 0, "position": 0},
                {"id": "V1", "name": "voice", "type": 2, "position": 1},
                {"id": "C2", "name": "game-nights", "type": 0, "position": 2},
            ])
        if path.endswith("/users/@me"):
            return httpx.Response(200, json={"id": "D-MARK", "username": "mark", "global_name": "Mark"})
        if path.endswith("/messages/@original"):
            return httpx.Response(200, json={"id": "ORIG1", "channel_id": "C9"})
        self.next_id += 1
        return httpx.Response(200, json={"id": str(self.next_id), "channel_id": path.split("/")[-2]})

    def sent(self, method: str, contains: str = "") -> list[tuple[str, str, Optional[dict]]]:
        return [c for c in self.calls if c[0] == method and contains in c[1]]

    def uploads(self, method: str, contains: str = "") -> list[tuple[str, dict, dict[str, bytes]]]:
        """Calls that sent files: path, message and the files."""
        return [(c[1], c[2], f) for c, f in zip(self.calls, self.files) if f and c[0] == method and contains in c[1]]


def install_fake_discord(monkeypatch, public_key_hex: str = "") -> FakeDiscord:
    from app.config import settings

    fake = FakeDiscord()
    monkeypatch.setattr(discord_client, "transport", httpx.MockTransport(fake.handler))
    monkeypatch.setattr(settings, "discord_bot_token", "bot-token")
    monkeypatch.setattr(settings, "discord_application_id", "APP1")
    monkeypatch.setattr(settings, "discord_client_secret", "secret")
    monkeypatch.setattr(settings, "discord_public_key", public_key_hex)
    return fake


def today() -> date:
    return utcnow().date()
