"""Dice: the die a player rolls for first player in the live game.

The ids match @podpal/core's DICE (packages/core/src/dice/catalog.ts). The calm dice are everyone's;
the rest (loud, tribes, colour pairs) are for players in a pod on Pod Pal Plus. A die once picked is kept.
"""
from beanie import PydanticObjectId

from app.models.player import Player
from app.models.pod import Pod

CALM_DICE = ("standard", "obsidian", "bone", "brass", "marble", "neon", "nixie", "flap")
LOUD_DICE = ("molten", "void", "storm", "prism", "slime", "mech", "idol", "gremlin")
TRIBE_DICE = ("angel", "vampire", "dragon", "elf", "goblin", "zombie", "merfolk", "dinosaur")
PAIR_DICE = tuple(f"pair-{p}" for p in ("wu", "ub", "br", "rg", "gw", "wb", "ur", "bg", "rw", "gu"))
PLUS_DICE = LOUD_DICE + TRIBE_DICE + PAIR_DICE
DICE = CALM_DICE + PLUS_DICE


async def has_plus(player: Player) -> bool:
    """Whether the player is in a pod on Pod Pal Plus, or is a superuser"""
    if player.is_superuser:
        return True
    ids = [PydanticObjectId(pid) for pid in player.pod_ids if PydanticObjectId.is_valid(pid)]
    if not ids:
        return False
    return await Pod.find({"_id": {"$in": ids}, "member_ids": str(player.id), "plus": True}).count() > 0
