import {
  SHAPE_RING,
  styleColourRing,
  styleIdentity,
  styleRead,
  styleShape,
  styleStandouts,
  styleStrategies,
  type PlayerStyle,
  type ShapeSpoke,
  type StyleStrategy,
} from '@podpal/core';
import { useQuery } from '@tanstack/react-query';

import { usePod } from '../../contexts/PodContext';
import { powerApi } from '../../services/api';
import { podKey } from '../../services/queryCache';
import { EmptyState, LoadFailed, Loading } from '../../ui';

interface ProfileStyleProps {
  playerId: string;
  /** Their first name, for the key on someone else's page */
  playerName?: string;
  /** The viewer, whose shape sits over theirs on someone else's page */
  viewerId?: string | null;
  className?: string;
}

/** How a player builds, from their listed decks: the read, their Shape against the pod, the traits furthest from
 *  it, and their decks' colours and strategies. On someone else's page the viewer's shape and numbers sit beside
 *  theirs. */
export function ProfileStyle({ playerId, playerName, viewerId, className }: ProfileStyleProps) {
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
      {read.sub ? <p className="mt-1.5 type-body text-text-secondary">{read.sub}</p> : null}
      <Shape spokes={spokes} comparing={comparing} name={playerName} />
      <MostDifferent style={style} mine={viewer} />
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

const STRATEGY_FILL: Record<StyleStrategy, string> = {
  combo: 'var(--color-rarity-mythic)',
  control: 'var(--color-mana-u)',
  creatures: 'var(--color-mana-g)',
  big_mana: 'var(--color-rarity-rare)',
  midrange: 'var(--color-mana-c)',
};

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
  const identity = styleIdentity(style.decks);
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
        <svg viewBox="0 0 150 150" className="me-style-ring" role="img" aria-label={identity ? `${identity.name}, ${identity.count} of ${identity.of}` : undefined}>
          {ring.map((part) => (
            <path key={part.color} d={arc(part.start, part.end)} stroke={`var(--color-mana-${part.color.toLowerCase()})`} />
          ))}
          {identity ? (
            <>
              <text x="75" y="74" textAnchor="middle" className="me-style-ring__name">
                {identity.name}
              </text>
              <text x="75" y="91" textAnchor="middle" className="me-style-ring__count">
                {identity.count} of {identity.of}
              </text>
            </>
          ) : null}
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
