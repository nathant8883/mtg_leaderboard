import {
  cardImageUrl,
  SHAPE_RING,
  STYLE_TYPES,
  styleBetween,
  styleColourRing,
  styleCommanders,
  styleSalt,
  styleSynergy,
  styleTypes,
  styleRead,
  styleShape,
  styleStandouts,
  styleStrategies,
  type PlayerStyle,
  type ShapeSpoke,
  type StyleStrategy,
  type StyleTypeKey,
} from '@podpal/core';
import { useQuery } from '@tanstack/react-query';

import { usePod } from '../../contexts/PodContext';
import { powerApi } from '../../services/api';
import { podKey } from '../../services/queryCache';
import { CardFace, EmptyState, LoadFailed, Loading } from '../../ui';

interface ProfileStyleProps {
  playerId: string;
  /** Their first name, for the key on someone else's page */
  playerName?: string;
  /** The viewer, whose shape sits over theirs on someone else's page */
  viewerId?: string | null;
  /** Tapping the commanders under the read: to their decks */
  onCommanders?: () => void;
  className?: string;
}

/** How a player builds, from their listed decks: the read, their Shape against the pod, the traits furthest from
 *  it, and their decks' colours and strategies. On someone else's page the viewer's shape and numbers sit beside
 *  theirs. */
export function ProfileStyle({ playerId, playerName, viewerId, onCommanders, className }: ProfileStyleProps) {
  const { currentPod } = usePod();
  const podId = currentPod?.id;
  const other = viewerId && viewerId !== playerId ? viewerId : null;
  const theirs = useQuery({ queryKey: podKey(podId, 'style', playerId), queryFn: () => powerApi.style(playerId) });
  const mine = useQuery({ queryKey: podKey(podId, 'style', other), queryFn: () => powerApi.style(other!), enabled: other != null });

  if (theirs.isPending) return <Loading className={`min-h-0 py-10 ${className ?? ''}`} />;
  if (theirs.isError || !theirs.data) return <LoadFailed onRetry={() => void theirs.refetch()} className={className} />;

  const style = theirs.data;
  const read = styleRead(style);
  if (!read) return <EmptyState icon="list" title="No listed decks" className={className} />;
  const viewer = mine.data ?? null;
  const spokes = styleShape(style, viewer);
  const comparing = spokes.some((spoke) => spoke.mine != null);

  return (
    <div className={className}>
      <h2 className="type-display-l">{read.title}</h2>
      <Commanders style={style} comparing={other != null} onPress={onCommanders} />
      <Shape spokes={spokes} comparing={comparing} name={playerName} />
      <MostDifferent style={style} mine={viewer} />
      <InThe99 style={style} mine={viewer} name={playerName} />
      <Synergy style={style} mine={viewer} />
      <Salt style={style} mine={viewer} />
      <Decks style={style} />
    </div>
  );
}

// The Shape's drawing: 350 wide, the radar's radius 92 about (175, 170), its labels 16 beyond the rim
const SIZE = 350;
const HEIGHT = 345;
const CX = 175;
const CY = 170;
const R = 92;

function spokeAngle(index: number, count: number) {
  return -Math.PI / 2 + (index * 2 * Math.PI) / count;
}

function outline(spokes: ShapeSpoke[], reach: (spoke: ShapeSpoke) => number) {
  return spokes
    .map((spoke, i) => {
      const a = spokeAngle(i, spokes.length);
      const r = reach(spoke) * R;
      return `${(CX + r * Math.cos(a)).toFixed(1)},${(CY + r * Math.sin(a)).toFixed(1)}`;
    })
    .join(' ');
}

// Labels long enough to wrap
const WRAP: Record<string, string[]> = {
  game_changers: ['Game', 'Changers'],
  combo_odds: ['Combo by', 'turn 6'],
  free_interaction: ['Free', 'interaction'],
  ramp: ['Cheap', 'ramp'],
};

function Shape({ spokes, comparing, name }: { spokes: ShapeSpoke[]; comparing: boolean; name?: string }) {
  const said = spokes.map((spoke) => (spoke.value ? `${spoke.label} ${spoke.value}` : spoke.label)).join(', ');
  return (
    <section className="mt-[26px]">
      <h3 className="type-display-s">Shape</h3>
      {comparing ? (
        <div className="me-style-key">
          <span>
            <i className="me-style-swatch me-style-swatch--them" />
            {name}
          </span>
          <span>
            <i className="me-style-swatch me-style-swatch--me" />
            You
          </span>
        </div>
      ) : null}
      <svg className="me-style-radar" viewBox={`0 0 ${SIZE} ${HEIGHT}`} role="img" aria-label={said}>
        <circle cx={CX} cy={CY} r={R} className="me-style-radar__rim" />
        <circle cx={CX} cy={CY} r={SHAPE_RING * R} className="me-style-radar__pod" />
        {spokes.map((spoke, i) => {
          const a = spokeAngle(i, spokes.length);
          return <line key={spoke.key} x1={CX} y1={CY} x2={CX + R * Math.cos(a)} y2={CY + R * Math.sin(a)} className="me-style-radar__spoke" />;
        })}
        {comparing ? (
          <>
            <polygon points={outline(spokes, (s) => s.theirs)} className="me-style-radar__them" />
            <polygon points={outline(spokes, (s) => s.mine ?? SHAPE_RING)} className="me-style-radar__mine" />
          </>
        ) : (
          <polygon points={outline(spokes, (s) => s.theirs)} className="me-style-radar__own" />
        )}
        <text x={CX} y={CY + 4} textAnchor="middle" className="me-style-radar__podword">
          Pod
        </text>
        {spokes.map((spoke, i) => {
          const a = spokeAngle(i, spokes.length);
          const x = CX + (R + 16) * Math.cos(a);
          const y = CY + (R + 16) * Math.sin(a);
          const anchor = Math.abs(Math.cos(a)) < 0.3 ? 'middle' : Math.cos(a) > 0 ? 'start' : 'end';
          const dy = y < CY - 20 ? -4 : y > CY + 20 ? 10 : 3;
          const words = WRAP[spoke.key] ?? [spoke.label];
          return (
            <g key={spoke.key} className={spoke.standout ? 'me-style-radar__label me-style-radar__label--out' : 'me-style-radar__label'}>
              {words.map((word, j) => (
                <text key={word} x={x} y={y + dy + j * 13} textAnchor={anchor}>
                  {word}
                </text>
              ))}
              {spoke.value ? (
                <text x={x} y={y + dy + words.length * 13 + 2} textAnchor={anchor} className="me-style-radar__value">
                  {spoke.value}
                </text>
              ) : null}
            </g>
          );
        })}
      </svg>
    </section>
  );
}

function MostDifferent({ style, mine }: { style: PlayerStyle; mine: PlayerStyle | null }) {
  const rows = styleStandouts(style, mine);
  if (rows.length === 0) return null;
  return (
    <section className="mt-[22px]">
      <h3 className="type-display-s">Most different</h3>
      <div className="me-style-most">
        {rows.map((row) => (
          <div key={row.key} className="me-style-most__row">
            <span className={`me-style-most__arrow${row.up ? '' : ' me-style-most__arrow--down'}`} aria-hidden="true">
              <svg viewBox="0 0 10 10">
                <polygon points={row.up ? '5,2 9,8 1,8' : '1,2 9,2 5,8'} />
              </svg>
            </span>
            <span className="me-style-most__words">{row.words}</span>
            <span className="me-style-most__figures">
              <b>
                {row.mine != null ? <em>{row.mine}</em> : null}
                {row.theirs}
              </b>
              <small>pod {row.pod}</small>
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}

function Commanders({ style, comparing, onPress }: { style: PlayerStyle; comparing: boolean; onPress?: () => void }) {
  const { arts, more } = styleCommanders(style.decks);
  if (arts.length === 0) return null;
  const faces = (
    <>
      {arts.map((art, i) => (
        <span key={art.deckId} style={{ backgroundImage: `url(${art.url})`, zIndex: 20 - i }} />
      ))}
      {more > 0 ? <b>+{more}</b> : null}
    </>
  );
  const tone = comparing ? 'me-style-cmdz me-style-cmdz--them' : 'me-style-cmdz';
  return onPress ? (
    <button type="button" className={tone} onClick={onPress} aria-label="Decks">
      {faces}
    </button>
  ) : (
    <div className={tone} aria-hidden="true">
      {faces}
    </div>
  );
}

const TYPE_FILL: Record<StyleTypeKey, string> = {
  lands: 'var(--color-mana-b)',
  creatures: 'var(--color-mana-g)',
  spells: 'var(--color-mana-u)',
  artifacts: 'var(--color-mana-c)',
  enchantments: 'var(--color-mana-w)',
  planeswalkers: 'var(--color-rarity-mythic)',
};

function Waffle({ cells, small }: { cells: StyleTypeKey[]; small?: boolean }) {
  return (
    <div className={small ? 'me-style-waffle me-style-waffle--s' : 'me-style-waffle'} aria-hidden="true">
      {cells.map((key, i) => (
        <i key={i} style={{ background: TYPE_FILL[key] }} />
      ))}
    </div>
  );
}

function InThe99({ style, mine, name }: { style: PlayerStyle; mine: PlayerStyle | null; name?: string }) {
  const types = styleTypes(style, mine);
  if (!types || types.theirs.length === 0) return null;
  const comparing = types.mine != null;
  const said = types.rows.map((row) => `${row.label} ${row.theirs}${row.mine ? `, you ${row.mine}` : ''}, pod ${row.pod}`).join('; ');
  return (
    <section className="mt-[34px]" aria-label={`In the 99: ${said}`}>
      <h3 className="type-display-s">In the 99</h3>
      {comparing ? (
        <>
          <Key name={name} />
          <div className="me-style-waffles">
            <div className="me-style-waffles__them">
              <Waffle cells={types.theirs} small />
            </div>
            <div className="me-style-waffles__me">
              <Waffle cells={types.mine!} small />
            </div>
          </div>
        </>
      ) : null}
      <div className={comparing ? 'me-style-99 me-style-99--compare' : 'me-style-99'}>
        {comparing ? null : <Waffle cells={types.theirs} />}
        <div className="me-style-types" aria-hidden="true">
          {types.rows.map((row) => (
            <div key={row.key}>
              <i style={{ background: TYPE_FILL[row.key] }} />
              <span>{STYLE_TYPES.find((t) => t.key === row.key)!.label}</span>
              <b>{row.theirs}</b>
              {comparing ? (
                <>
                  <b className="me-style-types__me">{row.mine}</b>
                  <small>pod {row.pod}</small>
                </>
              ) : (
                <em className={row.up ? 'me-style-types__up' : 'me-style-types__down'}>{row.difference}</em>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Key({ name }: { name?: string }) {
  return (
    <div className="me-style-key">
      <span>
        <i className="me-style-swatch me-style-swatch--them" />
        {name}
      </span>
      <span>
        <i className="me-style-swatch me-style-swatch--me" />
        You
      </span>
    </div>
  );
}

// The Synergy dial: 350 by 222, centred at (175, 168), the track 102 out
const DIAL = { w: 350, h: 222, cx: 175, cy: 168, r: 128 };
function dialPoint(value: number, radius: number) {
  const a = Math.PI * (1 - value);
  return { x: DIAL.cx + radius * Math.cos(a), y: DIAL.cy - radius * Math.sin(a) };
}
function dialArc(radius: number) {
  const a = dialPoint(0, radius);
  const b = dialPoint(1, radius);
  return `M${a.x.toFixed(1)},${a.y.toFixed(1)} A${radius},${radius} 0 0 1 ${b.x.toFixed(1)},${b.y.toFixed(1)}`;
}
const pct = (value: number) => `${Math.round(value * 100)}%`;

function Synergy({ style, mine }: { style: PlayerStyle; mine: PlayerStyle | null }) {
  const dial = styleSynergy(style, mine);
  if (!dial) return null;
  const comparing = dial.mine != null;
  const track = DIAL.r - 26;
  const needle = (value: number, className: string) => {
    const end = dialPoint(value, DIAL.r - 44);
    return <line x1={DIAL.cx} y1={DIAL.cy} x2={end.x} y2={end.y} className={className} />;
  };
  const podAt = dialPoint(dial.pod, track);
  const left = dialPoint(0, track);
  const right = dialPoint(1, track);
  return (
    <section className="mt-[34px]">
      <h3 className="type-display-s">Synergy</h3>
      <div className="me-style-dial" role="img" aria-label={`Synergy ${pct(dial.theirs)}${dial.mine != null ? `, you ${pct(dial.mine)}` : ''}, pod ${pct(dial.pod)}`}>
        <svg viewBox={`0 0 ${DIAL.w} ${DIAL.h}`}>
          <path d={dialArc(track)} className="me-style-dial__track" />
          {Array.from({ length: 9 }, (_, i) => {
            const a = dialPoint((i + 1) / 10, DIAL.r - 36);
            const b = dialPoint((i + 1) / 10, DIAL.r - 16);
            return <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} className="me-style-dial__tick" />;
          })}
          {dial.mineDecks.map((value, i) => {
            const at = dialPoint(value, track);
            return <circle key={i} cx={at.x} cy={at.y} r={4} className="me-style-dial__mine" />;
          })}
          <circle cx={podAt.x} cy={podAt.y} r={9} className="me-style-dial__pod" />
          {comparing ? needle(dial.mine!, 'me-style-dial__needle me-style-dial__needle--me') : null}
          {needle(dial.theirs, comparing ? 'me-style-dial__needle me-style-dial__needle--them' : 'me-style-dial__needle')}
          <circle cx={DIAL.cx} cy={DIAL.cy} r={7} className={comparing ? 'me-style-dial__hub me-style-dial__hub--them' : 'me-style-dial__hub'} />
          <text x={left.x} y={DIAL.cy + 22} textAnchor="middle" className="me-style-dial__end">
            Goodstuff
          </text>
          <text x={right.x} y={DIAL.cy + 22} textAnchor="middle" className="me-style-dial__end">
            On-theme
          </text>
        </svg>
        {dial.decks.map((deck, i) => {
          const at = dialPoint(deck.value, DIAL.r + (i % 2 === 0 ? 8 : 32));
          return (
            <span
              key={deck.deckId}
              className={comparing ? 'me-style-dial__deck me-style-dial__deck--them' : 'me-style-dial__deck'}
              style={{ left: `${(at.x / DIAL.w) * 100}%`, top: `${(at.y / DIAL.h) * 100}%`, backgroundImage: deck.art ? `url(${deck.art})` : undefined }}
            />
          );
        })}
        <div className="me-style-dial__figure">
          <b>{pct(dial.theirs)}</b>
          {comparing ? <b className="me-style-dial__figure-me">{pct(dial.mine!)}</b> : null}
          <span>pod {pct(dial.pod)}</span>
        </div>
      </div>
    </section>
  );
}

function Salt({ style, mine }: { style: PlayerStyle; mine: PlayerStyle | null }) {
  const salt = styleSalt(style, mine);
  if (!salt) return null;
  const comparing = salt.mine != null;
  const pad = (salt.high - salt.low) * 0.06;
  const at = (value: number) => `${styleBetween(value, salt.low - pad, salt.high + pad) * 100}%`;
  return (
    <section className="mt-[34px]">
      <h3 className="type-display-s">Salt</h3>
      <div className="me-style-salt">
        <div className="me-style-salt__top">
          <div className="me-style-salt__figure">
            <b>{salt.theirs.toFixed(1)}</b>
            {comparing ? <span className="me-style-salt__me">{salt.mine!.toFixed(1)}</span> : null}
            <small>pod {salt.pod.toFixed(1)}</small>
          </div>
          {salt.saltiest ? (
            <div className="me-style-salt__card">
              <div>
                <b>{salt.saltiest.name}</b>
                <small>
                  {salt.saltiest.decks} of {salt.saltiest.of} decks
                </small>
              </div>
              <div className="me-style-salt__face">
                <CardFace src={cardImageUrl(salt.saltiest)} name={salt.saltiest.name} />
              </div>
            </div>
          ) : null}
        </div>
        <div className="me-style-salt__strip" aria-hidden="true">
          {salt.podSalts.map((value, i) => (
            <i key={`p${i}`} className="me-style-salt__pod" style={{ left: at(value) }} />
          ))}
          {salt.theirSalts.map((value, i) => (
            <i key={`t${i}`} className={comparing ? 'me-style-salt__their me-style-salt__their--them' : 'me-style-salt__their'} style={{ left: at(value) }} />
          ))}
          {salt.mineSalts.map((value, i) => (
            <i key={`m${i}`} className="me-style-salt__mine" style={{ left: at(value) }} />
          ))}
          <u style={{ left: at(salt.pod) }} />
        </div>
        <div className="me-style-salt__ends" aria-hidden="true">
          <span>{Math.round(salt.low)}</span>
          <span>{Math.round(salt.high)}</span>
        </div>
      </div>
    </section>
  );
}

const STRATEGY_FILL: Record<StyleStrategy, string> = {
  combo: 'var(--color-rarity-mythic)',
  control: 'var(--color-mana-u)',
  creatures: 'var(--color-mana-g)',
  big_mana: 'var(--color-rarity-rare)',
  midrange: 'var(--color-mana-c)',
};

const COLOUR_NAMES: Record<string, string> = { W: 'White', U: 'Blue', B: 'Black', R: 'Red', G: 'Green' };

const RING_R = 62;

function arc(start: number, end: number) {
  // A small gap between colours
  const gap = 0.03;
  const a0 = -Math.PI / 2 + start * 2 * Math.PI + (end - start < 1 ? gap : 0);
  const a1 = -Math.PI / 2 + end * 2 * Math.PI - (end - start < 1 ? gap : 0.0001);
  const large = a1 - a0 > Math.PI ? 1 : 0;
  const point = (a: number) => `${(75 + RING_R * Math.cos(a)).toFixed(1)},${(75 + RING_R * Math.sin(a)).toFixed(1)}`;
  return `M${point(a0)} A${RING_R},${RING_R} 0 ${large} 1 ${point(a1)}`;
}

function Decks({ style }: { style: PlayerStyle }) {
  const ring = styleColourRing(style.decks);
  const strategies = styleStrategies(style.decks);
  const total = style.decks.length;
  return (
    <section className="mt-[34px]">
      <div className="me-style-head">
        <h3 className="type-display-s">Decks</h3>
        <span className="type-label text-text-secondary">
          {total} {total === 1 ? 'deck' : 'decks'}
        </span>
      </div>
      <div className="me-style-decks">
        <svg viewBox="0 0 150 150" className="me-style-ring" role="img" aria-label={ring.map((part) => `${COLOUR_NAMES[part.color]} ${part.count}`).join(', ')}>
          {ring.map((part) => (
            <path key={part.color} d={arc(part.start, part.end)} stroke={`var(--color-mana-${part.color.toLowerCase()})`} />
          ))}
        </svg>
        <div className="me-style-legend">
          {strategies.map((row) => (
            <div key={row.key}>
              <i style={{ background: STRATEGY_FILL[row.key] }} />
              <span>{row.label}</span>
              <b>{row.count}</b>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
