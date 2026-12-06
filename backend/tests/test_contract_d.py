"""Contract tests for the events and pods routers under strict response models.

Runs a pod invite flow and full tournament/draft event lifecycles through the API.
Undeclared response fields fail validation (STRICT_RESPONSE_MODELS=1, see conftest).
"""
from datetime import date

import pytest

from app.models.player import Deck, Player
from app.services.scryfall import scryfall_service
from tests.conftest import auth, make_player

API = "/api/v1"

SETS = [
    {"code": "mkm", "name": "Murders at Karlov Manor", "icon_svg_uri": "https://svgs.example/mkm.svg",
     "released_at": "2024-02-09"},
    {"code": "mh3", "name": "Modern Horizons 3", "icon_svg_uri": "https://svgs.example/mh3.svg", "released_at": ""},
]


@pytest.fixture
def fake_scryfall(monkeypatch):
    async def search_sets(query: str, limit: int = 15):
        return [s for s in SETS if query.lower() in s["name"].lower()]

    async def get_set_by_code(code: str):
        s = next((s for s in SETS if s["code"] == code.lower()), None)
        return {k: s[k] for k in ("code", "name", "icon_svg_uri")} if s else None

    monkeypatch.setattr(scryfall_service, "search_sets", search_sets)
    monkeypatch.setattr(scryfall_service, "get_set_by_code", get_set_by_code)


async def make_member(name: str) -> Player:
    player = await make_player(name)
    await player.set({Player.email: f"{name.lower()}@example.com"})
    return player


async def make_deck(player: Player, name: str, colors: list[str]) -> Deck:
    deck = Deck(name=name, player_id=str(player.id), commander=f"{name} Commander",
                commander_image_url=f"https://img.example/{name}.jpg", colors=colors)
    await deck.insert()
    return deck


def ok(resp, code: int = 200):
    assert resp.status_code == code, (resp.status_code, resp.text)
    return resp.json() if code != 204 else None


async def setup_pod(client):
    """Alice creates a pod and brings in Bob, Cara and Dan through invites. Returns (pod_id, players)."""
    alice, bob, cara, dan = [await make_member(n) for n in ("Alice", "Bob", "Cara", "Dan")]

    pod = ok(await client.post(f"{API}/pods/", params={"name": "Friday Night", "description": "weekly"},
                               headers=auth(alice)), 201)
    assert pod["name"] == "Friday Night" and pod["member_ids"] == [str(alice.id)]
    assert pod["custom_image"] is None
    pod_id = pod["id"]

    # Invite by player id (Bob), by email (Cara), and one declined then re-sent (Dan)
    inv = ok(await client.post(f"{API}/pods/{pod_id}/invite", params={"invitee_player_id": str(bob.id)},
                               headers=auth(alice)), 201)
    assert inv["status"] == "pending" and inv["invitee_player_id"] == str(bob.id) and inv["invitee_email"] is None
    inv = ok(await client.post(f"{API}/pods/{pod_id}/invite", params={"invitee_email": "cara@example.com"},
                               headers=auth(alice)), 201)
    assert inv["invitee_email"] == "cara@example.com" and inv["invitee_player_id"] == str(cara.id)
    ok(await client.post(f"{API}/pods/{pod_id}/invite", params={"invitee_email": "dan@example.com"},
                         headers=auth(alice)), 201)

    for player in (bob, cara):
        pending = ok(await client.get(f"{API}/pods/invites/", headers=auth(player)))
        assert len(pending) == 1
        assert pending[0]["pod_name"] == "Friday Night" and pending[0]["inviter_name"] == "Alice"
        accepted = ok(await client.post(f"{API}/pods/invites/{pending[0]['id']}/accept", headers=auth(player)))
        assert accepted["pod_id"] == pod_id and accepted["pod_name"] == "Friday Night"

    pending = ok(await client.get(f"{API}/pods/invites/", headers=auth(dan)))
    declined = ok(await client.post(f"{API}/pods/invites/{pending[0]['id']}/decline", headers=auth(dan)))
    assert declined == {"message": "Invite declined"}
    assert ok(await client.get(f"{API}/pods/invites/", headers=auth(dan))) == []
    ok(await client.post(f"{API}/pods/{pod_id}/invite", params={"invitee_player_id": str(dan.id)},
                         headers=auth(alice)), 201)
    pending = ok(await client.get(f"{API}/pods/invites/", headers=auth(dan)))
    ok(await client.post(f"{API}/pods/invites/{pending[0]['id']}/accept", headers=auth(dan)))

    return pod_id, [alice, bob, cara, dan]


@pytest.mark.asyncio
async def test_pod_membership_flow(client):
    pod_id, (alice, bob, cara, dan) = await setup_pod(client)

    pods = ok(await client.get(f"{API}/pods/", headers=auth(bob)))
    assert len(pods) == 1
    assert pods[0]["member_count"] == 4 and pods[0]["is_admin"] is False and pods[0]["is_creator"] is False

    detail = ok(await client.get(f"{API}/pods/{pod_id}", headers=auth(cara)))
    assert detail["member_count"] == 4 and detail["admin_ids"] == [str(alice.id)]
    assert "custom_image" not in detail

    updated = ok(await client.put(f"{API}/pods/{pod_id}", params={"name": "Saturday Night", "description": ""},
                                  headers=auth(alice)))
    assert updated["name"] == "Saturday Night"

    members = ok(await client.get(f"{API}/pods/{pod_id}/members", headers=auth(dan)))
    assert {m["player_name"] for m in members} == {"Alice", "Bob", "Cara", "Dan"}
    assert next(m for m in members if m["player_name"] == "Alice")["is_creator"] is True

    path = f"{API}/pods/{pod_id}/members/{bob.id}"
    assert ok(await client.post(f"{path}/promote", headers=auth(alice)))["message"]
    assert ok(await client.post(f"{path}/demote", headers=auth(alice)))["message"]
    assert ok(await client.delete(path, headers=auth(alice))) == {"message": "Member removed successfully"}
    assert ok(await client.post(f"{API}/pods/{pod_id}/leave", headers=auth(cara))) == {"message": "Successfully left pod"}
    assert ok(await client.get(f"{API}/pods/{pod_id}", headers=auth(alice)))["member_count"] == 2

    # Bob comes back with the pod's invite code
    code = ok(await client.get(f"{API}/pods/{pod_id}/invite-code", headers=auth(alice)))
    assert set(code) == {"invite_code"}
    joined = ok(await client.post(f"{API}/pods/join", json={"code": code["invite_code"]}, headers=auth(bob)))
    assert joined == {"message": "Joined pod successfully", "pod_id": pod_id, "pod_name": "Saturday Night"}
    assert ok(await client.get(f"{API}/pods/{pod_id}", headers=auth(bob)))["member_count"] == 3

    solo = ok(await client.post(f"{API}/pods/", params={"name": "Solo"}, headers=auth(dan)), 201)
    ok(await client.delete(f"{API}/pods/{solo['id']}", headers=auth(dan)), 204)


async def record_match(client, host: Player, seats: list[tuple[Player, Deck]]) -> str:
    """Record a match through the matches API; first seat wins, seat order is placement"""
    body = {
        "player_deck_pairs": [{"player_id": str(p.id), "deck_id": str(d.id)} for p, d in seats],
        "winner_player_id": str(seats[0][0].id),
        "winner_deck_id": str(seats[0][1].id),
        "match_date": date.today().isoformat(),
        "elimination_orders": {str(p.id): i + 1 for i, (p, _) in enumerate(seats)},
    }
    return ok(await client.post(f"{API}/matches/", json=body, headers=auth(host)), 201)["id"]


@pytest.mark.asyncio
async def test_tournament_lifecycle(client):
    pod_id, players = await setup_pod(client)
    alice = players[0]
    by_id = {str(p.id): p for p in players}
    decks = {str(p.id): await make_deck(p, f"{p.name} Deck", ["G"]) for p in players}
    player_ids = list(by_id)

    busy = ok(await client.get(f"{API}/events/busy-players", headers=auth(alice)))
    assert busy == {"busy_player_ids": [], "busy_player_events": {}, "organizer_active_event": None}

    event = ok(await client.post(f"{API}/events/", headers=auth(alice), json={
        "name": "Fall Cup", "pod_id": pod_id, "player_ids": player_ids, "round_count": 2,
        "event_date": "2026-10-18",
    }), 201)
    assert event["status"] == "setup" and event["current_round"] == 0
    assert event["event_type"] == "tournament" and event["game_mode"] is None
    assert [r["status"] for r in event["rounds"]] == ["pending", "pending"]
    assert event["event_date"] == "2026-10-18" and event["completed_at"] is None
    ev = f"{API}/events/{event['id']}"

    assert ok(await client.get(ev, headers=auth(players[1])))["name"] == "Fall Cup"
    assert [e["id"] for e in ok(await client.get(f"{API}/events/pod/{pod_id}", headers=auth(alice)))] == [event["id"]]

    event = ok(await client.post(f"{ev}/start", headers=auth(alice)))
    assert event["status"] == "active" and event["current_round"] == 1
    assert event["rounds"][0]["status"] == "in_progress"
    assert event["rounds"][0]["pods"][0]["match_status"] == "pending"

    busy = ok(await client.get(f"{API}/events/busy-players", headers=auth(alice)))
    assert sorted(busy["busy_player_ids"]) == sorted(player_ids)
    assert busy["organizer_active_event"] == {"event_id": event["id"], "event_name": "Fall Cup", "status": "active"}

    for round_num in (1, 2):
        pod = event["rounds"][round_num - 1]["pods"][0]
        seats = [(by_id[pid], decks[pid]) for pid in pod["player_ids"]]
        pod_path = f"{ev}/rounds/{round_num}/pods/0"
        host = seats[0][0]

        for p, d in seats:
            res = ok(await client.post(f"{pod_path}/set-deck", headers=auth(host),
                                       json={"player_id": str(p.id), "deck_id": str(d.id)}))
            assert res == {"status": "ok", "player_id": str(p.id), "deck_name": d.name}

        started = ok(await client.post(f"{pod_path}/start-match", headers=auth(host)))
        assert started == {"event_id": event["id"], "event_round": round_num, "pod_index": 0,
                           "player_ids": pod["player_ids"]}

        if round_num == 1:
            # Live state sync, visible on the public TV page, then a cancel and restart
            states = {str(p.id): {"life": 31, "eliminated": False} for p, _ in seats}
            states[str(seats[-1][0].id)] = {"life": 0, "eliminated": True, "elimination_type": "kill",
                                             "eliminated_by_player_id": str(host.id)}
            res = ok(await client.put(f"{pod_path}/game-state", headers=auth(host),
                                      json={"elapsed_seconds": 600, "player_states": states}))
            assert res == {"status": "ok"}

            live = ok(await client.get(f"{ev}/live"))
            live_pod = live["rounds"][0]["pods"][0]
            assert live_pod["match_status"] == "in_progress"
            assert live_pod["live_game_state"]["elapsed_seconds"] == 600
            assert live_pod["live_game_state"]["player_states"][str(seats[-1][0].id)]["elimination_type"] == "kill"
            assert live_pod["player_decks"][str(host.id)]["deck_name"] == decks[str(host.id)].name

            assert ok(await client.post(f"{pod_path}/cancel-match", headers=auth(host))) == \
                {"status": "cancelled", "pod_index": 0}
            ok(await client.post(f"{pod_path}/start-match", headers=auth(host)))

        match_id = await record_match(client, host, seats)
        event = ok(await client.post(f"{pod_path}/complete-match", headers=auth(host),
                                     json={"match_id": match_id}))
        rnd = event["rounds"][round_num - 1]
        assert rnd["status"] == "completed"
        assert rnd["pods"][0]["match_status"] == "completed" and rnd["pods"][0]["match_id"] == match_id
        assert rnd["pods"][0]["live_game_state"] is None
        assert sorted(r["total"] for r in rnd["results"]) == [1, 2, 3, 4]

        if round_num == 1:
            event = ok(await client.post(f"{ev}/advance-round", headers=auth(alice)))
            assert event["current_round"] == 2 and event["rounds"][1]["status"] == "in_progress"

    event = ok(await client.post(f"{ev}/complete", headers=auth(alice)))
    assert event["status"] == "completed" and event["completed_at"] is not None
    winner = max(event["standings"], key=lambda s: s["total_points"])
    assert winner["total_points"] == 8 and winner["wins"] == 2 and winner["round_points"] == [4, 4]

    # A second event that gets cancelled, then deleted
    other = ok(await client.post(f"{API}/events/", headers=auth(alice), json={
        "name": "Rainout", "pod_id": pod_id, "player_ids": player_ids, "round_count": 1,
    }), 201)
    ok(await client.post(f"{API}/events/{other['id']}/start", headers=auth(alice)))
    cancelled = ok(await client.post(f"{API}/events/{other['id']}/cancel", headers=auth(alice)))
    assert cancelled["status"] == "cancelled" and cancelled["completed_at"] is not None
    ok(await client.delete(f"{API}/events/{other['id']}", headers=auth(alice)), 204)
    assert len(ok(await client.get(f"{API}/events/pod/{pod_id}", headers=auth(alice)))) == 1


@pytest.mark.asyncio
async def test_draft_lifecycle(client, fake_scryfall):
    pod_id, players = await setup_pod(client)
    alice = players[0]
    by_id = {str(p.id): p for p in players}
    decks = {str(p.id): await make_deck(p, f"{p.name} Deck", ["U"]) for p in players}

    found = ok(await client.get(f"{API}/events/sets/search", params={"q": "karlov"}, headers=auth(alice)))
    assert found == [SETS[0]]

    event = ok(await client.post(f"{API}/events/", headers=auth(alice), json={
        "name": "Cube Night", "pod_id": pod_id, "player_ids": list(by_id), "round_count": 1,
        "event_type": "draft", "game_mode": "limited", "set_codes": ["MKM", "MH3"],
    }), 201)
    assert event["event_type"] == "draft" and event["game_mode"] == "limited"
    assert [s["code"] for s in event["sets"]] == ["mkm", "mh3"]
    ev = f"{API}/events/{event['id']}"

    for p in players:
        event = ok(await client.post(f"{ev}/draft-decks", headers=auth(p), json={
            "player_id": str(p.id), "name": f"{p.name} Draft", "colors": ["U", "R"],
        }))
    assert len(event["draft_decks"]) == 4
    assert event["draft_decks"][0]["commander"] is None and event["draft_decks"][0]["colors"] == ["U", "R"]

    event = ok(await client.post(f"{ev}/start", headers=auth(alice)))
    pods = event["rounds"][0]["pods"]
    assert len(pods) == 2 and all(len(p["player_ids"]) == 2 for p in pods)

    for pod in pods:
        seats = [(by_id[pid], decks[pid]) for pid in pod["player_ids"]]
        pod_path = f"{ev}/rounds/1/pods/{pod['pod_index']}"
        ok(await client.post(f"{pod_path}/start-match", headers=auth(seats[0][0])))
        match_id = await record_match(client, seats[0][0], seats)
        event = ok(await client.post(f"{pod_path}/complete-match", headers=auth(seats[0][0]),
                                     json={"match_id": match_id}))
        # complete-match fills player_decks from the match when set-deck wasn't used
        assert event["rounds"][0]["pods"][pod["pod_index"]]["player_decks"][str(seats[1][0].id)] == \
            {"deck_name": seats[1][1].name, "commander_image_url": "", "colors": []}

    assert event["rounds"][0]["status"] == "completed"
    event = ok(await client.post(f"{ev}/complete", headers=auth(alice)))
    assert event["status"] == "completed"
    assert sorted(s["total_points"] for s in event["standings"]) == [0, 0, 1, 1]
    assert ok(await client.get(f"{ev}/live"))["status"] == "completed"
