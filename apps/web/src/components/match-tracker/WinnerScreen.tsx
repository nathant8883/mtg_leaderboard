import { useState } from 'react';
import { formatWinnerLength, winnerPlacings } from '@podpal/core';
import type { PlayerSlot, ActiveGameState } from '../../pages/MatchTracker';
import { Button, Icon, Row } from '../../ui';

interface WinnerScreenProps {
  players: PlayerSlot[];
  gameState?: ActiveGameState;
  winnerPosition?: number;
  onSave: () => void;
  onDiscard: () => void;
  onPlayAgain?: () => void;  // Optional — event matches don't have play again
  showAltWinToggle?: boolean;
  isAltWin?: boolean;
  onAltWinChange?: (value: boolean) => void;
  saving?: boolean;  // Disable save button while saving
  saveLabel?: string;  // Custom save button label
}

function WinnerScreen({ players, gameState, winnerPosition, onSave, onDiscard, onPlayAgain, showAltWinToggle, isAltWin, onAltWinChange, saving, saveLabel }: WinnerScreenProps) {
  const { winner, others } = winnerPlacings(players, gameState, winnerPosition);
  const [artFailed, setArtFailed] = useState<string | null>(null);
  const art = winner?.commanderImageUrl && artFailed !== winner.commanderImageUrl ? winner.commanderImageUrl : null;
  const save = saving ? 'Saving' : (saveLabel ?? 'Save');

  return (
    <div className="play-winner">
      {/* The winner, over their commander's art. On art the words are light in both themes. */}
      <div className="play-winner__hero">
        <div className="play-winner__art" data-theme="night">
          {art ? <img src={art} alt="" draggable={false} onError={() => setArtFailed(art)} /> : null}
        </div>
        {winner ? (
          <div className="play-winner__over" data-theme="night">
            <span className="play-winner__length">
              <Icon name="crown" size={18} />
              <span>{formatWinnerLength(gameState?.elapsedSeconds ?? 0)}</span>
            </span>
            <h1>{winner.playerName}</h1>
            <p>{winner.isGuest ? 'Guest' : winner.deckName}</p>
          </div>
        ) : null}
      </div>

      <div className="play-winner__side">
        <div className="play-winner__places">
          {others.map(({ place, player }, index) => (
            <Row
              key={player.position}
              // Past three, the rows close up so a table of five still fits a phone on its side
              className={`${others.length > 3 ? 'min-h-[44px] py-1' : 'min-h-[52px] py-2'} px-0${index > 0 ? ' before:left-0' : ''}`}
              rank={place ?? ''}
              rankVariant="place"
              title={player.playerName}
              sub={player.isGuest ? 'Guest' : player.deckName}
            />
          ))}
        </div>

        <div className="play-winner__acts">
          {/* Alt-win toggle (for tournament event matches) */}
          {showAltWinToggle ? (
            <label className="play-switch">
              <span>Alternative win</span>
              <input
                type="checkbox"
                role="switch"
                checked={!!isAltWin}
                onChange={(event) => onAltWinChange?.(event.target.checked)}
              />
              <i aria-hidden="true" />
            </label>
          ) : null}

          {onPlayAgain ? (
            <>
              {/* Save, then straight back to the seats with the same table */}
              <Button block onClick={onPlayAgain} disabled={saving}>
                Save and rematch
              </Button>
              <div className="play-winner__pair">
                <Button variant="secondary" onClick={onSave} disabled={saving}>
                  {save}
                </Button>
                <Button variant="danger" onClick={onDiscard} disabled={saving}>
                  Discard
                </Button>
              </div>
            </>
          ) : (
            <>
              <Button block onClick={onSave} disabled={saving}>
                {save}
              </Button>
              <Button variant="danger" block onClick={onDiscard} disabled={saving}>
                Discard
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default WinnerScreen;
