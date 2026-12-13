from datetime import datetime
from typing import Optional, Any
from beanie import Document, PydanticObjectId
from pydantic import Field, ConfigDict, field_serializer


class Deck(Document):
    """Deck document with commander information"""
    name: str
    player_id: str  # Reference to owning player
    commander: str  # Full commander card name (e.g., "Atraxa, Praetors' Voice")
    commander_image_url: Optional[str] = None  # Cached Scryfall image URL
    colors: list[str] = Field(default_factory=list)  # MTG color identity (W/U/B/R/G)
    disabled: bool = False  # If True, deck won't appear in match selection or stats
    is_quick_deck: bool = False  # True if created by another player on behalf of the owner
    created_by_player_id: Optional[str] = None  # Who created this deck (null if owner created it)
    dice: Optional[str] = None  # The die this deck rolls for first player (a Pod Pal Plus pick); None rolls its player's
    created_at: datetime = Field(default_factory=datetime.utcnow)

    class Settings:
        name = "decks"
        use_state_management = True
        use_revision = False

    def model_dump(self, **kwargs) -> dict[str, Any]:
        """Override to ensure id is used instead of _id"""
        data = super().model_dump(**kwargs)
        if '_id' in data:
            data['id'] = str(data.pop('_id'))
        return data


class Player(Document):
    """Player document (also serves as User for authentication)"""
    name: str
    avatar: Optional[str] = None  # Single letter or emoji
    deck_ids: list[str] = Field(default_factory=list)  # References to Deck documents

    # Google OAuth fields
    email: Optional[str] = None  # From Google OAuth
    google_id: Optional[str] = None  # Google OAuth unique ID
    picture: Optional[str] = None  # Google profile picture URL
    apple_id: Optional[str] = None  # Sign in with Apple unique ID
    discord_id: Optional[str] = None  # Linked Discord user (RSVPs and mentions in the pod's channel)
    discord_username: Optional[str] = None
    custom_avatar: Optional[str] = None  # Base64-encoded custom avatar image (overrides picture)

    # Custom kill messages (displayed when this player eliminates someone)
    kill_messages: list[str] = Field(default_factory=list)  # Max 5 messages, 50 chars each
    dice: Optional[str] = None  # The die they roll for first player (app/services/dice.py); None is Standard

    # Admin/permissions
    is_superuser: bool = False  # Can access admin panel and manage all data
    is_guest: bool = False  # Guest players for one-time match tracking
    deleted_at: Optional[datetime] = None  # Set when the account owner deleted it; PII is scrubbed

    # Pod membership
    pod_ids: list[str] = Field(default_factory=list)  # IDs of pods this player belongs to
    current_pod_id: Optional[str] = None  # Currently active pod for this player

    # Season recap popups already dismissed, as "<pod_id>:<season>"
    seen_season_recaps: list[str] = Field(default_factory=list)

    created_at: datetime = Field(default_factory=datetime.utcnow)

    class Settings:
        name = "players"
        use_state_management = True
        # This tells Beanie to use 'id' in JSON output
        use_revision = False

    model_config = ConfigDict(
        populate_by_name=True,
        # This makes pydantic accept both 'id' and '_id'
        # and serialize as 'id' by default
        json_schema_extra={
            "example": {
                "id": "507f1f77bcf86cd799439011",
                "name": "John Doe",
                "avatar": "J",
                "deck_ids": [],
                "created_at": "2024-01-01T00:00:00"
            }
        }
    )

    def model_dump(self, **kwargs) -> dict[str, Any]:
        """Override to ensure id is used instead of _id"""
        data = super().model_dump(**kwargs)
        if '_id' in data:
            data['id'] = str(data.pop('_id'))
        return data
