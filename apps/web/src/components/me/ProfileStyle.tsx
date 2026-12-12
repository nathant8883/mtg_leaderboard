import {
  powerLeft,
  powerText,
  styleColours,
  styleConstruction,
  styleIdentity,
  styleLines,
  stylePower,
  styleRead,
  styleStrategies,
  type PlayerStyle,
  type StyleConstructionRow,
  type StyleLine,
  type StyleStrategy,
} from '@podpal/core';
import { useQuery } from '@tanstack/react-query';
import type { CSSProperties } from 'react';

import { usePod } from '../../contexts/PodContext';
import { powerApi } from '../../services/api';
import { podKey } from '../../services/queryCache';
import { BracketBand, EmptyState, LoadFailed, Loading, ManaPips } from '../../ui';

interface ProfileStyleProps {
  playerId: string;
  /** Their first name, for the key on someone else's page */
  playerName?: string;
  /** The viewer, whose dot sits beside theirs on someone else's page */
  viewerId?: string | null;
  className?: string;
}

const percent = (place: number) => `${Math.round(place * 1000) / 10}%`;

/** How a player builds, from their listed decks: the read, Speed and Interaction against the pod, their strategies
 *  and their colours. On someone else's page the viewer's dot sits on the same lines. */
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
  const lines = styleLines(style, mine.data ?? null);
  const comparing = lines.some((line) => line.mine != null);

  return (
    <div className={className}>
      <h2 className="type-display-l">{read.title}</h2>
      {read.sub ? <p className="mt-1.5 type-body text-text-secondary">{read.sub}</p> : null}

      <div className="me-style-key">
        {comparing ? (
          <span>
            <i className="me-style-pin me-style-pin--them" />
            {playerName}
          </span>
        ) : null}
        <span>
          <i className="me-style-pin me-style-pin--me" />
          You
        </span>
        <span>
          <i className="me-style-pin me-style-pin--pod" />
          Pod
        </span>
      </div>
      {lines.map((line) => (
        <StyleLineRow key={line.key} line={line} you={comparing ? line.mine : line.theirs} them={comparing ? line.theirs : null} name={playerName} />
      ))}

      <Power style={style} mine={mine.data ?? null} name={playerName} />
      <Construction style={style} mine={mine.data ?? null} name={playerName} />
      <Strategies style={style} />
      <Colours style={style} />
    </div>
  );
}

function StyleLineRow({ line, you, them, name }: { line: StyleLine; you: number | null; them: number | null; name?: string }) {
  const label = [
    them != null ? `${name ?? 'Them'} ${Math.round(them * 100)}` : null,
    you != null ? `You ${Math.round(you * 100)}` : null,
    `Pod ${Math.round(line.pod * 100)}`,
  ]
    .filter(Boolean)
    .join(', ');
  return (
    <div className="me-style-line">
      <div className="type-title">{line.label}</div>
      <div className="me-style-track" role="img" aria-label={`${line.label}, ${line.low} to ${line.high}: ${label}`}>
        {them == null && you != null ? <span className="me-style-fill" style={{ width: percent(you) }} /> : null}
        <i className="me-style-pin me-style-pin--pod" style={{ left: percent(line.pod) }} />
        {you != null ? <i className="me-style-pin me-style-pin--me" style={{ left: percent(you) }} /> : null}
        {them != null ? <i className="me-style-pin me-style-pin--them" style={{ left: percent(them) }} /> : null}
      </div>
      <div className="me-style-ends type-caption">
        <span>{line.low}</span>
        <span>{line.high}</span>
      </div>
    </div>
  );
}

function Power({ style, mine, name }: { style: PlayerStyle; mine: PlayerStyle | null; name?: string }) {
  const power = stylePower(style, mine);
  if (!power) return null;
  const figures = [
    { key: 'theirs', value: power.theirs, label: power.mine != null ? (name ?? 'Them') : 'Deck list', tone: '' },
    ...(power.mine != null ? [{ key: 'mine', value: power.mine, label: 'You', tone: 'me-style-fig--me' }] : []),
    { key: 'pod', value: power.pod, label: 'Pod', tone: 'me-style-fig--pod' },
  ];
  const comparing = power.mine != null;
  return (
    <section className="mt-[30px]">
      <h3 className="type-display-s">Power</h3>
      <div className="me-style-figs">
        {figures.map((figure) => (
          <div key={figure.key} className={figure.tone}>
            <b>{powerText(figure.value)}</b>
            <span>{figure.label}</span>
          </div>
        ))}
      </div>
      <BracketBand className="mt-5">
        <div className="me-style-onband">
          <span
            className={`me-style-range${comparing ? ' me-style-range--them' : ''}`}
            style={{ left: `${powerLeft(power.low)}%`, width: `${powerLeft(power.high) - powerLeft(power.low)}%` }}
          />
          <i className="me-style-pin me-style-pin--pod" style={{ left: `${powerLeft(power.pod)}%` }} />
          {comparing ? <i className="me-style-pin me-style-pin--me" style={{ left: `${powerLeft(power.mine!)}%` }} /> : null}
          <i className={`me-style-pin ${comparing ? 'me-style-pin--them' : 'me-style-pin--me'}`} style={{ left: `${powerLeft(power.theirs)}%` }} />
        </div>
      </BracketBand>
    </section>
  );
}

function Construction({ style, mine, name }: { style: PlayerStyle; mine: PlayerStyle | null; name?: string }) {
  const rows = styleConstruction(style, mine);
  if (rows.length === 0) return null;
  return (
    <section className="mt-[30px]">
      <h3 className="type-display-s">Construction</h3>
      <div className="me-style-build">
        {rows.map((row) => (
          <ConstructionRow key={row.key} row={row} name={name} />
        ))}
      </div>
    </section>
  );
}

function ConstructionRow({ row, name }: { row: StyleConstructionRow; name?: string }) {
  const comparing = row.mine != null;
  const said = [comparing ? `${name ?? 'Them'} ${row.theirs}` : row.theirs, comparing ? `you ${row.mine}` : null, `pod ${row.pod}`].filter(Boolean).join(', ');
  return (
    <div className={`me-style-build__row${row.dim ? ' me-style-build__row--dim' : ''}`} role="group" aria-label={`${row.label}: ${said}`}>
      <div className="me-style-build__line" aria-hidden="true">
        <span>{row.label}</span>
        <b>{row.theirs}</b>
        {comparing ? <b className="me-style-build__me">{row.mine}</b> : null}
        <small>pod {row.pod}</small>
      </div>
      <div className="me-style-build__track" aria-hidden="true">
        <i className="me-style-pin me-style-pin--pod" style={{ left: percent(row.podPlace) }} />
        {comparing ? <i className="me-style-pin me-style-pin--me" style={{ left: percent(row.minePlace!) }} /> : null}
        <i className={`me-style-pin ${comparing ? 'me-style-pin--them' : 'me-style-pin--me'}`} style={{ left: percent(row.theirsPlace) }} />
      </div>
    </div>
  );
}

const STRATEGY_FILL: Record<StyleStrategy, string> = {
  combo: 'var(--color-rarity-mythic)',
  control: 'var(--color-mana-u)',
  creatures: 'var(--color-mana-g)',
  big_mana: 'var(--color-rarity-rare)',
  midrange: 'var(--color-text-tertiary)',
};

function Strategies({ style }: { style: PlayerStyle }) {
  const rows = styleStrategies(style.decks);
  const total = style.decks.length;
  return (
    <section className="mt-[30px]">
      <div className="me-style-head">
        <h3 className="type-display-s">Strategy</h3>
        <span className="type-label text-text-secondary">
          {total} {total === 1 ? 'deck' : 'decks'}
        </span>
      </div>
      <div className="me-style-mix" role="img" aria-label={rows.map((row) => `${row.label} ${row.count}`).join(', ')}>
        {rows.map((row) => (
          <span key={row.key} style={{ flex: row.count, background: STRATEGY_FILL[row.key] } as CSSProperties}>
            {row.count / total >= 0.2 ? row.label : null}
          </span>
        ))}
      </div>
      <div className="me-style-legend">
        {rows.map((row) => (
          <div key={row.key}>
            <i style={{ background: STRATEGY_FILL[row.key] }} />
            <span>{row.label}</span>
            <b>{row.count}</b>
          </div>
        ))}
      </div>
    </section>
  );
}

function Colours({ style }: { style: PlayerStyle }) {
  const counts = styleColours(style.decks);
  const total = style.decks.length;
  const identity = styleIdentity(style.decks);
  return (
    <section className="mt-[30px]">
      <h3 className="type-display-s">Colours</h3>
      <div className="me-style-cols">
        {counts.map(({ color, count }) => (
          <div key={color}>
            <small>{count}</small>
            <span className={`stats-mana-${color.toLowerCase()}`} style={{ height: `${Math.max(4, (count / total) * 72)}px` }} />
            <ManaPips colors={color} size={22} />
          </div>
        ))}
      </div>
      {identity ? (
        <div className="me-style-identity">
          {identity.colors.length > 0 ? <ManaPips colors={identity.colors.join('')} size={20} /> : null}
          <b>{identity.name}</b>
          <span>
            {identity.count} of {identity.of} decks
          </span>
        </div>
      ) : null}
    </section>
  );
}
