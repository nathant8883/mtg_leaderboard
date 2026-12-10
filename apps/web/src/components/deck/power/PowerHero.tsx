import {
  bandLine,
  powerLandFrame,
  powerRank,
  powerText,
  type BandDot,
  type BracketSource,
  type DeckPower,
  type PowerPreconMark,
} from '@podpal/core';
import { Link } from 'react-router-dom';

import { routes } from '../../../routes';
import { BracketBand, Gem, Icon } from '../../../ui';
import { useLandingTime, type LandingClock } from './landing';

interface PowerHeroProps {
  power: DeckPower & { power: number };
  /** The rules bracket; null with no list */
  rules: number | null;
  dots: readonly BandDot[];
  precons: PowerPreconMark | null;
  sources: readonly BracketSource[];
  sourceUrl?: string | null;
  deckId: string;
  clock: LandingClock;
  onExplain: () => void;
}

/** The score and its place, the band it lands in, and the bracket under it. */
export function PowerHero({ power, rules, dots, precons, sources, sourceUrl, deckId, clock, onExplain }: PowerHeroProps) {
  const t = useLandingTime(clock);
  const frame = t != null ? powerLandFrame(t, power.power) : null;
  const rank = powerRank(power.rank);
  const line = bandLine(power.power, rules);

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

      <BracketBand
        className="stats-power-band"
        size="m"
        value={power.power}
        lit={line.bracket}
        dots={dots}
        mark={precons?.median}
        elapsed={t}
      />

      <div className="stats-power-bline" style={frame ? { opacity: frame.line } : undefined}>
        {line.bracket != null ? (
          <>
            <b>Bracket {line.bracket}</b>
            <span>{line.name}</span>
            {line.playsLike != null ? <span className="stats-power-bline__plays">· plays like {line.playsLike}</span> : null}
          </>
        ) : (
          <b>No bracket</b>
        )}
        {sources.length > 0 ? (
          <span className="stats-power-bline__sources">
            {sources.map((source) => {
              const words = (
                <>
                  <Icon name="link" size={14} />
                  <span>{source.label}</span>
                  <span className="sr-only">bracket</span>
                  <b>{source.bracket}</b>
                </>
              );
              return sourceUrl ? (
                <a key={source.key} href={sourceUrl} target="_blank" rel="noreferrer">
                  {words}
                </a>
              ) : (
                <span key={source.key}>{words}</span>
              );
            })}
          </span>
        ) : null}
      </div>
    </div>
  );
}
