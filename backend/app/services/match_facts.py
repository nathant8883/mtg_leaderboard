"""Small facts read off one recorded game, shared by Pod Dynamics and game-night wrap-ups."""
from typing import Optional

from app.models.match import Match


def first_blood_killer(match: Match) -> Optional[str]:
    """Player id of whoever knocked out the first player to go (by a kill, not a scoop)."""
    kills = [
        p for p in match.players
        if p.elimination_type == "kill" and p.elimination_order is not None and p.elimination_order > 1
    ]
    if not kills:
        return None
    first_out = max(kills, key=lambda p: p.elimination_order)
    return first_out.eliminated_by_player_id or None
