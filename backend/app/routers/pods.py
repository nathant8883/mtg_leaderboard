from fastapi import APIRouter, Body, HTTPException, status, Depends
from pydantic import BaseModel, field_validator
from beanie import PydanticObjectId
from pymongo.errors import DuplicateKeyError
from typing import List, Dict, Any, Optional
from datetime import datetime
import secrets
import string

from app.models.game_night import GameNight, utcnow
from app.models.pod import Pod, PodInvite
from app.services.game_nights import effects
from app.services.images import is_image_address
from app.models.player import Player
from app.middleware.auth import get_current_player
from app.routers.admin import pod_games
from app.schemas.pods import (
    AcceptPodInviteResponse, JoinPodResponse, PendingPodInvite, PodDetail, PodInviteCode, PodInviteResponse,
    PodMember, PodMessage, PodResponse, PodSummary,
)

router = APIRouter()


# ==================== INVITE CODES ====================

def new_invite_code() -> str:
    """Three letters, a hyphen, three digits (e.g., "KTR-492")"""
    letters = "".join(secrets.choice(string.ascii_uppercase) for _ in range(3))
    return f"{letters}-{secrets.randbelow(1000):03d}"


def normalize_invite_code(code: str) -> str:
    """A code as typed ("ktr492", " KTR-492 ") in the form it is stored in ("KTR-492")"""
    typed = "".join(ch for ch in code if ch.isalnum()).upper()
    return f"{typed[:3]}-{typed[3:]}"


async def ensure_invite_code(pod: Pod) -> str:
    """The pod's invite code. A pod without one (new, or older than invite codes) is given one."""
    pods = Pod.get_pymongo_collection()
    while pod.invite_code is None:
        try:
            # Only a missing code is filled, so requests that get here together end up with the same one
            await pods.update_one({"_id": pod.id, "invite_code": None}, {"$set": {"invite_code": new_invite_code()}})
        except DuplicateKeyError:
            continue  # Another pod has that code (unique index); draw again
        stored = await Pod.get(pod.id)
        if not stored:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pod not found")
        pod.invite_code = stored.invite_code
    return pod.invite_code


# ==================== POD CRUD ENDPOINTS ====================

@router.get("/", response_model=list[PodSummary])
async def get_user_pods(current_player: Player = Depends(get_current_player)):
    """Get all pods the current user belongs to"""
    player_id_str = str(current_player.id)

    # All users (including superusers) only see pods they're members of
    # Superusers can manage all pods via admin panel, but pod drawer shows only their pods
    pods = await Pod.find(Pod.member_ids == player_id_str).to_list()

    return [
        {
            "id": str(pod.id),
            "name": pod.name,
            "description": pod.description,
            "custom_image": pod.custom_image,
            "creator_id": pod.creator_id,
            "member_count": len(pod.member_ids),
            "is_admin": player_id_str in pod.admin_ids or current_player.is_superuser,
            "is_creator": pod.creator_id == player_id_str,
            "plus": pod.plus,
            "created_at": pod.created_at
        }
        for pod in pods
    ]


@router.post("/", status_code=status.HTTP_201_CREATED, response_model=PodResponse)
async def create_pod(
    name: str,
    description: str = None,
    current_player: Player = Depends(get_current_player)
):
    """Create a new pod (requires authentication)"""
    creator_id = str(current_player.id)

    # Create pod with creator as first admin and member
    pod = Pod(
        name=name,
        description=description,
        creator_id=creator_id,
        admin_ids=[creator_id],
        member_ids=[creator_id]
    )
    await pod.insert()
    await ensure_invite_code(pod)

    # Add pod to player's pod_ids and set as current
    await current_player.set({
        Player.pod_ids: current_player.pod_ids + [str(pod.id)],
        Player.current_pod_id: str(pod.id)
    })

    return {
        "id": str(pod.id),
        "name": pod.name,
        "description": pod.description,
        "custom_image": pod.custom_image,
        "creator_id": pod.creator_id,
        "admin_ids": pod.admin_ids,
        "member_ids": pod.member_ids,
        "plus": pod.plus,
        "created_at": pod.created_at
    }


@router.get("/{pod_id}", response_model=PodDetail)
async def get_pod(
    pod_id: PydanticObjectId,
    current_player: Player = Depends(get_current_player)
):
    """Get pod details (members only)"""
    pod = await Pod.get(pod_id)
    if not pod:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pod not found")

    player_id_str = str(current_player.id)

    # Check membership (or superuser)
    if player_id_str not in pod.member_ids and not current_player.is_superuser:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You must be a pod member to view details"
        )

    return {
        "id": str(pod.id),
        "name": pod.name,
        "description": pod.description,
        "creator_id": pod.creator_id,
        "admin_ids": pod.admin_ids,
        "member_ids": pod.member_ids,
        "member_count": len(pod.member_ids),
        "plus": pod.plus,
        "created_at": pod.created_at,
        **(await pod_games({"pod_id": str(pod.id)})).get(str(pod.id), {"games": 0, "seasons": 0}),
    }


class UpdatePodRequest(BaseModel):
    """Pod fields to change; omitted fields are left alone. Empty custom_image removes it. Only a superuser sets plus."""
    name: Optional[str] = None
    description: Optional[str] = None
    custom_image: Optional[str] = None
    plus: Optional[bool] = None

    @field_validator("custom_image")
    @classmethod
    def validate_custom_image(cls, v: str | None) -> str | None:
        if v == "":
            return v
        # The address this API sent the picture as: the client is handing back what it was given
        if is_image_address(v):
            return None
        return Pod.validate_custom_image(v)


@router.put("/{pod_id}", response_model=PodResponse)
async def update_pod(
    pod_id: PydanticObjectId,
    request: Optional[UpdatePodRequest] = Body(None),
    name: str = None,
    description: str = None,
    custom_image: str = None,
    current_player: Player = Depends(get_current_player)
):
    """Update pod details (admins only).

    Send fields in the JSON body. Query parameters are still accepted for older
    web builds, but images rarely fit in a URL (servers cap header size).
    """
    if request is not None:
        name = request.name if request.name is not None else name
        description = request.description if request.description is not None else description
        custom_image = request.custom_image if request.custom_image is not None else custom_image
    pod = await Pod.get(pod_id)
    if not pod:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pod not found")

    player_id_str = str(current_player.id)

    # Check admin access
    if player_id_str not in pod.admin_ids and not current_player.is_superuser:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Pod admin access required"
        )

    # Pod Pal Plus is a superuser's to switch, not a pod admin's
    plus = request.plus if request is not None else None
    if plus is not None and not current_player.is_superuser:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Superuser access required"
        )

    # Update fields
    update_data = {}
    if plus is not None:
        update_data[Pod.plus] = plus
    if name is not None:
        update_data[Pod.name] = name
    if description is not None:
        update_data[Pod.description] = description
    if is_image_address(custom_image):
        custom_image = None
    if custom_image is not None:
        # Empty string means remove image
        update_data[Pod.custom_image] = custom_image if custom_image != "" else None

    if update_data:
        await pod.set(update_data)

    return {
        "id": str(pod.id),
        "name": pod.name,
        "description": pod.description,
        "custom_image": pod.custom_image,
        "creator_id": pod.creator_id,
        "admin_ids": pod.admin_ids,
        "member_ids": pod.member_ids,
        "plus": pod.plus,
        "created_at": pod.created_at
    }


@router.delete("/{pod_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_pod(
    pod_id: PydanticObjectId,
    current_player: Player = Depends(get_current_player)
):
    """Delete a pod, with its members still in it (its creator or a superuser). Its games stay as they
    are; its game nights still to come are cancelled."""
    pod = await Pod.get(pod_id)
    if not pod:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pod not found")

    player_id_str = str(current_player.id)

    # Only creator or superuser can delete
    if pod.creator_id != player_id_str and not current_player.is_superuser:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the pod creator can delete the pod"
        )

    await pod.delete()
    # Don't leave anyone pointing at the deleted pod
    pod_id_str = str(pod_id)
    for member in await Player.find({"$or": [{"pod_ids": pod_id_str}, {"current_pod_id": pod_id_str}]}).to_list():
        remaining = [p for p in member.pod_ids if p != pod_id_str]
        update = {Player.pod_ids: remaining}
        if member.current_pod_id == pod_id_str:
            update[Player.current_pod_id] = remaining[0] if remaining else None
        await member.set(update)
    await cancel_coming_nights(pod_id_str)


async def cancel_coming_nights(pod_id: str) -> None:
    """Cancel a deleted pod's nights that haven't started. Quietly: a card already in Discord shows
    it, and nothing is posted or pushed."""
    nights = await GameNight.find({
        "pod_id": pod_id, "starts_at": {"$gt": utcnow()}, "cancelled_at": None, "wrapped_at": None,
    }).to_list()
    for night in nights:
        await night.set({GameNight.cancelled_at: utcnow()})
        await effects.refresh_card(night)


@router.post("/{pod_id}/leave", response_model=PodMessage)
async def leave_pod(
    pod_id: PydanticObjectId,
    current_player: Player = Depends(get_current_player)
):
    """Leave a pod (cannot leave if last admin)"""
    pod = await Pod.get(pod_id)
    if not pod:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pod not found")

    player_id_str = str(current_player.id)

    # Check if player is a member
    if player_id_str not in pod.member_ids:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You are not a member of this pod"
        )

    # Check if last admin
    if player_id_str in pod.admin_ids and len(pod.admin_ids) == 1:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot leave pod as the last admin. Promote another member to admin first or delete the pod."
        )

    # Remove from pod
    new_member_ids = [mid for mid in pod.member_ids if mid != player_id_str]
    new_admin_ids = [aid for aid in pod.admin_ids if aid != player_id_str]

    await pod.set({
        Pod.member_ids: new_member_ids,
        Pod.admin_ids: new_admin_ids
    })

    # Remove pod from player's pod_ids
    new_player_pod_ids = [pid for pid in current_player.pod_ids if pid != str(pod_id)]
    update_data = {Player.pod_ids: new_player_pod_ids}

    # If this was current pod, switch to first available pod
    if current_player.current_pod_id == str(pod_id):
        update_data[Player.current_pod_id] = new_player_pod_ids[0] if new_player_pod_ids else None

    await current_player.set(update_data)

    return {"message": "Successfully left pod"}


# ==================== POD MEMBERS ====================

@router.get("/{pod_id}/members", response_model=list[PodMember])
async def get_pod_members(
    pod_id: PydanticObjectId,
    current_player: Player = Depends(get_current_player)
):
    """Get list of pod members with details"""
    pod = await Pod.get(pod_id)
    if not pod:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pod not found")

    player_id_str = str(current_player.id)

    # Check membership or superuser
    if player_id_str not in pod.member_ids and not current_player.is_superuser:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You must be a pod member to view members"
        )

    # Fetch all member details
    members = []
    for member_id in pod.member_ids:
        try:
            player = await Player.get(PydanticObjectId(member_id))
            if player:
                members.append({
                    "player_id": member_id,
                    "player_name": player.name,
                    "avatar": player.avatar,
                    "picture": player.picture,
                    "custom_avatar": player.custom_avatar,
                    "is_creator": member_id == pod.creator_id,
                    "is_admin": member_id in pod.admin_ids,
                    "is_superuser": player.is_superuser
                })
        except Exception:
            continue

    return members


@router.delete("/{pod_id}/members/{player_id}", response_model=PodMessage)
async def remove_member(
    pod_id: PydanticObjectId,
    player_id: str,
    current_player: Player = Depends(get_current_player)
):
    """Remove a member from the pod (admins only)"""
    pod = await Pod.get(pod_id)
    if not pod:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pod not found")

    current_player_id_str = str(current_player.id)

    # Check admin access
    if current_player_id_str not in pod.admin_ids and not current_player.is_superuser:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Pod admin access required"
        )

    # Cannot remove yourself
    if player_id == current_player_id_str:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot remove yourself. Use the leave endpoint instead."
        )

    # Check if target is a member
    if player_id not in pod.member_ids:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Player is not a member of this pod"
        )

    # Cannot remove last admin
    if player_id in pod.admin_ids and len(pod.admin_ids) == 1:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot remove the last admin"
        )

    # Remove from pod
    new_member_ids = [mid for mid in pod.member_ids if mid != player_id]
    new_admin_ids = [aid for aid in pod.admin_ids if aid != player_id]

    await pod.set({
        Pod.member_ids: new_member_ids,
        Pod.admin_ids: new_admin_ids
    })

    # Remove pod from player's pod_ids
    try:
        target_player = await Player.get(PydanticObjectId(player_id))
        if target_player:
            new_player_pod_ids = [pid for pid in target_player.pod_ids if pid != str(pod_id)]
            update_data = {Player.pod_ids: new_player_pod_ids}

            # If this was their current pod, switch to first available
            if target_player.current_pod_id == str(pod_id):
                update_data[Player.current_pod_id] = new_player_pod_ids[0] if new_player_pod_ids else None

            await target_player.set(update_data)
    except Exception:
        pass  # Player might not exist anymore

    return {"message": "Member removed successfully"}


@router.post("/{pod_id}/members/{player_id}/promote", response_model=PodMessage)
async def promote_to_admin(
    pod_id: PydanticObjectId,
    player_id: str,
    current_player: Player = Depends(get_current_player)
):
    """Promote a member to admin (admins only)"""
    pod = await Pod.get(pod_id)
    if not pod:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pod not found")

    current_player_id_str = str(current_player.id)

    # Check admin access
    if current_player_id_str not in pod.admin_ids and not current_player.is_superuser:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Pod admin access required"
        )

    # Check if target is a member
    if player_id not in pod.member_ids:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Player is not a member of this pod"
        )

    # Check if already an admin
    if player_id in pod.admin_ids:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Player is already an admin"
        )

    # Add to admin_ids
    new_admin_ids = pod.admin_ids + [player_id]
    await pod.set({Pod.admin_ids: new_admin_ids})

    return {"message": "Member promoted to admin successfully"}


@router.post("/{pod_id}/members/{player_id}/demote", response_model=PodMessage)
async def demote_from_admin(
    pod_id: PydanticObjectId,
    player_id: str,
    current_player: Player = Depends(get_current_player)
):
    """Demote an admin to regular member (admins only, cannot demote creator or last admin)"""
    pod = await Pod.get(pod_id)
    if not pod:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pod not found")

    current_player_id_str = str(current_player.id)

    # Check admin access
    if current_player_id_str not in pod.admin_ids and not current_player.is_superuser:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Pod admin access required"
        )

    # Check if target is a member
    if player_id not in pod.member_ids:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Player is not a member of this pod"
        )

    # Check if they are an admin
    if player_id not in pod.admin_ids:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Player is not an admin"
        )

    # Cannot demote the creator
    if player_id == pod.creator_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot demote the pod creator"
        )

    # Cannot demote if they are the last admin
    if len(pod.admin_ids) <= 1:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot demote the last admin"
        )

    # Remove from admin_ids
    new_admin_ids = [aid for aid in pod.admin_ids if aid != player_id]
    await pod.set({Pod.admin_ids: new_admin_ids})

    return {"message": "Admin demoted to member successfully"}


# ==================== POD INVITATIONS ====================

@router.post("/{pod_id}/invite", status_code=status.HTTP_201_CREATED, response_model=PodInviteResponse)
async def invite_to_pod(
    pod_id: PydanticObjectId,
    invitee_email: str = None,
    invitee_player_id: str = None,
    current_player: Player = Depends(get_current_player)
):
    """Send invitation to join pod by email or player ID (admins only)"""
    pod = await Pod.get(pod_id)
    if not pod:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pod not found")

    # Validate at least one invite target is provided
    if not invitee_email and not invitee_player_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Either invitee_email or invitee_player_id must be provided"
        )

    inviter_id = str(current_player.id)

    # Check admin access
    if inviter_id not in pod.admin_ids and not current_player.is_superuser:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Pod admin access required to send invites"
        )

    # Resolve invitee_player if player_id provided
    invitee_player = None
    if invitee_player_id:
        # Validate player exists
        invitee_player = await Player.get(PydanticObjectId(invitee_player_id))
        if not invitee_player:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Player not found"
            )

        # Cannot invite yourself
        if invitee_player_id == inviter_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot invite yourself"
            )

        # Check if player is already a member
        if invitee_player_id in pod.member_ids:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Player is already a member of this pod"
            )

    # If email provided, find player by email
    elif invitee_email:
        invitee_player = await Player.find_one(Player.email == invitee_email)

        # Check if player is already a member
        if invitee_player and str(invitee_player.id) in pod.member_ids:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Player is already a member of this pod"
            )

    # Check for existing pending invite
    existing_invite_query = {
        "pod_id": str(pod_id),
        "status": "pending"
    }

    if invitee_player_id:
        existing_invite_query["invitee_player_id"] = invitee_player_id
    elif invitee_email:
        existing_invite_query["invitee_email"] = invitee_email

    existing_invite = await PodInvite.find_one(existing_invite_query)

    if existing_invite:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Pending invite already exists for this player"
        )

    # Create invite
    invite = PodInvite(
        pod_id=str(pod_id),
        inviter_id=inviter_id,
        invitee_email=invitee_email,
        invitee_player_id=invitee_player_id if invitee_player_id else (str(invitee_player.id) if invitee_player else None),
        status="pending"
    )
    await invite.insert()

    return {
        "id": str(invite.id),
        "pod_id": invite.pod_id,
        "inviter_id": invite.inviter_id,
        "invitee_email": invite.invitee_email,
        "invitee_player_id": invite.invitee_player_id,
        "status": invite.status,
        "created_at": invite.created_at
    }


def invite_is_for(invite: PodInvite, player_email: str | None, player_id_str: str) -> bool:
    """Match an invite to its recipient. A missing email must never match another
    missing email, or any email-less player could accept a player-ID invite."""
    if invite.invitee_player_id:
        return invite.invitee_player_id == player_id_str
    return bool(player_email) and invite.invitee_email == player_email


@router.get("/invites/", response_model=list[PendingPodInvite])
async def get_pending_invites(current_player: Player = Depends(get_current_player)):
    """Get pending pod invites for current user"""
    player_email = current_player.email
    player_id_str = str(current_player.id)

    # Find invites by player_id, or by email when the player has one
    targets = [{"invitee_player_id": player_id_str}]
    if player_email:
        targets.append({"invitee_email": player_email})
    invites = await PodInvite.find({"status": "pending", "$or": targets}).to_list()

    # Enrich with pod and inviter details
    result = []
    for invite in invites:
        try:
            pod = await Pod.get(PydanticObjectId(invite.pod_id))
            inviter = await Player.get(PydanticObjectId(invite.inviter_id))

            if pod and inviter:
                result.append({
                    "id": str(invite.id),
                    "pod_id": invite.pod_id,
                    "pod_name": pod.name,
                    "pod_description": pod.description,
                    "inviter_id": invite.inviter_id,
                    "inviter_name": inviter.name,
                    "created_at": invite.created_at
                })
        except Exception:
            continue

    return result


@router.post("/invites/{invite_id}/accept", response_model=AcceptPodInviteResponse)
async def accept_invite(
    invite_id: PydanticObjectId,
    current_player: Player = Depends(get_current_player)
):
    """Accept a pod invitation"""
    invite = await PodInvite.get(invite_id)
    if not invite:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Invite not found")

    # Check if invite is for current user
    player_email = current_player.email
    player_id_str = str(current_player.id)

    if not invite_is_for(invite, player_email, player_id_str):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This invite is not for you"
        )

    # Check if still pending
    if invite.status != "pending":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invite has already been {invite.status}"
        )

    # Get pod
    pod = await Pod.get(PydanticObjectId(invite.pod_id))
    if not pod:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pod not found")

    # Add player to pod
    if player_id_str not in pod.member_ids:
        await pod.set({
            Pod.member_ids: pod.member_ids + [player_id_str]
        })

    # Add pod to player
    if invite.pod_id not in current_player.pod_ids:
        await current_player.set({
            Player.pod_ids: current_player.pod_ids + [invite.pod_id]
        })

    # Update invite status
    await invite.set({
        PodInvite.status: "accepted",
        PodInvite.responded_at: datetime.utcnow(),
        PodInvite.invitee_player_id: player_id_str  # Update player_id if it wasn't set
    })

    return {
        "message": "Invite accepted successfully",
        "pod_id": invite.pod_id,
        "pod_name": pod.name
    }


@router.post("/invites/{invite_id}/decline", response_model=PodMessage)
async def decline_invite(
    invite_id: PydanticObjectId,
    current_player: Player = Depends(get_current_player)
):
    """Decline a pod invitation"""
    invite = await PodInvite.get(invite_id)
    if not invite:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Invite not found")

    # Check if invite is for current user
    player_email = current_player.email
    player_id_str = str(current_player.id)

    if not invite_is_for(invite, player_email, player_id_str):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This invite is not for you"
        )

    # Check if still pending
    if invite.status != "pending":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invite has already been {invite.status}"
        )

    # Update invite status
    await invite.set({
        PodInvite.status: "declined",
        PodInvite.responded_at: datetime.utcnow()
    })

    return {"message": "Invite declined"}


@router.get("/{pod_id}/invite-code", response_model=PodInviteCode)
async def get_invite_code(
    pod_id: PydanticObjectId,
    current_player: Player = Depends(get_current_player)
):
    """Get the pod's invite code: any member can pass it on"""
    pod = await Pod.get(pod_id)
    if not pod:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pod not found")

    player_id = str(current_player.id)
    if player_id not in pod.member_ids and player_id not in pod.admin_ids and not current_player.is_superuser:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Pod member access required"
        )

    return {"invite_code": await ensure_invite_code(pod)}


class JoinPodRequest(BaseModel):
    code: str


@router.post("/join", response_model=JoinPodResponse)
async def join_pod(
    request: JoinPodRequest,
    current_player: Player = Depends(get_current_player)
):
    """Join a pod with its invite code"""
    pod = await Pod.find_one(Pod.invite_code == normalize_invite_code(request.code))
    if not pod:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Invite code not found")

    player_id_str = str(current_player.id)
    pod_id_str = str(pod.id)

    # Membership changes are the ones accept_invite makes; the player's current pod stays as it is

    # Add player to pod
    if player_id_str not in pod.member_ids:
        await pod.set({
            Pod.member_ids: pod.member_ids + [player_id_str]
        })

    # Add pod to player
    if pod_id_str not in current_player.pod_ids:
        await current_player.set({
            Player.pod_ids: current_player.pod_ids + [pod_id_str]
        })

    return {
        "message": "Joined pod successfully",
        "pod_id": pod_id_str,
        "pod_name": pod.name
    }
