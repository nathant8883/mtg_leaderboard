"""Authorization tests for endpoints that modify shared data (see conftest for DB setup)"""
import pytest

from app.models.event import Event, PodAssignment, Round
from app.models.match import Match, MatchPlayer
from app.models.player import Player
from app.models.pod import Pod
from tests.conftest import auth, make_player


async def make_pod_match(admin: Player, member: Player) -> Match:
    pod = Pod(
        name="Test Pod",
        creator_id=str(admin.id),
        admin_ids=[str(admin.id)],
        member_ids=[str(admin.id), str(member.id)],
    )
    await pod.insert()
    match = Match(
        players=[
            MatchPlayer(player_id=str(admin.id), player_name=admin.name, deck_id="d1", deck_name="Deck 1", is_winner=True),
            MatchPlayer(player_id=str(member.id), player_name=member.name, deck_id="d2", deck_name="Deck 2"),
        ],
        winner_player_id=str(admin.id),
        winner_deck_id="d1",
        pod_id=str(pod.id),
    )
    await match.insert()
    return match


@pytest.mark.asyncio
async def test_delete_match_requires_auth(client):
    admin, member = await make_player("Alice"), await make_player("Bob")
    match = await make_pod_match(admin, member)

    resp = await client.delete(f"/api/matches/{match.id}")
    assert resp.status_code == 401
    assert await Match.get(match.id) is not None


@pytest.mark.asyncio
async def test_delete_match_rejects_non_admin_member(client):
    admin, member = await make_player("Alice"), await make_player("Bob")
    match = await make_pod_match(admin, member)

    resp = await client.delete(f"/api/matches/{match.id}", headers=auth(member))
    assert resp.status_code == 403
    assert await Match.get(match.id) is not None


@pytest.mark.asyncio
async def test_delete_match_allows_pod_admin(client):
    admin, member = await make_player("Alice"), await make_player("Bob")
    match = await make_pod_match(admin, member)

    resp = await client.delete(f"/api/matches/{match.id}", headers=auth(admin))
    assert resp.status_code == 204
    assert await Match.get(match.id) is None


@pytest.mark.asyncio
async def test_update_match_rejects_non_admin_and_allows_superuser(client):
    admin, member = await make_player("Alice"), await make_player("Bob")
    superuser = await make_player("Root", is_superuser=True)
    match = await make_pod_match(admin, member)

    resp = await client.put(f"/api/matches/{match.id}", json={"duration_seconds": 60}, headers=auth(member))
    assert resp.status_code == 403

    resp = await client.put(f"/api/matches/{match.id}", json={"duration_seconds": 60}, headers=auth(superuser))
    assert resp.status_code == 200
    assert (await Match.get(match.id)).duration_seconds == 60


@pytest.mark.asyncio
async def test_create_player_is_superuser_only_and_ignores_privileged_fields(client):
    regular = await make_player("Alice")
    superuser = await make_player("Root", is_superuser=True)
    body = {"name": "Mallory", "avatar": "M", "is_superuser": True}

    assert (await client.post("/api/players/", json=body)).status_code == 401
    assert (await client.post("/api/players/", json=body, headers=auth(regular))).status_code == 403

    resp = await client.post("/api/players/", json=body, headers=auth(superuser))
    assert resp.status_code == 201
    created = await Player.get(resp.json()["id"])
    assert created.name == "Mallory"
    assert created.is_superuser is False


@pytest.mark.asyncio
async def test_delete_player_is_superuser_only(client):
    victim = await make_player("Alice")
    regular = await make_player("Bob")
    superuser = await make_player("Root", is_superuser=True)

    assert (await client.delete(f"/api/players/{victim.id}")).status_code == 401
    assert (await client.delete(f"/api/players/{victim.id}", headers=auth(regular))).status_code == 403
    assert await Player.get(victim.id) is not None

    assert (await client.delete(f"/api/players/{victim.id}", headers=auth(superuser))).status_code == 204
    assert await Player.get(victim.id) is None


@pytest.mark.asyncio
async def test_event_game_state_requires_pod_seat(client):
    creator, seated, outsider = await make_player("Alice"), await make_player("Bob"), await make_player("Eve")
    event = Event(
        name="Test Event",
        pod_id="pod",
        creator_id=str(creator.id),
        player_count=4,
        round_count=1,
        status="active",
        current_round=1,
        rounds=[Round(round_number=1, pods=[PodAssignment(pod_index=0, player_ids=[str(seated.id)])])],
    )
    await event.insert()
    url = f"/api/events/{event.id}/rounds/1/pods/0/game-state"
    body = {"elapsed_seconds": 30, "player_states": {str(seated.id): {"life": 35}}}

    assert (await client.put(url, json=body)).status_code == 401
    assert (await client.put(url, json=body, headers=auth(outsider))).status_code == 403

    resp = await client.put(url, json=body, headers=auth(seated))
    assert resp.status_code == 200
    saved = await Event.get(event.id)
    assert saved.rounds[0].pods[0].live_game_state.player_states[str(seated.id)].life == 35

    assert (await client.put(url, json=body, headers=auth(creator))).status_code == 200


@pytest.mark.asyncio
async def test_v1_and_legacy_prefixes_serve_same_routes(client):
    alice = await make_player("Alice")
    assert (await client.get("/api/v1/auth/me", headers=auth(alice))).json()["id"] == str(alice.id)
    assert (await client.get("/api/auth/me", headers=auth(alice))).json()["id"] == str(alice.id)


@pytest.mark.asyncio
async def test_outdated_native_app_gets_426_but_can_read_app_config(client, monkeypatch):
    from app.config import settings
    monkeypatch.setattr(settings, "min_app_version", "1.2.0")
    alice = await make_player("Alice")
    old = {**auth(alice), "X-Platform": "ios", "X-App-Version": "1.1.9"}
    current = {**auth(alice), "X-Platform": "android", "X-App-Version": "1.2.0"}

    assert (await client.get("/api/v1/auth/me", headers=old)).status_code == 426
    assert (await client.get("/api/v1/auth/me", headers=current)).status_code == 200
    assert (await client.get("/api/v1/auth/me", headers={**auth(alice), "X-Platform": "web"})).status_code == 200
    config = await client.get("/api/v1/app-config", headers=old)
    assert config.status_code == 200
    assert config.json()["min_supported_version"] == "1.2.0"


async def make_active_event(creator: Player, seated: list[Player]) -> Event:
    event = Event(
        name="Test Event",
        pod_id="pod",
        creator_id=str(creator.id),
        player_count=4,
        round_count=1,
        status="active",
        current_round=1,
        rounds=[Round(round_number=1, pods=[PodAssignment(
            pod_index=0, player_ids=[str(p.id) for p in seated], match_status="in_progress",
        )])],
    )
    await event.insert()
    return event


@pytest.mark.asyncio
async def test_cancel_match_requires_pod_seat(client):
    creator, seated, outsider = await make_player("Alice"), await make_player("Bob"), await make_player("Eve")
    event = await make_active_event(creator, [seated])
    url = f"/api/events/{event.id}/rounds/1/pods/0/cancel-match"

    assert (await client.post(url, headers=auth(outsider))).status_code == 403
    assert (await client.post(url, headers=auth(seated))).status_code == 200


@pytest.mark.asyncio
async def test_set_deck_rejects_outsiders_and_unseated_player_ids(client):
    from app.models.player import Deck
    creator, seated, outsider = await make_player("Alice"), await make_player("Bob"), await make_player("Eve")
    event = await make_active_event(creator, [seated])
    deck = Deck(name="D", player_id=str(seated.id), commander="X")
    await deck.insert()
    url = f"/api/events/{event.id}/rounds/1/pods/0/set-deck"

    body = {"player_id": str(seated.id), "deck_id": str(deck.id)}
    assert (await client.post(url, json=body, headers=auth(outsider))).status_code == 403
    dotted = {"player_id": "x.y", "deck_id": str(deck.id)}
    assert (await client.post(url, json=dotted, headers=auth(seated))).status_code == 400
    assert (await client.post(url, json=body, headers=auth(seated))).status_code == 200


@pytest.mark.asyncio
async def test_complete_match_rejects_match_with_other_players(client):
    creator, a, b = await make_player("Alice"), await make_player("Bob"), await make_player("Cara")
    stranger = await make_player("Eve")
    event = await make_active_event(creator, [a, b])
    match = Match(
        players=[
            MatchPlayer(player_id=str(a.id), player_name="Bob", deck_id="d1", deck_name="D1", is_winner=True),
            MatchPlayer(player_id=str(stranger.id), player_name="Eve", deck_id="d2", deck_name="D2"),
        ],
        winner_player_id=str(a.id), winner_deck_id="d1",
    )
    await match.insert()
    url = f"/api/events/{event.id}/rounds/1/pods/0/complete-match"

    assert (await client.post(url, json={"match_id": str(match.id)}, headers=auth(stranger))).status_code == 403
    assert (await client.post(url, json={"match_id": str(match.id)}, headers=auth(a))).status_code == 400


@pytest.mark.asyncio
async def test_game_state_validates_payload(client):
    creator, seated = await make_player("Alice"), await make_player("Bob")
    event = await make_active_event(creator, [seated])
    url = f"/api/events/{event.id}/rounds/1/pods/0/game-state"

    bad_life = {"player_states": {str(seated.id): {"life": "lots"}}}
    assert (await client.put(url, json=bad_life, headers=auth(seated))).status_code == 422
    unseated = {"player_states": {"someone-else": {"life": 10}}}
    assert (await client.put(url, json=unseated, headers=auth(seated))).status_code == 400
    assert (await client.get(f"/api/events/{event.id}/live")).status_code == 200


@pytest.mark.asyncio
async def test_player_id_invite_cannot_be_accepted_by_other_emailless_player(client):
    admin, invitee, other = await make_player("Alice"), await make_player("Bob"), await make_player("Eve")
    pod = Pod(name="P", creator_id=str(admin.id), admin_ids=[str(admin.id)], member_ids=[str(admin.id)])
    await pod.insert()
    from app.models.pod import PodInvite
    invite = PodInvite(pod_id=str(pod.id), inviter_id=str(admin.id), invitee_player_id=str(invitee.id))
    await invite.insert()

    assert (await client.post(f"/api/pods/invites/{invite.id}/accept", headers=auth(other))).status_code == 403
    listed = (await client.get("/api/pods/invites/", headers=auth(invitee))).json()
    assert [i["id"] for i in listed] == [str(invite.id)]
    assert (await client.post(f"/api/pods/invites/{invite.id}/accept", headers=auth(invitee))).status_code == 200


@pytest.mark.asyncio
async def test_update_pod_accepts_large_image_in_body(client):
    import base64
    admin = await make_player("Alice")
    pod = Pod(name="P", creator_id=str(admin.id), admin_ids=[str(admin.id)], member_ids=[str(admin.id)])
    await pod.insert()
    image = "data:image/png;base64," + base64.b64encode(b"x" * 200_000).decode()

    resp = await client.put(f"/api/pods/{pod.id}", json={"name": "Renamed", "custom_image": image}, headers=auth(admin))
    assert resp.status_code == 200
    saved = await Pod.get(pod.id)
    assert saved.name == "Renamed" and saved.custom_image == image

    bad = await client.put(f"/api/pods/{pod.id}", json={"custom_image": "not base64!"}, headers=auth(admin))
    assert bad.status_code == 422
    legacy = await client.put(f"/api/pods/{pod.id}", params={"description": "via query"}, headers=auth(admin))
    assert legacy.status_code == 200 and (await Pod.get(pod.id)).description == "via query"
    cleared = await client.put(f"/api/pods/{pod.id}", json={"custom_image": ""}, headers=auth(admin))
    assert cleared.status_code == 200 and (await Pod.get(pod.id)).custom_image is None


@pytest.mark.asyncio
async def test_delete_pod_clears_current_pod(client):
    admin = await make_player("Alice")
    pod = Pod(name="P", creator_id=str(admin.id), admin_ids=[str(admin.id)], member_ids=[str(admin.id)])
    await pod.insert()
    await admin.set({Player.pod_ids: [str(pod.id)], Player.current_pod_id: str(pod.id)})

    assert (await client.delete(f"/api/pods/{pod.id}", headers=auth(admin))).status_code == 204
    reloaded = await Player.get(admin.id)
    assert reloaded.current_pod_id is None and reloaded.pod_ids == []


@pytest.mark.asyncio
async def test_draft_deck_registration_is_own_deck_or_organizer(client):
    creator, alice, bob = await make_player("Org"), await make_player("Alice"), await make_player("Bob")
    from app.models.event import EventPlayer
    event = Event(
        name="Draft", event_type="draft", game_mode="limited", pod_id="pod", creator_id=str(creator.id),
        player_count=4, round_count=1, status="setup",
        players=[EventPlayer(player_id=str(p.id), player_name=p.name) for p in (alice, bob)],
    )
    await event.insert()
    url = f"/api/events/{event.id}/draft-decks"
    body = {"player_id": str(alice.id), "name": "Elves", "colors": ["G"]}

    assert (await client.post(url, json=body, headers=auth(bob))).status_code == 403
    assert (await client.post(url, json=body, headers=auth(alice))).status_code == 200
    assert (await client.post(url, json=body, headers=auth(creator))).status_code == 200


@pytest.mark.asyncio
async def test_game_state_rejected_after_completion(client):
    creator, seated = await make_player("Alice"), await make_player("Bob")
    event = await make_active_event(creator, [seated])
    event.rounds[0].pods[0].match_status = "completed"
    await event.save()
    url = f"/api/events/{event.id}/rounds/1/pods/0/game-state"
    resp = await client.put(url, json={"player_states": {str(seated.id): {"life": 1}}}, headers=auth(seated))
    assert resp.status_code == 409


@pytest.mark.asyncio
async def test_busy_players_hides_other_pods_event_names(client):
    viewer, busy = await make_player("Alice"), await make_player("Bob")
    from app.models.event import EventPlayer
    await Event(
        name="Secret Cup", pod_id="other-pod", creator_id=str(busy.id), player_count=4, round_count=1,
        status="active", players=[EventPlayer(player_id=str(busy.id), player_name="Bob")],
    ).insert()
    data = (await client.get("/api/events/busy-players", headers=auth(viewer))).json()
    assert data["busy_player_ids"] == [str(busy.id)]
    assert "Secret Cup" not in data["busy_player_events"].values()


@pytest.mark.asyncio
async def test_event_creator_can_start_a_table(client):
    creator, seated = await make_player("Alice"), await make_player("Bob")
    event = await make_active_event(creator, [seated])
    event.rounds[0].pods[0].match_status = "pending"
    await event.save()
    resp = await client.post(f"/api/events/{event.id}/rounds/1/pods/0/start-match", headers=auth(creator))
    assert resp.status_code == 200
