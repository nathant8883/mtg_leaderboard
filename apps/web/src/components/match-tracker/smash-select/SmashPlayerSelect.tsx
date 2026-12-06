import type { Player } from '../../../services/api';
import type { PlayerSlot } from '../../../pages/MatchTracker';
import type { SeatRotation } from '@podpal/core';
import { seatScreen } from '../seatLayout';
import SmashHeader from './SmashHeader';
import PlayerTile from './PlayerTile';

interface SmashPlayerSelectProps {
  seatNumber: number;
  rotation: SeatRotation; // Which way the seat faces: the screen turns to match
  availablePlayers: Player[];
  assignedPlayers: PlayerSlot[]; // Current seat assignments
  onSelect: (player: Player) => void;
  onGuestClick: () => void;
  onBack: () => void;
  hideGuestOption?: boolean;
}

function SmashPlayerSelect({
  seatNumber,
  rotation,
  availablePlayers,
  assignedPlayers,
  onSelect,
  onGuestClick,
  onBack,
  hideGuestOption,
}: SmashPlayerSelectProps) {
  // The screen faces the seat it is for: upside down for the far side, on its end for a short side
  const screen = seatScreen(rotation);

  // Build a map of player ID -> assigned seat number
  const playerToSeat = new Map<string, number>();
  assignedPlayers.forEach((slot) => {
    if (slot.playerId) {
      playerToSeat.set(slot.playerId, slot.position);
    }
  });

  return (
    <div className={`smash-screen smash-slide-in ${screen.host}`}>
      <div
        className={`smash-screen-content ${screen.content.className}`}
        style={screen.content.style}
      >
        <SmashHeader
          seatNumber={seatNumber}
          title={`Player ${seatNumber}`}
          subtitle="Tap to Select"
          onBack={onBack}
          rightAction={hideGuestOption ? undefined : {
            label: '+ Guest',
            onClick: onGuestClick,
          }}
        />

        <div className="smash-player-grid">
          {availablePlayers.map((player, index) => {
            const assignedToSeat = player.id ? playerToSeat.get(player.id) : undefined;
            const isDisabled = !!assignedToSeat;

            return (
              <PlayerTile
                key={player.id}
                player={player}
                onSelect={onSelect}
                isDisabled={isDisabled}
                assignedToSeat={assignedToSeat}
                animationDelay={index * 30}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default SmashPlayerSelect;
