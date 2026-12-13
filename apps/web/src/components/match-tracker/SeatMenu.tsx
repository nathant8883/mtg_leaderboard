import type { CSSProperties, ReactNode } from 'react';
import { Castle, Crown, Droplet, Flag, Sparkle, Trophy, Zap } from 'lucide-react';
import { counterOf, SEAT_COUNTERS, type GameCounter, type PlayerGameState, type SeatMenuRoom } from '@podpal/core';
import type { usePressAndHold } from './usePressAndHold';

/** Each counter's glyph and tint (Milo's seat menu) */
const COUNTER_LOOK: Record<GameCounter, { icon: ReactNode; tint: string }> = {
  poison: { icon: <Droplet />, tint: '#4ade80' },
  energy: { icon: <Zap />, tint: '#facc15' },
  experience: { icon: <Sparkle />, tint: '#7dd3fc' },
};

interface SeatMenuProps {
  position: number;
  state: PlayerGameState;
  monarch: boolean;
  initiative: boolean;
  /** The counter in the middle, with − and + */
  counter: GameCounter;
  onCounter: (counter: GameCounter) => void;
  onChange: (counter: GameCounter, delta: number) => void;
  onHolder: (holder: 'monarch' | 'initiative') => void;
  onAltWin: () => void;
  onConcede: () => void;
  room: SeatMenuRoom;
  press: ReturnType<typeof usePressAndHold>;
}

/**
 * A seat's own menu, held open on the seat: it covers the seat and reads for its player. From the
 * edge away from them: Alt win and Concede, the chosen counter, then the counters' tabs.
 */
export function SeatMenu({ position, state, monarch, initiative, counter, onCounter, onChange, onHolder, onAltWin, onConcede, room, press }: SeatMenuProps) {
  const step = (delta: number) => press.getPointerHandlers(`${position}:menu${delta}`, { onStep: () => onChange(counter, delta) });
  return (
    <div className="seat-menu" onClick={(e) => e.stopPropagation()}>
      <div className="seat-menu-body" style={{ '--menu-top': `${room.top}px`, '--menu-bottom': `${room.bottom}px` } as CSSProperties}>
        <div className="seat-menu-row">
          <button type="button" className="seat-menu-act alt" onClick={onAltWin}>
            <Trophy />
            Alt win
          </button>
          <button type="button" className="seat-menu-act" onClick={onConcede}>
            <Flag />
            Concede
          </button>
        </div>

        <div className="seat-menu-mid">
          <button type="button" className={`seat-menu-step${press.isActive(`${position}:menu-1`) ? ' active' : ''}`} aria-label="Less" {...step(-1)}>
            −
          </button>
          <span className="seat-menu-value">
            <span style={{ color: COUNTER_LOOK[counter].tint }}>{COUNTER_LOOK[counter].icon}</span>
            {counterOf(state, counter)}
          </span>
          <button type="button" className={`seat-menu-step${press.isActive(`${position}:menu1`) ? ' active' : ''}`} aria-label="More" {...step(1)}>
            +
          </button>
        </div>

        <div className="seat-menu-row">
          {SEAT_COUNTERS.map((key) => (
            <button
              key={key}
              type="button"
              className={`seat-menu-tab${key === counter ? ' sel' : ''}`}
              aria-pressed={key === counter}
              aria-label={key}
              onClick={() => onCounter(key)}
            >
              <span style={{ color: COUNTER_LOOK[key].tint }}>{COUNTER_LOOK[key].icon}</span>
              {counterOf(state, key)}
            </button>
          ))}
          <button type="button" className={`seat-menu-tab${monarch ? ' held-monarch' : ''}`} aria-pressed={monarch} aria-label="Monarch" onClick={() => onHolder('monarch')}>
            <Crown />
          </button>
          <button type="button" className={`seat-menu-tab${initiative ? ' held-initiative' : ''}`} aria-pressed={initiative} aria-label="Initiative" onClick={() => onHolder('initiative')}>
            <Castle />
          </button>
        </div>
      </div>
    </div>
  );
}

interface SeatCountersProps {
  state: PlayerGameState;
  monarch: boolean;
  initiative: boolean;
  room: SeatMenuRoom;
  /** The seat's turn clock, which the chips keep clear of: the turn's (wide) or a waiting one */
  clock: 'active' | 'waiting' | null;
}

/**
 * A seat's counters, once above zero: chips in the corners of the player's own edge, poison,
 * energy and experience in one, the Monarch and the Initiative in the other. They stack up a row
 * when the edge runs out, and keep to either side of the turn clock.
 */
export function SeatCounters({ state, monarch, initiative, room, clock }: SeatCountersProps) {
  const counts = SEAT_COUNTERS.filter((key) => counterOf(state, key) > 0);
  if (counts.length === 0 && !monarch && !initiative) return null;
  // The corner the centre button covers on the player's own edge: its chips start above it
  const lift = (side: 'left' | 'right') => (room.chipsLift === side ? { bottom: room.bottom } : undefined);
  const clockClass = clock ? ` clock-${clock}` : '';
  return (
    <div className="seat-counters">
      {counts.length > 0 && (
        <div className={`seat-chips left${clockClass}`} style={lift('left')}>
          {counts.map((key) => (
            <span key={key} className={`seat-chip${key === 'poison' && counterOf(state, key) >= 10 ? ' lethal' : ''}`}>
              <span style={{ color: COUNTER_LOOK[key].tint }}>{COUNTER_LOOK[key].icon}</span>
              {counterOf(state, key)}
            </span>
          ))}
        </div>
      )}
      {(monarch || initiative) && (
        <div className={`seat-chips right${clockClass}`} style={lift('right')}>
          {monarch && (
            <span className="seat-chip monarch" aria-label="Monarch">
              <Crown />
            </span>
          )}
          {initiative && (
            <span className="seat-chip initiative" aria-label="Initiative">
              <Castle />
            </span>
          )}
        </div>
      )}
    </div>
  );
}
