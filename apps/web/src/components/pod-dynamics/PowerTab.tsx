import {
  chartDecks,
  findDecks,
  powerDotChart,
  powerFilters,
  powerOpeningMs,
  powerText,
  rankBracketOf,
  rankGroups,
  rankListRows,
  rankRevealDelay,
  type PowerFilter,
  type PowerMove,
  type PowerRankings as Rankings,
  type RankView,
} from '@podpal/core';
import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useSearchParams } from 'react-router-dom';

import { useAuth } from '../../contexts/AuthContext';
import { useSeason } from '../../contexts/SeasonContext';
import { routes } from '../../routes';
import { powerApi } from '../../services/api';
import { ArtThumb, BracketBand, Chip, EmptyState, Group, Icon, IconButton, Input, LoadFailed, Loading, Row, useReducedMotion } from '../../ui';
import { PowerDots } from '../power/PowerDots';
import { PowerLadder } from '../power/PowerLadder';
import { PowerMoveMark } from '../power/PowerMoveMark';
import { useLoad } from './useLoad';

type RankLayout = 'tiles' | 'list';

/** Stats' Power tab: the pod's decks by power, the dot chart over the bracket band (a bracket tapped filters to it),
 *  then each bracket as a ladder of tiles, or the ranked rows. Over the season Stats shows, all time to start. `?deck=` filters to the
 *  deck it was opened from and opens its card. */
export function PowerTab() {
  const [params] = useSearchParams();
  const from = params.get('deck');
  const { currentPlayer } = useAuth();
  const viewerId = currentPlayer?.id ?? null;
  const { selected: season, setSelected: setSeason } = useSeason();
  const reduced = useReducedMotion();

  // Power opens at all time, and the season picked before comes back on leaving it unless one was picked here.
  // Until the picker has moved, the list asks for all time already.
  const [before] = useState(season);
  const [toAll, setToAll] = useState(season !== 'all');
  if (toAll && season === 'all') setToAll(false);
  const picked = useRef(season);
  useEffect(() => {
    picked.current = season;
  }, [season]);
  useEffect(() => {
    if (before !== 'all') setSeason('all');
    return () => {
      if (before !== 'all' && picked.current === 'all') setSeason(before);
    };
    // Once, as the tab opens and closes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const scope = toAll ? 'all' : season;

  const [filter, setFilter] = useState<PowerFilter>('all');
  const [lists, setLists] = useState(true);
  const [bracket, setBracket] = useState<number | null>(null);
  const [layout, setLayout] = useState<RankLayout>('tiles');
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const [peek, setPeek] = useState<string | null>(null);
  const { data: answer, failed, retry } = useLoad(
    () => powerApi.rankings(scope),
    [scope, currentPlayer?.current_pod_id],
    'power-rankings',
  );
  // The page stays up while the other season loads
  const [kept, setKept] = useState<Rankings | null>(answer);
  if (answer && answer !== kept) setKept(answer);
  const data = answer ?? kept;
  const decks = data?.decks;

  // Opened from a deck: the first answer filters to its bracket and opens its card
  const [started, setStarted] = useState(false);
  if (data && !started) {
    setStarted(true);
    const plays = rankBracketOf(data.decks, from);
    // A deck without a list shows itself
    if (data.decks.some((d) => d.deck_id === from && d.bracket == null)) setLists(false);
    if (plays != null) {
      setBracket(plays);
      setPeek(from);
    }
  }

  const found = useMemo(() => (decks && searching ? findDecks(decks, query) : null), [decks, searching, query]);
  const view = useMemo<RankView>(() => ({ bracket, mine: filter === 'mine', found, lists }), [bracket, filter, found, lists]);
  const chart = useMemo(() => powerDotChart(chartDecks(decks ?? [], lists), viewerId), [decks, lists, viewerId]);
  const groups = useMemo(() => (decks ? rankGroups(decks, view, viewerId) : []), [decks, view, viewerId]);

  // A card closes when what the page shows changes under it
  const narrow = (change: () => void) => {
    setPeek(null);
    change();
  };
  const onTile = useCallback((deckId: string) => setPeek((open) => (open === deckId ? null : deckId)), []);

  // The page opening: the dots rise, then the headers and brackets on screen rise in after them
  const list = useRef<HTMLDivElement>(null);
  const [opening, setOpening] = useState(true);
  const [rising, setRising] = useState<number[]>([]);
  const ready = data != null;
  const duration = data ? powerOpeningMs(chart, groups.length * 2) : 0;

  useLayoutEffect(() => {
    if (!ready || !list.current || !opening || reduced) return;
    // Opened from a deck the page is about to scroll to it: what rises is what will be on screen there
    const target = from ? list.current.querySelector<HTMLElement>(`[data-tile="${CSS.escape(from)}"]`) : null;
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
      list.current?.querySelector<HTMLElement>(`[data-tile="${CSS.escape(from)}"]`)?.scrollIntoView({ block: 'center' });
    });
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  useEffect(() => {
    if (!ready || !opening) return;
    const timer = window.setTimeout(() => setOpening(false), duration);
    return () => window.clearTimeout(timer);
  }, [ready, opening, duration]);

  // A tap anywhere but a tile or its card, or Escape, closes the card
  useEffect(() => {
    if (!peek) return;
    const away = (event: PointerEvent) => {
      if (!(event.target instanceof Element) || !event.target.closest('.stats-tile, .stats-peek')) setPeek(null);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPeek(null);
    };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', escape);
    };
  }, [peek]);

  const animate = opening && !reduced;
  const reveal = (index: number, className?: string) => {
    const rise = animate && rising.includes(index);
    return {
      'data-reveal': index,
      className: rise ? `${className ?? ''} stats-rank-rise`.trim() : className,
      style: rise ? { animationDelay: `${rankRevealDelay(index)}ms` } : undefined,
    };
  };

  const toggleSearch = () =>
    narrow(() => {
      setSearching((on) => !on);
      setQuery('');
    });

  return (
    <>
      {!data ? (
        failed ? (
          <LoadFailed onRetry={retry} className="mt-5" />
        ) : (
          <Loading className="min-h-0 py-10" />
        )
      ) : (
        <div ref={list}>
          {searching ? (
            <Input
              icon="search"
              placeholder="Search"
              aria-label="Search"
              autoFocus
              value={query}
              onChange={(event) => narrow(() => setQuery(event.target.value))}
              className="mt-3"
            />
          ) : null}
          <div className="stats-power-chips">
            {powerFilters().map((f) => (
              <Chip key={f.value} on={filter === f.value} onClick={() => narrow(() => setFilter(f.value))}>
                {f.label}
              </Chip>
            ))}
            <Chip on={lists} onClick={() => narrow(() => setLists((on) => !on))}>
              With lists
            </Chip>
            <IconButton
              icon={searching ? 'close' : 'search'}
              label={searching ? 'Close' : 'Search'}
              size="s"
              className="stats-power-search"
              onClick={toggleSearch}
            />
            <div className="stats-rank-layout" role="group" aria-label="View">
              <button type="button" aria-label="Tiles" aria-pressed={layout === 'tiles'} onClick={() => narrow(() => setLayout('tiles'))}>
                <Icon name="grid" size={16} />
              </button>
              <button type="button" aria-label="List" aria-pressed={layout === 'list'} onClick={() => narrow(() => setLayout('list'))}>
                <Icon name="list" size={16} />
              </button>
            </div>
          </div>

          {data.decks.length > 0 ? (
            <BracketBand
              size="m"
              mark={data.precons?.median}
              selected={bracket}
              onPressBracket={(tapped) => narrow(() => setBracket((was) => (was === tapped ? null : tapped)))}
              className="stats-dot-band"
            >
              <PowerDots chart={chart} view={view} rise={animate} />
            </BracketBand>
          ) : null}

          {groups.length === 0 ? (
            <EmptyState icon={found ? 'search' : 'deck'} title={data.decks.length === 0 ? 'No decks yet' : 'No decks'} className="mt-5" />
          ) : (
            groups.map((group, g) => (
              <Fragment key={group.bracket}>
                <h2 {...reveal(g * 2, 'stats-rank-head')}>{group.title}</h2>
                {layout === 'tiles' ? (
                  <PowerLadder {...reveal(g * 2 + 1)} group={group} peek={peek} from={from} onTile={onTile} />
                ) : (
                  <RankList {...reveal(g * 2 + 1)} list={rankListRows(group, view)} from={from} onAll={() => narrow(() => setBracket(group.bracket))} />
                )}
              </Fragment>
            ))
          )}
        </div>
      )}
    </>
  );
}

interface RankListProps {
  list: ReturnType<typeof rankListRows>;
  from: string | null;
  onAll: () => void;
  className?: string;
  style?: CSSProperties;
  'data-reveal'?: number;
}

/** A bracket's ranked rows, with "All 27" under its top five while the page shows every deck. */
function RankList({ list: { rows, more }, from, onAll, ...rest }: RankListProps) {
  return (
    <Group {...rest}>
      {rows.map((row) => (
        <Row
          key={row.deck.deck_id}
          data-tile={row.deck.deck_id}
          className={row.deck.deck_id === from ? 'stats-power-row--from min-h-14 py-[7px]' : 'min-h-14 py-[7px]'}
          rank={row.rank}
          leading={
            <span className="stats-sashed">
              <ArtThumb src={row.deck.commander_image_url} width={40} />
              {row.lean ? <i className="stats-sash" data-lean={row.lean} aria-hidden="true" /> : null}
            </span>
          }
          aria-label={row.lean ? `${row.deck.deck_name}, ${row.deck.player_name}, ${powerText(row.deck.power)}, list Bracket ${row.deck.bracket}` : undefined}
          title={row.deck.deck_name}
          sub={
            <>
              {row.mine ? <i className="stats-rank-me" aria-hidden="true" /> : null}
              {row.deck.player_name}
            </>
          }
          trailing={<RankValue power={row.deck.power} move={row.move} />}
          to={routes.deck(row.deck.deck_id, 'power')}
        />
      ))}
      {more != null ? <Row className="min-h-[46px]" plain title={`All ${more}`} chevron onClick={onAll} /> : null}
    </Group>
  );
}

/** The deck's power, and under it its move since the last game night. */
function RankValue({ power, move }: { power: number; move: PowerMove | null }) {
  return (
    <span className="stats-rank-value">
      <b>{powerText(power)}</b>
      {move ? <PowerMoveMark move={move} /> : null}
    </span>
  );
}
