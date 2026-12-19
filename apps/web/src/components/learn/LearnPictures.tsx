import { LEARN_TRACK_CALLS, type LearnPanelKey } from '@podpal/core';
import type { CSSProperties } from 'react';

import { ArtThumb, BracketBand, HandOfCards, Icon, Knot } from '../../ui';

/**
 * The pictures of How PodPal works (docs/design/v2/screens/learn.html), drawn on tokens. They are
 * drawings of the app, not the app: nothing in them can be pressed, and no player or deck is named.
 * `art` is commander art, most played first; where there is none a seat or a row is left plain.
 */
export function LearnPicture({ panel, art }: { panel: LearnPanelKey; art: readonly string[] }) {
  switch (panel) {
    case 'pod':
      return <PodPicture art={art} />;
    case 'start':
      return <StartPicture />;
    case 'track':
      return <TrackPicture />;
    case 'stats':
      return <StatsPicture art={art[1] ?? art[0] ?? null} />;
    case 'power':
      return <PowerPicture />;
    case 'events':
      return <EventsPicture art={[0, 1, 2].map((i) => art[4 + i] ?? art[i] ?? null)} />;
  }
}

const artStyle = (src: string | null | undefined): CSSProperties | undefined => (src ? { backgroundImage: `url("${src}")` } : undefined);

/** 1. A round table: the knot, four seats of commander art, yours ringed in the accent */
const SEATS = [
  { left: '50%', top: '0%' },
  { left: '100%', top: '50%' },
  { left: '50%', top: '100%' },
  { left: '0%', top: '50%' },
];

function PodPicture({ art }: { art: readonly string[] }) {
  return (
    <div className="learn-table" aria-hidden="true">
      <Knot className="learn-table__knot" />
      {SEATS.map((seat, index) => (
        <i
          key={index}
          className={index === 0 ? 'learn-table__seat learn-table__seat--me' : 'learn-table__seat'}
          style={{ ...seat, ...artStyle(art[index]) }}
        />
      ))}
    </div>
  );
}

/** 2. New game's first choices over the tab bar, the disc ringed and tapped */
function StartPicture() {
  return (
    <div aria-hidden="true">
      <div className="learn-new">
        <div className="learn-new__label">Players</div>
        <div className="learn-new__row">
          {[2, 3, 4, 5, 6].map((n) => (
            <span key={n} className={n === 4 ? 'learn-new__cell learn-new__cell--on' : 'learn-new__cell'}>
              {n}
            </span>
          ))}
        </div>
        <div className="learn-new__label">Life</div>
        <div className="learn-new__row learn-new__row--life">
          {[20, 30, 40].map((n) => (
            <span key={n} className={n === 40 ? 'learn-new__cell learn-new__cell--on' : 'learn-new__cell'}>
              {n}
            </span>
          ))}
        </div>
      </div>
      <div className="learn-bar">
        <Icon name="globe" />
        <span className="learn-bar__disc">
          <HandOfCards />
        </span>
        <Icon name="profile" />
      </div>
      <i className="learn-tap learn-tap--disc" />
    </div>
  );
}

/** 3. A sketch of the table: four flat panels, the far two upside down, the centre button; the key under it */
const LIFE = [
  { life: 38, mana: 'u', far: true },
  { life: 40, mana: 'g', far: true },
  { life: 33, mana: 'r', far: false },
  { life: 29, mana: 'w', far: false },
];

function TrackPicture() {
  return (
    <>
      <div className="learn-sketch" aria-hidden="true">
        {LIFE.map((seat) => (
          <span key={seat.mana} className={`learn-sketch__seat learn-sketch__seat--${seat.mana}${seat.far ? ' learn-sketch__seat--far' : ''}`}>
            <em className="learn-sketch__pm learn-sketch__pm--l">−</em>
            {seat.life}
            <em className="learn-sketch__pm learn-sketch__pm--r">+</em>
          </span>
        ))}
        <i className="learn-sketch__centre" />
      </div>
      <i className="learn-tap learn-tap--centre" aria-hidden="true" />
      <dl className="learn-calls">
        {LEARN_TRACK_CALLS.map((call) => (
          <div key={call.gesture} className="learn-calls__row">
            <dt className={call.accent ? 'learn-calls__key learn-calls__key--accent' : 'learn-calls__key'}>{call.gesture}</dt>
            <dd className="learn-calls__does">{call.does}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}

/** 4. Win rate by table size, a trend line, a rival head to head */
const BY_SIZE = [
  { players: 3, rate: 40, bar: 64, best: true },
  { players: 4, rate: 18, bar: 30, best: false },
  { players: 5, rate: 27, bar: 44, best: false },
];

function StatsPicture({ art }: { art: string | null }) {
  return (
    <div className="learn-stats" aria-hidden="true">
      <div className="learn-stats__title">Win rate</div>
      {BY_SIZE.map((row) => (
        <div key={row.players} className="learn-stats__bar">
          <span>{row.players} players</span>
          <span className="learn-stats__track">
            <i className={row.best ? 'learn-stats__fill learn-stats__fill--best' : 'learn-stats__fill'} style={{ width: `${row.bar}%` }} />
          </span>
          <span className="learn-stats__value">{row.rate}%</span>
        </div>
      ))}

      <div className="learn-stats__title learn-stats__title--trend">Trend</div>
      <svg className="learn-stats__trend" viewBox="0 0 300 64" fill="none">
        <path d="M0 46 L30 40 L52 22 L74 30 L98 26 L122 38 L150 32 L176 44 L200 36 L226 40 L252 24 L276 28 L296 16" />
        <circle cx="296" cy="16" r="4" />
      </svg>

      <div className="learn-stats__title learn-stats__title--rivals">Rivals</div>
      <div className="learn-stats__rival">
        <ArtThumb src={art} width={34} />
        <span className="learn-stats__h2h">Head to head</span>
        <b className="learn-stats__record">6–4</b>
      </div>
    </div>
  );
}

/** 5. 7.3 Power, the bracket band lit on 4, Deck list + Results = Power */
function PowerPicture() {
  return (
    <div className="learn-power" aria-hidden="true">
      <div className="learn-power__big">7.3</div>
      <div className="learn-power__cap">Power</div>
      <BracketBand size="m" lit={4} className="mt-[30px]" />
      <div className="learn-power__parts">
        <div className="learn-power__part">
          <b>6.1</b>
          <span>Deck list</span>
        </div>
        <span>+</span>
        <div className="learn-power__part learn-power__part--gain">
          <b>+1.2</b>
          <span>Results</span>
        </div>
        <span>=</span>
        <div className="learn-power__part learn-power__part--sum">
          <b>7.3</b>
          <span>Power</span>
        </div>
      </div>
    </div>
  );
}

/** 6. A game night card and a tournament's standings */
const STANDINGS = [
  { place: 1, bar: 86, points: 11 },
  { place: 2, bar: 64, points: 8 },
  { place: 3, bar: 48, points: 6 },
];

function EventsPicture({ art }: { art: readonly (string | null)[] }) {
  return (
    <div className="learn-events" aria-hidden="true">
      <div className="learn-night">
        <div className="learn-night__head">
          <span className="learn-night__date">
            <span>FRI</span>
            <b>20</b>
          </span>
          <div className="min-w-0">
            <b className="learn-night__name">Game night</b>
            <span className="learn-night__when">7:00 pm · 4h</span>
          </div>
        </div>
        <div className="learn-night__rsvp">
          <span className="learn-night__answer learn-night__answer--on">Going</span>
          <span className="learn-night__answer">Maybe</span>
          <span className="learn-night__answer">Can’t</span>
        </div>
      </div>

      <div className="learn-tour">
        <div className="learn-tour__title">
          <Icon name="medal" size={18} className="text-accent" />
          Tournament
        </div>
        {STANDINGS.map((row, index) => (
          <div key={row.place} className="learn-tour__row">
            <span className={row.place === 1 ? 'learn-tour__place learn-tour__place--first' : 'learn-tour__place'}>{row.place}</span>
            <ArtThumb src={art[index]} width={30} />
            <span className="learn-tour__track">
              <i className={row.place === 1 ? 'learn-tour__fill learn-tour__fill--first' : 'learn-tour__fill'} style={{ width: `${row.bar}%` }} />
            </span>
            <span className="learn-tour__points">{row.points}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
