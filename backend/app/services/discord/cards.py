"""What the bot posts: the night card (with RSVP buttons), the reminder and the wrap-up. Pure."""
from datetime import datetime, timezone
from typing import Optional

from app.config import settings
from app.models.game_night import GameNight

ACCENT = 0xFF7A3D
GREY = 0x5C5F66

ANSWER_LABELS = {"going": "Going", "maybe": "Maybe", "no": "Can't"}
BUTTON_STYLES = {"going": 3, "maybe": 2, "no": 4}  # green, grey, red


def night_url(night: GameNight) -> str:
    return f"{settings.frontend_url.rstrip('/')}/events/nights/{night.id}"


def unix(dt: datetime) -> int:
    return int(dt.replace(tzinfo=timezone.utc).timestamp())


def length_label(night: GameNight) -> str:
    minutes = round((night.ends_at - night.starts_at).total_seconds() / 60)
    hours, mins = divmod(minutes, 60)
    parts = []
    if hours:
        parts.append(f"{hours} hour{'s' if hours != 1 else ''}")
    if mins:
        parts.append(f"{mins} minute{'s' if mins != 1 else ''}")
    return ", ".join(parts) or "0 minutes"


def duration_label(seconds: int) -> str:
    minutes = round(seconds / 60)
    hours, mins = divmod(minutes, 60)
    return f"{hours}h {mins:02d}m" if hours else f"{mins}m"


def person(display_name: str, discord_user_id: Optional[str]) -> str:
    return f"<@{discord_user_id}>" if discord_user_id else display_name


def rsvp_lines(night: GameNight, discord_ids: dict[str, str], answer: str) -> list[str]:
    return [
        person(r.display_name, r.discord_user_id or (discord_ids.get(r.player_id) if r.player_id else None))
        for r in night.rsvps if r.answer == answer
    ]


def night_card(night: GameNight, discord_ids: dict[str, str], game_count: int = 0,
               now: Optional[datetime] = None) -> dict:
    """discord_ids maps player id -> Discord user id for linked players (so they show as mentions)."""
    status = night.status(now)
    start = unix(night.starts_at)
    fields = [
        {"name": "Time", "value": f"<t:{start}:F> · <t:{start}:R>", "inline": False},
        {"name": "Length", "value": length_label(night), "inline": True},
    ]
    if night.location:
        fields.append({"name": "Where", "value": night.location, "inline": True})
    host_discord = discord_ids.get(night.host_player_id) if night.host_player_id else None
    host_name = night.host_name
    if night.host_player_id and not host_name:
        host_name = next((r.display_name for r in night.rsvps if r.player_id == night.host_player_id), None)
    if host_discord or host_name:
        fields.append({"name": "Host", "value": person(host_name or "", host_discord), "inline": True})
    for answer in ("going", "maybe", "no"):
        people = rsvp_lines(night, discord_ids, answer)
        if people or answer == "going":
            fields.append({
                "name": f"{ANSWER_LABELS[answer]} ({len(people)})",
                "value": "\n".join(people) or "—",
                "inline": answer != "going",
            })
    if game_count and status in ("live", "over", "wrapped"):
        fields.append({"name": "Games", "value": str(game_count), "inline": True})

    title = night.title if status != "cancelled" else f"~~{night.title}~~ · Cancelled"
    embed = {
        "title": title,
        "url": night_url(night),
        "color": GREY if status == "cancelled" else ACCENT,
        "fields": fields,
    }
    if night.notes:
        embed["description"] = night.notes

    buttons = []
    if status in ("upcoming", "live"):
        buttons = [
            {"type": 2, "style": BUTTON_STYLES[a], "label": ANSWER_LABELS[a], "custom_id": f"rsvp:{night.id}:{a}"}
            for a in ("going", "maybe", "no")
        ]
    buttons.append({"type": 2, "style": 5, "label": "Open in Pod Pal", "url": night_url(night)})
    return {
        "embeds": [embed],
        "components": [{"type": 1, "components": buttons}],
        "allowed_mentions": {"parse": []},
    }


def reminder(night: GameNight, discord_ids: dict[str, str], guild_id: Optional[str]) -> dict:
    pings = [p for a in ("going", "maybe") for p in rsvp_lines(night, discord_ids, a) if p.startswith("<@")]
    start = unix(night.starts_at)
    line = f"**{night.title}** starts <t:{start}:R>"
    if night.location:
        line += f" · {night.location}"
    if guild_id and night.discord_channel_id and night.discord_message_id:
        line += f"\nhttps://discord.com/channels/{guild_id}/{night.discord_channel_id}/{night.discord_message_id}"
    if pings:
        line += "\n" + " ".join(pings)
    return {"content": line, "allowed_mentions": {"parse": ["users"]}}


def wrapup_card(night: GameNight, wrapup: dict, discord_ids: dict[str, str]) -> dict:
    lines = [f"**{wrapup['games']} game{'s' if wrapup['games'] != 1 else ''}** · "
             f"{duration_label(wrapup['table_seconds'])} at the table"]
    fields = []
    if wrapup["mvp"]:
        mvp = wrapup["mvp"]
        fields.append({"name": "MVP", "inline": True,
                       "value": f"{person(mvp['player_name'], discord_ids.get(mvp['player_id']))}\n"
                                f"{mvp['wins']} of {mvp['games']} won"})
    if wrapup["most_knockouts"]:
        ko = wrapup["most_knockouts"]
        fields.append({"name": "Most knockouts", "inline": True,
                       "value": f"{person(ko['player_name'], discord_ids.get(ko['player_id']))}\n{ko['count']} knockouts"})
    if wrapup["fastest_win"]:
        fw = wrapup["fastest_win"]
        fields.append({"name": "Fastest win", "inline": True,
                       "value": f"{fw['player_name']} · {fw['deck_name']}\n{duration_label(fw['seconds'])}"})
    if wrapup["longest_game"]:
        fields.append({"name": "Longest game", "inline": True,
                       "value": duration_label(wrapup["longest_game"]["seconds"])})

    table = []
    for p in wrapup["players"]:
        row = f"{p['player_name']} — {p['wins']}/{p['games']} won"
        if p["knockouts"]:
            row += f" · {p['knockouts']} KO"
        if p["elo_change"] is not None:
            row += f" · {p['elo_change']:+.0f} Elo"
        table.append(row)
    if table:
        fields.append({"name": "Players", "value": "\n".join(table), "inline": False})

    extras = []
    if wrapup["went_first_games"]:
        extras.append(f"Went first and won: {wrapup['went_first_wins']} of {wrapup['went_first_games']}")
    if wrapup["scoops"]:
        extras.append(f"Scoops: {wrapup['scoops']}")
    if wrapup["alt_wins"]:
        extras.append(f"Alt wins: {wrapup['alt_wins']}")
    if extras:
        lines.append(" · ".join(extras))

    return {
        "embeds": [{
            "title": f"{night.title} · Wrap-up",
            "url": night_url(night),
            "color": ACCENT,
            "description": "\n".join(lines),
            "fields": fields,
        }],
        "components": [{"type": 1, "components": [
            {"type": 2, "style": 5, "label": "Open in Pod Pal", "url": night_url(night)}]}],
        "allowed_mentions": {"parse": []},
    }


def link_prompt(link_url: str) -> dict:
    return {
        "content": "Link Discord to Pod Pal",
        "flags": 64,  # only the person who clicked sees it
        "components": [{"type": 1, "components": [
            {"type": 2, "style": 5, "label": "Link Pod Pal", "url": link_url}]}],
    }
