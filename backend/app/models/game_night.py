"""Game night: a scheduled evening of games for a pod (not a tournament).

Games saved during the night's window attach to it (Match.game_night_id), people RSVP from
the app or the pod's Discord channel, and once it is over it carries a wrap-up.
"""
from datetime import datetime, timezone
from typing import Any, Literal, Optional

from beanie import Document
from pydantic import BaseModel, Field, field_validator
from pymongo import IndexModel

RsvpAnswer = Literal["going", "maybe", "no"]
NightStatus = Literal["upcoming", "live", "over", "wrapped", "cancelled"]


def utcnow() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def naive_utc(value: Optional[datetime]) -> Optional[datetime]:
    """Stored datetimes are naive UTC (Mongo hands them back that way); clients send offsets."""
    if value is not None and value.tzinfo is not None:
        return value.astimezone(timezone.utc).replace(tzinfo=None)
    return value


class Rsvp(BaseModel):
    """One person's answer. A Discord answer from someone who has not linked Pod Pal has no player_id
    until they link."""
    player_id: Optional[str] = None
    discord_user_id: Optional[str] = None
    display_name: str
    answer: RsvpAnswer
    updated_at: datetime = Field(default_factory=utcnow)


class GameNight(Document):
    pod_id: str
    title: str = "Commander night"
    starts_at: datetime  # UTC, naive (as every other datetime in the app)
    ends_at: datetime
    location: Optional[str] = None
    notes: Optional[str] = None
    host_player_id: Optional[str] = None
    host_name: Optional[str] = None  # For a host who isn't a Pod Pal player (created from Discord, unlinked)
    created_by: Optional[str] = None  # Player id; None when created from Discord by an unlinked user
    created_from: Literal["app", "discord"] = "app"

    rsvps: list[Rsvp] = Field(default_factory=list)

    cancelled_at: Optional[datetime] = None
    wrapped_at: Optional[datetime] = None
    reminder_sent_at: Optional[datetime] = None

    discord_channel_id: Optional[str] = None
    discord_message_id: Optional[str] = None
    discord_wrapup_message_id: Optional[str] = None

    created_at: datetime = Field(default_factory=utcnow)

    @field_validator("starts_at", "ends_at", "cancelled_at", "wrapped_at", "reminder_sent_at", "created_at")
    @classmethod
    def _naive_utc(cls, v):
        return naive_utc(v)

    class Settings:
        name = "game_nights"
        use_state_management = True
        use_revision = False
        indexes = [IndexModel([("pod_id", 1), ("starts_at", -1)])]

    def status(self, now: Optional[datetime] = None) -> NightStatus:
        now = now or utcnow()
        if self.cancelled_at:
            return "cancelled"
        if self.wrapped_at:
            return "wrapped"
        if now < self.starts_at:
            return "upcoming"
        if now <= self.ends_at:
            return "live"
        return "over"

    def rsvp_for(self, player_id: Optional[str] = None, discord_user_id: Optional[str] = None) -> Optional[Rsvp]:
        for r in self.rsvps:
            if player_id and r.player_id == player_id:
                return r
            if discord_user_id and r.discord_user_id == discord_user_id:
                return r
        return None

    def set_rsvp(self, answer: RsvpAnswer, display_name: str, player_id: Optional[str] = None,
                 discord_user_id: Optional[str] = None) -> None:
        """Record an answer, replacing the person's earlier one (matched by player or Discord id)."""
        existing = self.rsvp_for(player_id, discord_user_id)
        if existing:
            existing.answer = answer
            existing.display_name = display_name
            existing.player_id = existing.player_id or player_id
            existing.discord_user_id = existing.discord_user_id or discord_user_id
            existing.updated_at = utcnow()
        else:
            self.rsvps.append(Rsvp(player_id=player_id, discord_user_id=discord_user_id,
                                   display_name=display_name, answer=answer))

    def model_dump(self, **kwargs) -> dict[str, Any]:
        data = super().model_dump(**kwargs)
        if '_id' in data:
            data['id'] = str(data.pop('_id'))
        return data
