import type { Player } from '../../../services/api';
import { Avatar, avatarSrc } from '../../../ui';

interface PlayerTileProps {
  player: Player;
  onSelect: (player: Player) => void;
  isDisabled?: boolean;
  assignedToSeat?: number; // Which seat this player is already assigned to
}

function PlayerTile({ player, onSelect, isDisabled, assignedToSeat }: PlayerTileProps) {
  return (
    <button
      type="button"
      className="play-person"
      onClick={() => !isDisabled && onSelect(player)}
      disabled={isDisabled}
    >
      <Avatar name={player.name} src={avatarSrc(player.custom_avatar, player.picture)} size={48} decorative />
      <span className="play-person__name">{player.name}</span>
      {assignedToSeat ? <span className="play-person__seat">Seat {assignedToSeat}</span> : null}
    </button>
  );
}

export default PlayerTile;
