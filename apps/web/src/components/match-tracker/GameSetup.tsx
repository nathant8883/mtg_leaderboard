import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  DEFAULT_FACING,
  FACINGS,
  FACING_LABELS,
  LIFE_PRESETS,
  PLAYER_COUNTS,
  isLifePreset,
  parseStartingLife,
  type Facing,
} from '@podpal/core';
import { useAuth } from '../../contexts/AuthContext';
import { routes } from '../../routes';
import { AvatarStack, Button, Icon, IconButton, type AvatarStackPerson } from '../../ui';
import TablePreview from './TablePreview';

interface GameSetupProps {
  initialPlayerCount: number;
  initialStartingLife: number;
  initialFacing?: Facing;
  onComplete: (playerCount: number, startingLife: number, facing: Facing, quickPlay?: boolean) => void;
  onExit: () => void;
  isQuickPlay?: boolean;
  /** The faces of the last game's players. No chip without them. */
  sameTable?: readonly AvatarStackPerson[] | null;
  onSameTable?: () => void;
}

/** The three ways of facing as the mock draws them: the phone, and an arrowhead toward each side that reads it. */
const FACING_GLYPHS: Record<Facing, string> = {
  across: 'M13 6.5l4-3 4 3M13 13.5l4 3 4-3',
  outward: 'M13 6.5l4-3 4 3M13 13.5l4 3 4-3M8 7l-3 3 3 3M26 7l3 3-3 3',
  oneway: 'M9 13.5l4 3 4-3M17 13.5l4 3 4-3',
};

function FacingGlyph({ facing }: { facing: Facing }) {
  return (
    <svg width="34" height="20" viewBox="0 0 34 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <rect x="1" y="1" width="32" height="18" rx="4" />
      <path d={FACING_GLYPHS[facing]} />
    </svg>
  );
}

function Pick({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="play-pick" role="group" aria-label={label}>
      <span className="play-pick__label">{label}</span>
      <div className="play-pick__chips">{children}</div>
    </div>
  );
}

function GameSetup({
  initialPlayerCount,
  initialStartingLife,
  initialFacing = DEFAULT_FACING,
  onComplete,
  onExit,
  isQuickPlay,
  sameTable,
  onSameTable,
}: GameSetupProps) {
  const navigate = useNavigate();
  const { logout } = useAuth();
  const [playerCount, setPlayerCount] = useState<number>(initialPlayerCount);
  const [startingLife, setStartingLife] = useState<number>(initialStartingLife);
  const [facing, setFacing] = useState<Facing>(initialFacing);

  // Other: a life total typed in. While it is being typed the field holds whatever has been
  // typed so far; the game's life only follows once that is a life total.
  const [typing, setTyping] = useState(false);
  const [typed, setTyped] = useState('');
  const other = typing || !isLifePreset(startingLife);

  const close = () => {
    if (isQuickPlay) {
      // Quick Play from sign-in: leave guest mode and go back there
      logout();
      navigate(routes.login());
    } else {
      onExit();
    }
  };

  const typeLife = (text: string) => {
    const digits = text.replace(/\D/g, '').slice(0, 3);
    setTyped(digits);
    const life = parseStartingLife(digits);
    if (life !== null) setStartingLife(life);
  };

  return (
    <div className="play-setup">
      <div className="play-setup__wrap">
        <div className="play-setup__left">
          <div className="play-setup__head">
            <IconButton icon="close" label="Close" onClick={close} />
            <h1>New game</h1>
          </div>

          <Pick label="Players">
            {PLAYER_COUNTS.map((count) => (
              <button
                key={count}
                type="button"
                className="play-chip"
                aria-pressed={playerCount === count}
                onClick={() => setPlayerCount(count)}
              >
                {count}
              </button>
            ))}
          </Pick>

          <Pick label="Life">
            {LIFE_PRESETS.map((life) => (
              <button
                key={life}
                type="button"
                className="play-chip"
                aria-pressed={!typing && startingLife === life}
                onClick={() => {
                  setTyping(false);
                  setStartingLife(life);
                }}
              >
                {life}
              </button>
            ))}
            <input
              className={`play-chip play-chip--other${other ? ' play-chip--on' : ''}`}
              aria-label="Other life"
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              autoComplete="off"
              enterKeyHint="done"
              placeholder="Other"
              value={typing ? typed : isLifePreset(startingLife) ? '' : String(startingLife)}
              onFocus={() => {
                setTyped(isLifePreset(startingLife) ? '' : String(startingLife));
                setTyping(true);
              }}
              onChange={(event) => typeLife(event.target.value)}
              onBlur={() => setTyping(false)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') event.currentTarget.blur();
              }}
            />
          </Pick>

          <Pick label="Facing">
            {FACINGS.map((way) => (
              <button
                key={way}
                type="button"
                className="play-chip play-chip--facing"
                aria-pressed={facing === way}
                onClick={() => setFacing(way)}
              >
                <FacingGlyph facing={way} />
                {FACING_LABELS[way]}
              </button>
            ))}
          </Pick>
        </div>

        <div className="play-setup__right">
          {sameTable && sameTable.length > 0 && onSameTable ? (
            <button type="button" className="play-again" onClick={onSameTable}>
              <AvatarStack people={sameTable} />
              <span className="play-again__words">Same table</span>
              <Icon name="next" size={16} className="play-again__next" />
            </button>
          ) : null}

          <div className="play-setup__stage">
            <TablePreview playerCount={playerCount} life={startingLife} facing={facing} />
          </div>

          <div className="play-setup__foot">
            {isQuickPlay ? (
              <Button className="play-setup__go" onClick={() => onComplete(playerCount, startingLife, facing)}>
                Start
              </Button>
            ) : (
              <>
                <Button variant="ghost" className="play-setup__skip" onClick={() => onComplete(playerCount, startingLife, facing, true)}>
                  Skip seats
                </Button>
                <Button className="play-setup__go" onClick={() => onComplete(playerCount, startingLife, facing)}>
                  Choose seats
                </Button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default GameSetup;
