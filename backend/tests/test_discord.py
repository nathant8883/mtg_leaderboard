"""The Pod Pal bot: signed interactions, /podpal night, RSVP buttons, linking accounts, connecting a pod,
and push targets (see conftest for DB setup)."""
import json
import time
from datetime import timedelta
from urllib.parse import parse_qs, urlparse

import httpx
import pytest
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat

from app.config import settings
from app.models.game_night import GameNight, utcnow
from app.models.player import Player
from app.models.pod import Pod
from app.models.push import PushTarget
from app.services import notify as notify_module
from tests.conftest import auth
from tests.night_helpers import create_night, install_fake_discord, make_table

pytestmark = pytest.mark.asyncio

KEY = Ed25519PrivateKey.generate()
PUBLIC_HEX = KEY.public_key().public_bytes(Encoding.Raw, PublicFormat.Raw).hex()


async def interact(client, payload: dict, sign: bool = True) -> httpx.Response:
    body = json.dumps(payload).encode()
    stamp = str(int(time.time()))
    signature = KEY.sign(stamp.encode() + body).hex() if sign else "00" * 64
    return await client.post("/api/discord/interactions", content=body, headers={
        "X-Signature-Ed25519": signature, "X-Signature-Timestamp": stamp, "Content-Type": "application/json"})


def member(user_id: str, name: str) -> dict:
    return {"member": {"user": {"id": user_id, "username": name.lower(), "global_name": name}}}


async def connected_table(monkeypatch):
    fake = install_fake_discord(monkeypatch, PUBLIC_HEX)
    t = await make_table("Camden", "Aaron", "Mark")
    await t.pod.set({Pod.discord_guild_id: "G1", Pod.discord_channel_id: "C1"})
    return fake, t


async def test_unsigned_requests_are_refused_and_ping_answers(client, monkeypatch):
    install_fake_discord(monkeypatch, PUBLIC_HEX)
    assert (await interact(client, {"type": 1}, sign=False)).status_code == 401
    r = await interact(client, {"type": 1})
    assert r.status_code == 200 and r.json() == {"type": 1}


async def test_slash_command_opens_the_form_and_submitting_it_posts_the_night(client, monkeypatch):
    fake, t = await connected_table(monkeypatch)
    base = {"guild_id": "G1", "channel_id": "C1", "token": "itok", **member("D-CAM", "Camden")}

    r = await interact(client, {**base, "type": 2, "data": {"name": "podpal", "options": [{"name": "night", "type": 1}]}})
    assert r.json()["type"] == 9 and r.json()["data"]["custom_id"] == f"night:new:{t.pod.id}"

    rows = [{"type": 1, "components": [{"type": 4, "custom_id": k, "value": v}]} for k, v in
            {"title": "commander @ Uptons", "when": "tomorrow 6pm", "length": "3h 30m",
             "where": "2012 Bradford Dr", "notes": ""}.items()]
    r = await interact(client, {**base, "type": 5, "data": {"custom_id": f"night:new:{t.pod.id}", "components": rows}})
    body = r.json()
    assert body["type"] == 4
    embed = body["data"]["embeds"][0]
    assert embed["title"] == "commander @ Uptons"
    assert [b.get("label") for b in body["data"]["components"][0]["components"]] == [
        "Going", "Maybe", "Can't", "Open in Pod Pal"]

    night = await GameNight.find_one()
    assert night.created_from == "discord" and night.host_name == "Camden" and night.host_player_id is None
    assert (night.ends_at - night.starts_at) == timedelta(minutes=210)
    assert night.location == "2012 Bradford Dr"
    assert night.discord_message_id == "ORIG1"  # read back from the interaction's reply
    assert [(x.discord_user_id, x.answer) for x in night.rsvps] == [("D-CAM", "going")]


async def test_unreadable_time_is_quoted_back(client, monkeypatch):
    _, t = await connected_table(monkeypatch)
    rows = [{"type": 1, "components": [{"type": 4, "custom_id": "when", "value": "whenever qq"}]}]
    r = await interact(client, {"guild_id": "G1", "channel_id": "C1", "token": "t", "type": 5,
                                **member("D1", "X"), "data": {"custom_id": f"night:new:{t.pod.id}", "components": rows}})
    assert r.json()["data"]["flags"] == 64 and "whenever qq" in r.json()["data"]["content"]
    assert await GameNight.find_one() is None


async def test_one_server_several_pods(client, monkeypatch):
    fake, t = await connected_table(monkeypatch)
    other = await make_table("Ann", "Bea", "Cy", pod_name="Ann's Pod")
    await other.pod.set({Pod.discord_guild_id: "G1", Pod.discord_channel_id: "C2"})
    stranger = await make_table("Zed", "Yan", "Xia", pod_name="Elsewhere")
    await stranger.pod.set({Pod.discord_guild_id: "G9", Pod.discord_channel_id: "C9"})
    command = {"type": 2, "token": "t", "guild_id": "G1", **member("D1", "Ann"),
               "data": {"name": "podpal", "options": [{"name": "night", "type": 1}]}}

    # In a pod's own channel: that pod's form
    r = await interact(client, {**command, "channel_id": "C2"})
    assert r.json()["data"]["custom_id"] == f"night:new:{other.pod.id}"

    # Anywhere else in the server: which pod?
    r = await interact(client, {**command, "channel_id": "LOBBY"})
    buttons = [b for row in r.json()["data"]["components"] for b in row["components"]]
    assert r.json()["data"]["flags"] == 64
    assert [b["label"] for b in buttons] == ["Ann's Pod", "Friday Night"]
    r = await interact(client, {"type": 3, "token": "t", "guild_id": "G1", "channel_id": "LOBBY",
                                **member("D1", "Ann"), "data": {"custom_id": buttons[0]["custom_id"]}})
    assert r.json()["type"] == 9 and r.json()["data"]["custom_id"] == f"night:new:{other.pod.id}"

    # A pod from another server can't be reached from this one
    rows = [{"type": 1, "components": [{"type": 4, "custom_id": "when", "value": "tomorrow 6pm"}]}]
    r = await interact(client, {"type": 5, "token": "t", "guild_id": "G1", "channel_id": "LOBBY", **member("D1", "Ann"),
                                "data": {"custom_id": f"night:new:{stranger.pod.id}", "components": rows}})
    assert r.json()["data"]["flags"] == 64 and await GameNight.find_one() is None

    # The night lands in the pod that was picked
    r = await interact(client, {"type": 5, "token": "t", "guild_id": "G1", "channel_id": "LOBBY", **member("D1", "Ann"),
                                "data": {"custom_id": f"night:new:{other.pod.id}", "components": rows}})
    assert r.json()["type"] == 4
    assert (await GameNight.find_one()).pod_id == str(other.pod.id)


async def test_server_without_a_pod_is_told(client, monkeypatch):
    install_fake_discord(monkeypatch, PUBLIC_HEX)
    r = await interact(client, {"guild_id": "NOPE", "channel_id": "X", "token": "t", "type": 2,
                                **member("D1", "X"), "data": {"name": "podpal", "options": [{"name": "night"}]}})
    assert r.json()["data"]["flags"] == 64


async def test_button_rsvp_updates_the_card_and_offers_a_link_until_linked(client, monkeypatch):
    fake, t = await connected_table(monkeypatch)
    await t[1].set({Player.discord_id: "D-AARON"})
    night = await create_night(client, t[0], t.pod, utcnow() + timedelta(days=1))

    def click(user_id, name, answer):
        return interact(client, {"type": 3, "guild_id": "G1", "channel_id": "C1", "token": "tok",
                                 **member(user_id, name), "message": {"id": "M1", "channel_id": "C1"},
                                 "data": {"custom_id": f"rsvp:{night['id']}:{answer}"}})

    r = await click("D-AARON", "Aaron", "going")
    assert r.json()["type"] == 7
    going = next(f for f in r.json()["data"]["embeds"][0]["fields"] if f["name"].startswith("Going"))
    assert going["name"] == "Going (2)" and "<@D-AARON>" in going["value"]
    assert fake.sent("POST", "/webhooks/") == []  # linked: no link prompt

    await click("D-MARK", "Mark", "maybe")
    await click("D-MARK", "Mark", "going")
    prompts = fake.sent("POST", "/webhooks/APP1/tok")
    assert len(prompts) == 2 and all(p[2]["flags"] == 64 for p in prompts)

    stored = await GameNight.get(night["id"])
    answers = {(r.player_id, r.discord_user_id): r.answer for r in stored.rsvps}
    assert answers[(str(t[1].id), "D-AARON")] == "going"
    assert answers[(None, "D-MARK")] == "going"


async def test_linking_claims_discord_answers(client, monkeypatch):
    fake, t = await connected_table(monkeypatch)
    night = await create_night(client, t[0], t.pod, utcnow() + timedelta(days=1))
    await client.put(f"/api/game-nights/{night['id']}/rsvp", json={"answer": "no"}, headers=auth(t[2]))
    await interact(client, {"type": 3, "guild_id": "G1", "channel_id": "C1", "token": "tok", **member("D-MARK", "Mark"),
                            "message": {"id": "M1"}, "data": {"custom_id": f"rsvp:{night['id']}:going"}})
    link_url = fake.sent("POST", "/webhooks/APP1/tok")[0][2]["components"][0]["components"][0]["url"]
    token = parse_qs(urlparse(link_url).query)["t"][0]

    r = await client.get("/api/discord/link", params={"t": token}, headers=auth(t[2]))
    assert r.json() == {"discord_username": "mark"}
    r = await client.post("/api/discord/link", json={"token": token}, headers=auth(t[2]))
    assert r.status_code == 200
    assert (await Player.get(t[2].id)).discord_id == "D-MARK"

    stored = await GameNight.get(night["id"])
    marks = [x for x in stored.rsvps if x.player_id == str(t[2].id) or x.discord_user_id == "D-MARK"]
    assert len(marks) == 1 and marks[0].answer == "going" and marks[0].display_name == "Mark"
    me = (await client.get("/api/auth/me", headers=auth(t[2]))).json()
    assert me["discord_username"] == "mark"

    assert (await client.post("/api/discord/link", json={"token": "forged"}, headers=auth(t[2]))).status_code == 400


async def test_linking_from_settings(client, monkeypatch):
    fake, t = await connected_table(monkeypatch)
    mark = auth(t[2])

    async def through_discord(return_to: str, **answer) -> str:
        r = await client.get("/api/discord/link/url", params={"return_to": return_to}, headers=mark)
        query = parse_qs(urlparse(r.json()["url"]).query)
        assert query["scope"] == ["identify"]
        r = await client.get("/api/discord/connect/callback", params={"state": query["state"][0], **answer})
        assert r.status_code == 307
        return r.headers["location"]

    assert (await through_discord("web", error="access_denied")).endswith("/me/settings?discord=cancelled")
    assert (await through_discord("app", code="abc")).startswith("podpal://me/settings?discord=")
    back = await through_discord("web", code="abc")
    assert "/me/settings?discord=" in back
    assert (await Player.get(t[2].id)).discord_id is None  # nothing is linked until the signed-in player's app says so

    token = parse_qs(urlparse(back).query)["discord"][0]
    # Only the player who asked can use what came back
    assert (await client.post("/api/discord/link", json={"token": token}, headers=auth(t[1]))).status_code == 400
    r = await client.post("/api/discord/link", json={"token": token}, headers=mark)
    assert r.json() == {"discord_username": "mark"}
    assert (await Player.get(t[2].id)).discord_id == "D-MARK"


async def test_no_link_url_without_a_discord_application(client, monkeypatch):
    install_fake_discord(monkeypatch, PUBLIC_HEX)
    monkeypatch.setattr(settings, "discord_application_id", "")
    t = await make_table("Camden", "Aaron", "Mark")
    r = await client.get("/api/discord/link/url", headers=auth(t[0]))
    assert r.json() == {"url": None}


async def test_admin_connects_a_pod_and_picks_a_channel(client, monkeypatch):
    install_fake_discord(monkeypatch, PUBLIC_HEX)
    t = await make_table("Camden", "Aaron", "Mark")
    pod_id = str(t.pod.id)
    assert (await client.get(f"/api/discord/pods/{pod_id}/connect-url", headers=auth(t[1]))).status_code == 403

    assert (await client.get(f"/api/discord/pods/{pod_id}/connect-url", params={"timezone": "Mars/Base"},
                             headers=auth(t[0]))).status_code == 400
    url = (await client.get(f"/api/discord/pods/{pod_id}/connect-url", params={"timezone": "America/Denver"},
                            headers=auth(t[0]))).json()["url"]
    state = parse_qs(urlparse(url).query)["state"][0]
    r = await client.get("/api/discord/connect/callback", params={"state": state, "code": "abc", "guild_id": "G1"})
    assert r.status_code == 307 and r.headers["location"].endswith(f"/pod?discord=connected&pod={pod_id}")

    assert (await Pod.get(t.pod.id)).timezone == "America/Denver"
    status = (await client.get(f"/api/discord/pods/{pod_id}", headers=auth(t[1]))).json()
    assert status["connected"] and status["guild_name"] == "The Uptons" and status["channel_id"] is None

    channels = (await client.get(f"/api/discord/pods/{pod_id}/channels", headers=auth(t[0]))).json()
    assert [c["name"] for c in channels] == ["general", "game-nights"]
    r = await client.put(f"/api/discord/pods/{pod_id}/channel", json={"channel_id": "C2"}, headers=auth(t[0]))
    assert r.json()["channel_name"] == "game-nights"
    assert (await client.put(f"/api/discord/pods/{pod_id}/channel", json={"channel_id": "V1"},
                             headers=auth(t[0]))).status_code == 400

    r = await client.delete(f"/api/discord/pods/{pod_id}", headers=auth(t[0]))
    assert r.json()["connected"] is False


async def test_push_targets_and_dead_devices(client, monkeypatch):
    t = await make_table("Camden", "Aaron", "Mark")
    for token in ("ExponentPushToken[a]", "ExponentPushToken[b]"):
        r = await client.post("/api/push/targets", json={"kind": "expo", "token": token}, headers=auth(t[1]))
        assert r.status_code == 200
    # The same device signing in as someone else moves to them
    await client.post("/api/push/targets", json={"kind": "expo", "token": "ExponentPushToken[b]"}, headers=auth(t[2]))
    assert await PushTarget.find(PushTarget.player_id == str(t[1].id)).count() == 1

    sent = []

    def expo(request: httpx.Request) -> httpx.Response:
        messages = json.loads(request.content)
        sent.extend(messages)
        return httpx.Response(200, json={"data": [
            {"status": "error", "details": {"error": "DeviceNotRegistered"}} if m["to"].endswith("[a]")
            else {"status": "ok"} for m in messages]})

    monkeypatch.setattr(notify_module, "expo_transport", httpx.MockTransport(expo))
    await create_night(client, t[0], t.pod, utcnow() + timedelta(days=1))
    assert {m["to"] for m in sent} == {"ExponentPushToken[a]", "ExponentPushToken[b]"}
    assert all(m["data"]["url"].startswith("/events/nights/") for m in sent)
    assert await PushTarget.find_one(PushTarget.token == "ExponentPushToken[a]") is None

    await client.post("/api/push/targets/remove", json={"kind": "expo", "token": "ExponentPushToken[b]"},
                      headers=auth(t[2]))
    assert await PushTarget.count() == 0
