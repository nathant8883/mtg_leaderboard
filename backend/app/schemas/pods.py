"""Response models for the pods router"""
from datetime import datetime
from typing import Literal

from app.schemas.base import ApiModel

PodInviteStatus = Literal["pending", "accepted", "declined"]


class PodSummary(ApiModel):
    """A pod in the current user's pod list"""
    id: str
    name: str
    description: str | None
    custom_image: str | None
    creator_id: str
    member_count: int
    is_admin: bool
    is_creator: bool
    plus: bool
    created_at: datetime


class PodResponse(ApiModel):
    """A pod after create/update"""
    id: str
    name: str
    description: str | None
    custom_image: str | None
    creator_id: str
    admin_ids: list[str]
    member_ids: list[str]
    plus: bool
    created_at: datetime


class PodDetail(ApiModel):
    id: str
    name: str
    description: str | None
    creator_id: str
    admin_ids: list[str]
    member_ids: list[str]
    member_count: int
    plus: bool
    created_at: datetime
    # All-time games, and the seasons they were played in
    games: int
    seasons: int


class PodMember(ApiModel):
    player_id: str
    player_name: str
    avatar: str | None
    picture: str | None
    custom_avatar: str | None
    is_creator: bool
    is_admin: bool
    is_superuser: bool


class PodMessage(ApiModel):
    message: str


class PodInviteResponse(ApiModel):
    id: str
    pod_id: str
    inviter_id: str
    invitee_email: str | None
    invitee_player_id: str | None
    status: PodInviteStatus
    created_at: datetime


class PendingPodInvite(ApiModel):
    id: str
    pod_id: str
    pod_name: str
    pod_description: str | None
    inviter_id: str
    inviter_name: str
    created_at: datetime


class AcceptPodInviteResponse(ApiModel):
    message: str
    pod_id: str
    pod_name: str


class PodInviteCode(ApiModel):
    invite_code: str


class JoinPodResponse(ApiModel):
    message: str
    pod_id: str
    pod_name: str
