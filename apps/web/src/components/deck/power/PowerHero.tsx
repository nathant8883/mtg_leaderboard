import { powerBand, powerLandFrame, powerRank, powerText, type DeckPower, type PowerPreconMark } from '@podpal/core';
import { Link } from 'react-router-dom';

import { routes } from '../../../routes';
import { BracketBand, Gem } from '../../../ui';
import { useLandingTime, type LandingClock } from './landing';

interface PowerHeroProps {
  power: DeckPower & { power: number };
  precons: PowerPreconMark | null;
  deckId: string;
  clock: LandingClock;
  onExplain: () => void;
}

/** The score and its place, the band with the bracket it plays at lit, and that bracket under it. */
export function PowerHero({ power, precons, deckId, clock, onExplain }: PowerHeroProps) {
  const t = useLandingTime(clock);
  const frame = t != null ? powerLandFrame(t, power.power) : null;
  const rank = powerRank(power.rank);
  const plays = powerBand(power.power);

  return (
    <div className="stats-power-hero">
      <div className="stats-power-score">
        <button type="button" className="stats-power-score__value stats-power-tap" onClick={onExplain}>
          <b>{powerText(frame ? frame.value : power.power)}</b>
          <span>Power</span>
        </button>
        {rank ? (
          <Link
            className="stats-power-rank"
            to={routes.power(deckId)}
            style={frame ? { opacity: frame.rank, transform: `translateY(${frame.rankRise}px)` } : undefined}
          >
            <b>
              {rank.rarity ? <Gem rarity={rank.rarity} /> : null}
              {rank.text}
            </b>
            <span>of {power.ranked_of} decks</span>
          </Link>
        ) : null}
      </div>

      <BracketBand className="stats-power-band" size="m" caret={power.power} lit={plays} mark={precons?.median} elapsed={t} />

      <div className="stats-power-bline" style={frame ? { opacity: frame.line } : undefined}>
        <b>Bracket {plays}</b>
      </div>
    </div>
  );
}
