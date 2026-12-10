import {
  PILE_DROP,
  RANK_REVEAL,
  pileDropDelay,
  powerFilters,
  powerPile,
  powerText,
  rankGroups,
  rankRevealDelay,
  type PowerFilter,
  type PowerMove,
  type PowerRankings as Rankings,
} from '@podpal/core';
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

import { useBack } from '../components/events/useBack';
import { useLoad } from '../components/pod-dynamics/useLoad';
import { PowerPile } from '../components/power/PowerPile';
import { useAuth } from '../contexts/AuthContext';
import { routes } from '../routes';
import { powerApi } from '../services/api';
import { ArtThumb, Chip, EmptyState, Group, LoadFailed, Loading, Row, TopBar, useReducedMotion } from '../ui';

/** A narrow phone's map: the pile is laid out no lower than this, so the drop is over by the time it says. */
const NARROW_MAP = 320;

/** The pod's decks by power: the pod map, then the decks by the bracket they play in. `?deck=` scrolls to
 *  the deck it was opened from and tints it. */
export function PowerRankings() {
  const [params] = useSearchParams();
  const from = params.get('deck');
  const { currentPlayer } = useAuth();
  const viewerId = currentPlayer?.id ?? null;
  const back = useBack(routes.stats('decks'));
  const reduced = useReducedMotion();

  const [filter, setFilter] = useState<PowerFilter>('all');
  const [season, setSeason] = useState(false);
  const { data: answer, failed, retry } = useLoad(
    () => powerApi.rankings(season ? 'current' : 'all'),
    [season, currentPlayer?.current_pod_id],
    'power-rankings',
  );
  // The page stays up while the other season loads, so the pins move rather than drop in again
  const [kept, setKept] = useState<Rankings | null>(answer);
  if (answer && answer !== kept) setKept(answer);
  const data = answer ?? kept;

  const groups = data ? rankGroups(data.decks, filter, viewerId, data.precons) : [];
  const preconRow = data?.precons ? (
    <div className="stats-rank-precon">
      <span>Precons</span>
      <b>{powerText(data.precons.median)}</b>
    </div>
  ) : null;

  // The page opening: the pile drops in, then the headers and groups on screen rise in after it
  const list = useRef<HTMLDivElement>(null);
  const [opening, setOpening] = useState(true);
  const [rising, setRising] = useState<number[]>([]);
  const ready = data != null;
  const pileEnd = data
    ? powerPile(data.decks, NARROW_MAP).spots.reduce((end, spot) => Math.max(end, pileDropDelay(spot) + PILE_DROP.run), 0)
    : 0;
  const duration = Math.max(pileEnd, rankRevealDelay(groups.length * 2) + RANK_REVEAL.run);

  useLayoutEffect(() => {
    if (!ready || !list.current || !opening || reduced) return;
    // Opened from a deck the page is about to scroll to it: what rises is what will be on screen there
    const target = from ? list.current.querySelector<HTMLElement>(`[data-deck="${CSS.escape(from)}"]`) : null;
    const at = target?.getBoundingClientRect();
    const shift = at ? Math.max(0, at.top + at.height / 2 - window.innerHeight / 2) : 0;
    const parts = [...list.current.querySelectorAll<HTMLElement>('[data-reveal]')];
    setRising(parts.filter((part) => part.getBoundingClientRect().top - shift < window.innerHeight).map((part) => Number(part.dataset.reveal)));
    // The first answer only: the page opening
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  useEffect(() => {
    if (!ready || !from) return;
    // A frame later, after the shell has put a newly opened page at its top
    const frame = requestAnimationFrame(() => {
      list.current?.querySelector<HTMLElement>(`[data-deck="${CSS.escape(from)}"]`)?.scrollIntoView({ block: 'center' });
    });
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  useEffect(() => {
    if (!ready || !opening) return;
    const timer = window.setTimeout(() => setOpening(false), duration);
    return () => window.clearTimeout(timer);
  }, [ready, opening, duration]);

  const animate = opening && !reduced;
  const reveal = (index: number, className?: string) => {
    const rise = animate && rising.includes(index);
    return {
      'data-reveal': index,
      className: rise ? `${className ?? ''} stats-rank-rise`.trim() : className,
      style: rise ? { animationDelay: `${rankRevealDelay(index)}ms` } : undefined,
    };
  };

  return (
    <>
      <TopBar onBack={back} title="Power" />
      {!data ? (
        failed ? (
          <LoadFailed onRetry={retry} className="mt-5" />
        ) : (
          <Loading className="min-h-0 py-10" />
        )
      ) : (
        <div ref={list}>
          <div className="stats-power-chips">
            {powerFilters().map((f) => (
              <Chip key={f.value} on={filter === f.value} onClick={() => setFilter(f.value)}>
                {f.label}
              </Chip>
            ))}
            {data.current_season ? (
              <Chip on={season} onClick={() => setSeason((on) => !on)}>
                {data.current_season.label}
              </Chip>
            ) : null}
          </div>

          {data.decks.length > 0 ? (
            <PowerPile decks={data.decks} viewerId={viewerId} mineOnly={filter === 'mine'} mark={data.precons?.median} drop={animate} />
          ) : null}

          {groups.length === 0 ? (
            <EmptyState icon="deck" title="No decks yet" className="mt-5" />
          ) : (
            groups.map((group, g) => (
              <Fragment key={group.bracket}>
                <h2 {...reveal(g * 2, 'stats-rank-head')}>
                  <b>{group.title}</b>
                  <span>{group.name}</span>
                  <em>{group.range}</em>
                </h2>
                <Group {...reveal(g * 2 + 1)}>
                  {group.rows.map((row, index) => (
                    <Fragment key={row.deck.deck_id}>
                      {index === group.precon ? preconRow : null}
                      <Row
                        data-deck={row.deck.deck_id}
                        className={row.deck.deck_id === from ? 'stats-power-row--from' : undefined}
                        rank={row.rank}
                        leading={<ArtThumb src={row.deck.commander_image_url} />}
                        title={row.deck.deck_name}
                        sub={
                          <>
                            {row.mine ? <i className="stats-rank-me" aria-hidden="true" /> : null}
                            {row.deck.player_name}
                            {row.listTag ? <span className="stats-rank-tag">{row.listTag}</span> : null}
                          </>
                        }
                        trailing={<RankValue power={row.deck.power} move={row.move} />}
                        to={routes.deck(row.deck.deck_id, 'power')}
                      />
                    </Fragment>
                  ))}
                  {group.precon === group.rows.length ? preconRow : null}
                </Group>
              </Fragment>
            ))
          )}
        </div>
      )}
    </>
  );
}

/** The deck's power, and under it its move since the last game night. */
function RankValue({ power, move }: { power: number; move: PowerMove | null }) {
  return (
    <span className="stats-rank-value">
      <b>{powerText(power)}</b>
      {move ? (
        <small data-up={move.up || undefined} aria-label={`${move.up ? 'Up' : 'Down'} ${move.text}`}>
          <svg width="7" height="6" viewBox="0 0 7 6" aria-hidden="true">
            <path d={move.up ? 'M3.5 0 7 6H0Z' : 'M0 0h7L3.5 6Z'} fill="currentColor" />
          </svg>
          {move.text}
        </small>
      ) : null}
    </span>
  );
}
