"""Self-service account deletion and data export (App Store / Play Store requirements)"""
from datetime import datetime

from beanie import PydanticObjectId

from app.models.analytics import EloHistoryEntry, PlayerEloRating
from app.models.event import Event
from app.models.game_night import GameNight
from app.models.match import Match
from app.models.player import Deck, Player
from app.models.pod import Pod, PodInvite
from app.models.push import PushTarget
from app.models.season import SeasonAward
from app.services.tokens import revoke_all_for_player

DELETED_PLAYER_NAME = "Former player"


async def delete_account(player: Player) -> None:
    """Scrub a player's personal data while keeping pod history consistent.

    The player document stays (matches, ELO and awards reference its ID) but
    loses every identifying field, and name snapshots elsewhere are replaced.
    Pods the player administered keep an admin: if they were the last one,
    the next member is promoted.
    """
    player_id = str(player.id)

    for pod in await Pod.find({"member_ids": player_id}).to_list():
        member_ids = [m for m in pod.member_ids if m != player_id]
        admin_ids = [a for a in pod.admin_ids if a != player_id]
        if not admin_ids and member_ids:
            admin_ids = [member_ids[0]]
        update = {Pod.member_ids: member_ids, Pod.admin_ids: admin_ids}
        if pod.creator_id == player_id and admin_ids:
            update[Pod.creator_id] = admin_ids[0]
        await pod.set(update)

    await PodInvite.find(
        {"$or": [{"invitee_player_id": player_id}, {"inviter_id": player_id}], "status": "pending"}
    ).delete()
    if player.email:
        await PodInvite.find({"invitee_email": player.email, "status": "pending"}).delete()

    await Match.get_settings().pymongo_collection.update_many(
        {"players.player_id": player_id},
        {"$set": {"players.$[p].player_name": DELETED_PLAYER_NAME}},
        array_filters=[{"p.player_id": player_id}],
    )
    events = Event.get_settings().pymongo_collection
    await events.update_many(
        {"players.player_id": player_id},
        {"$set": {"players.$[p].player_name": DELETED_PLAYER_NAME}},
        array_filters=[{"p.player_id": player_id}],
    )
    await events.update_many(
        {"standings.player_id": player_id},
        {"$set": {"standings.$[s].player_name": DELETED_PLAYER_NAME}},
        array_filters=[{"s.player_id": player_id}],
    )
    await SeasonAward.find({"player_id": player_id}).update({"$set": {
        "player_name": DELETED_PLAYER_NAME,
        "player_picture": None,
        "player_custom_avatar": None,
    }})

    await GameNight.get_settings().pymongo_collection.update_many(
        {"rsvps.player_id": player_id},
        {"$set": {"rsvps.$[r].display_name": DELETED_PLAYER_NAME, "rsvps.$[r].discord_user_id": None}},
        array_filters=[{"r.player_id": player_id}],
    )
    await PushTarget.find(PushTarget.player_id == player_id).delete()

    await revoke_all_for_player(player_id)

    await player.set({
        Player.name: DELETED_PLAYER_NAME,
        Player.avatar: "?",
        Player.email: None,
        Player.google_id: None,
        Player.apple_id: None,
        Player.discord_id: None,
        Player.discord_username: None,
        Player.picture: None,
        Player.custom_avatar: None,
        Player.kill_messages: [],
        Player.is_superuser: False,
        Player.pod_ids: [],
        Player.current_pod_id: None,
        Player.deleted_at: datetime.utcnow(),
    })


def _dump(doc) -> dict:
    data = doc.model_dump(mode="json")
    data["id"] = str(doc.id)
    return data


async def export_account(player: Player) -> dict:
    """Everything stored about the player, as JSON"""
    player_id = str(player.id)
    profile = _dump(player)
    profile.pop("revision_id", None)

    pods = await Pod.find({"member_ids": player_id}).to_list()
    deck_ids = [PydanticObjectId(d) for d in player.deck_ids if PydanticObjectId.is_valid(d)]
    decks = await Deck.find({"$or": [{"player_id": player_id}, {"_id": {"$in": deck_ids}}]}).to_list()

    return {
        "exported_at": datetime.utcnow().isoformat() + "Z",
        "profile": profile,
        "pods": [{"id": str(p.id), "name": p.name, "is_admin": player_id in p.admin_ids} for p in pods],
        "decks": [_dump(d) for d in decks],
        "matches": [_dump(m) for m in await Match.find({"players.player_id": player_id}).to_list()],
        "elo_ratings": [_dump(r) for r in await PlayerEloRating.find({"player_id": player_id}).to_list()],
        "elo_history": [_dump(h) for h in await EloHistoryEntry.find({"player_id": player_id}).to_list()],
        "season_awards": [_dump(a) for a in await SeasonAward.find({"player_id": player_id}).to_list()],
        "events": [
            {"id": str(e.id), "name": e.name, "event_date": e.event_date.isoformat(), "status": e.status}
            for e in await Event.find({"players.player_id": player_id}).to_list()
        ],
    }
