import {
  LADDER,
  RANK_REVEAL,
  chartDecks,
  findDecks,
  ladderTile,
  peekPlace,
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
  type PowerRankedDeck,
  type RankGroup,
  type RankRow,
  type RankView,
} from '@podpal/core';
import { powerGetPowerRankingsOptions } from '@podpal/api-client/query';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { ScrollView, View, type LayoutChangeEvent } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { STATE_GAP } from '@/features/dynamics/parts';
import { useSeason } from '@/features/stats/season';
import { usePullToRefresh } from '@/features/stats/usePullToRefresh';
import { useAuth } from '@/lib/auth/AuthProvider';
import { makeStyles, useTheme } from '@/theme';
import {
  ArtThumb,
  BracketBand,
  Chip,
  EmptyState,
  Group,
  Icon,
  IconButton,
  Input,
  LoadFailed,
  Loading,
  Press,
  Row,
  Screen,
  Text,
  useReducedMotion,
} from '@/ui';

import { PowerDots } from './PowerDots';
import { PeekCard, PowerLadder, Sash } from './PowerLadder';

/** What rises in when the screen opens: the headers and brackets on screen, timed from when it opened. */
interface Opening {
  at: number;
  rising: Set<number>;
}

/** Where things sit in the scroll, gathered as they lay out: the list in the scroll, each header and bracket in the
 *  list, each bracket's ladder by its number, each rung in its ladder, and the ladders' width. */
interface Layout {
  list: number;
  viewport: number;
  parts: Map<number, number>;
  ladders: Map<number, number>;
  rungs: Map<string, number>;
  width: number;
}

/** A tile's card: the deck, where it stands in the list, and the answer it was opened on. */
interface Peek {
  id: string;
  top: number;
  left: number;
  pointer: number;
  /** Its tile's top in the list */
  tileTop: number;
  decks: readonly PowerRankedDeck[];
}

type RankLayout = 'tiles' | 'list';

const OUT = Easing.out(Easing.cubic);
const rungKey = (bracket: number, at: number) => `${bracket}:${at}`;

/** Stats on its Power tab: `header` (Stats' title and tabs), then the pod's decks by power over the season Stats shows (all time to start),
 *  the dot chart over the bracket band (a bracket tapped filters to it), then each bracket as a ladder of tiles, or the
 *  ranked rows. Its own screen, so the scroll it measures is its own. `from` filters to the deck it was opened from and
 *  opens its card. */
export function PowerRankingsScreen({ from, header }: { from: string | null; header: ReactNode }) {
  const styles = useStyles();
  const { player } = useAuth();
  const viewerId = player?.id ?? null;
  const reduced = useReducedMotion();
  const { selected: season, seasonParam, setSelected: setSeason } = useSeason();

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

  const [filter, setFilter] = useState<PowerFilter>('all');
  const [lists, setLists] = useState(true);
  const [bracket, setBracket] = useState<number | null>(null);
  const [layoutMode, setLayoutMode] = useState<RankLayout>('tiles');
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const [peek, setPeek] = useState<Peek | null>(null);
  // The screen stays up while the other season loads
  const rankings = useQuery({ ...powerGetPowerRankingsOptions({ query: { season: toAll ? 'all' : seasonParam } }), placeholderData: keepPreviousData });
  const { refreshing, onRefresh } = usePullToRefresh([rankings]);
  const data = rankings.data;
  const decks = data?.decks;

  // Opened from a deck: the first answer filters to its bracket (its card opens once the ladders have laid out)
  const [started, setStarted] = useState(false);
  if (data && !started) {
    setStarted(true);
    const plays = rankBracketOf(data.decks, from);
    // A deck without a list shows itself
    if (data.decks.some((d) => d.deck_id === from && d.bracket == null)) setLists(false);
    if (plays != null) setBracket(plays);
  }

  const found = useMemo(() => (decks && searching ? findDecks(decks, query) : null), [decks, searching, query]);
  const view = useMemo<RankView>(() => ({ bracket, mine: filter === 'mine', found, lists }), [bracket, filter, found, lists]);
  const chart = useMemo(() => powerDotChart(chartDecks(decks ?? [], lists), viewerId), [decks, lists, viewerId]);
  const groups = useMemo(() => (decks ? rankGroups(decks, view, viewerId) : []), [decks, view, viewerId]);

  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const layout = useRef<Layout>({ list: 0, viewport: 0, parts: new Map(), ladders: new Map(), rungs: new Map(), width: 0 });
  const latest = useRef({ groups, decks });
  useEffect(() => {
    latest.current = { groups, decks };
  }, [groups, decks]);

  /** Where a deck's card stands: over its tile, kept inside the ladder. */
  const place = useCallback((deckId: string): Peek | null => {
    const { groups: shown, decks: all } = latest.current;
    const { ladders, rungs, width } = layout.current;
    for (const group of shown) {
      for (const rung of group.rungs) {
        const index = rung.rows.findIndex((row) => row.deck.deck_id === deckId);
        if (index === -1) continue;
        const ladder = ladders.get(group.bracket);
        const y = rungs.get(rungKey(group.bracket, rung.at));
        if (ladder == null || y == null || width <= 0 || !all) return null;
        const tile = ladderTile(index, width);
        const tileTop = ladder + y + tile.line * (LADDER.tile + LADDER.gap);
        const { left, pointer } = peekPlace(tile.x, width);
        return { id: deckId, top: tileTop - LADDER.cardGap - LADDER.cardHeight, left, pointer, tileTop, decks: all };
      }
    }
    return null;
  }, []);
  const onTile = useCallback((deckId: string) => setPeek((open) => (open?.id === deckId ? null : place(deckId))), [place]);
  const onWidth = useCallback((width: number) => {
    layout.current.width = width;
  }, []);
  const onRung = useCallback((ladder: number, at: number, y: number) => {
    layout.current.rungs.set(rungKey(ladder, at), y);
  }, []);
  /** A header or bracket has laid out; a bracket's ladder is also kept by its number. */
  const onPart = useCallback((index: number, y: number, ladder?: number) => {
    layout.current.parts.set(index, y);
    if (ladder != null) layout.current.ladders.set(ladder, y);
  }, []);

  // A card closes when what the screen shows changes under it
  const narrow = (change: () => void) => {
    setPeek(null);
    change();
  };
  const toggleSearch = () =>
    narrow(() => {
      setSearching((on) => !on);
      setQuery('');
    });

  // The screen opening: the dots rise, then the headers and brackets on screen rise in after them
  const [opening, setOpening] = useState(true);
  const [plan, setPlan] = useState<Opening | null>(null);
  const ready = data != null;
  const duration = data ? powerOpeningMs(chart, groups.length * 2) : 0;
  const animate = opening && !reduced;

  useEffect(() => {
    if (!ready) return;
    const at = Date.now();
    let frame = 0;
    // Once the first answer has laid out: open the card of the deck it was opened from, scrolled to, and rise in
    // what is on screen there. Its tile's ladder may take a frame or two more to lay out.
    const settle = () => {
      const { list, viewport, parts } = layout.current;
      const shown = from != null && latest.current.groups.some((group) => group.rows.some((row) => row.deck.deck_id === from));
      const open = shown && from ? place(from) : null;
      if (shown && !open) {
        frame = requestAnimationFrame(settle);
        return;
      }
      const top = open ? Math.max(0, list + open.tileTop + LADDER.tile / 2 - viewport / 2) : 0;
      if (open) {
        scroll.current?.scrollTo({ y: top, animated: false });
        setPeek(open);
      }
      const rising = new Set(reduced ? [] : [...parts].filter(([, y]) => list + y < top + viewport).map(([index]) => index));
      setPlan({ at, rising });
    };
    const timer = setTimeout(settle, 60);
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
    };
    // The first answer only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  useEffect(() => {
    if (!ready || !opening) return;
    const timer = setTimeout(() => setOpening(false), duration);
    return () => clearTimeout(timer);
  }, [ready, opening, duration]);

  const part = (index: number, ladder?: number) => ({
    index,
    ladder,
    plan,
    hidden: animate && plan == null,
    onY: onPart,
  });
  // The card stays only on the answer it was opened on
  const open = peek && peek.decks === decks ? peek : null;
  const openRow = open ? (groups.flatMap((group) => group.rows).find((row) => row.deck.deck_id === open.id) ?? null) : null;

  return (
    <Screen
      refreshing={refreshing}
      onRefresh={onRefresh}
      scrollRef={scroll}
      scrollProps={{ onLayout: (event) => (layout.current.viewport = event.nativeEvent.layout.height) }}
    >
      {header}
      {!data ? (
        rankings.isError ? <LoadFailed style={STATE_GAP} onRetry={() => void rankings.refetch()} /> : <Loading />
      ) : (
        <View
          onLayout={(event) => (layout.current.list = event.nativeEvent.layout.y)}
          // A tap anywhere but a tile or its card closes the card
          onStartShouldSetResponder={() => open != null}
          onResponderRelease={() => setPeek(null)}
        >
          {searching ? (
            <Input
              icon="search"
              placeholder="Search"
              accessibilityLabel="Search"
              value={query}
              onChangeText={(text) => narrow(() => setQuery(text))}
              autoFocus
              autoCorrect={false}
              returnKeyType="search"
              style={styles.search}
            />
          ) : null}
          <View style={styles.chips}>
            {powerFilters().map((f) => (
              <Chip key={f.value} on={filter === f.value} onPress={() => narrow(() => setFilter(f.value))}>
                {f.label}
              </Chip>
            ))}
            <Chip on={lists} onPress={() => narrow(() => setLists((on) => !on))}>
              With lists
            </Chip>
            <IconButton
              icon={searching ? 'close' : 'search'}
              label={searching ? 'Close' : 'Search'}
              size="s"
              style={styles.searchButton}
              onPress={toggleSearch}
            />
            <LayoutToggle value={layoutMode} onChange={(value) => narrow(() => setLayoutMode(value))} />
          </View>

          {data.decks.length > 0 ? (
            <BracketBand
              size="m"
              style={styles.band}
              mark={data.precons?.median}
              selected={bracket}
              onPressBracket={(tapped) => narrow(() => setBracket((was) => (was === tapped ? null : tapped)))}
            >
              <PowerDots chart={chart} view={view} rise={animate} />
            </BracketBand>
          ) : null}

          {groups.length === 0 ? (
            <EmptyState icon={found ? 'search' : 'deck'} title={data.decks.length === 0 ? 'No decks yet' : 'No decks'} style={STATE_GAP} />
          ) : (
            groups.map((group, g) => (
              <Fragment key={group.bracket}>
                <Reveal {...part(g * 2)}>
                  <Text style={styles.head} accessibilityRole="header">
                    {group.title}
                  </Text>
                </Reveal>
                <Reveal {...part(g * 2 + 1, group.bracket)}>
                  {layoutMode === 'tiles' ? (
                    <PowerLadder
                      group={group}
                      peek={open?.id ?? null}
                      from={from}
                      onTile={onTile}
                      onRung={onRung}
                      onWidth={onWidth}
                      still={reduced}
                    />
                  ) : (
                    <RankList group={group} view={view} from={from} onAll={() => narrow(() => setBracket(group.bracket))} />
                  )}
                </Reveal>
              </Fragment>
            ))
          )}
          {open && openRow && layoutMode === 'tiles' ? <PeekCard row={openRow} top={open.top} left={open.left} pointer={open.pointer} /> : null}
        </View>
      )}
    </Screen>
  );
}

/** Tiles or the list, by the chips. */
function LayoutToggle({ value, onChange }: { value: RankLayout; onChange: (value: RankLayout) => void }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={styles.layout}>
      {(['tiles', 'list'] as const).map((option) => {
        const on = option === value;
        return (
          <Press
            key={option}
            onPress={() => onChange(option)}
            label={option === 'tiles' ? 'Tiles' : 'List'}
            state={{ selected: on }}
            focusRing="inside"
            style={[styles.layoutOption, on && styles.layoutOn]}
          >
            <Icon name={option === 'tiles' ? 'grid' : 'list'} size={16} color={on ? colors.textPrimary : colors.textTertiary} />
          </Press>
        );
      })}
    </View>
  );
}

/** A header or a bracket: hidden until the opening has worked out whether it is on screen, then risen in or just there. */
interface RevealProps {
  index: number;
  /** A bracket's number, for its ladder */
  ladder?: number;
  plan: Opening | null;
  hidden: boolean;
  onY: (index: number, y: number, ladder?: number) => void;
  children: ReactNode;
}

function Reveal({ index, ladder, plan, hidden, onY, children }: RevealProps) {
  const shown = useSharedValue(hidden ? 0 : 1);
  useEffect(() => {
    if (!plan) return;
    if (plan.rising.has(index)) {
      const wait = Math.max(0, rankRevealDelay(index) - (Date.now() - plan.at));
      shown.set(withDelay(wait, withTiming(1, { duration: RANK_REVEAL.run, easing: OUT })));
    } else {
      shown.set(1);
    }
  }, [plan, index, shown]);
  const motion = useAnimatedStyle(() => ({
    opacity: shown.get(),
    transform: [{ translateY: (1 - shown.get()) * RANK_REVEAL.rise }],
  }));
  return (
    <Animated.View style={motion} onLayout={(event: LayoutChangeEvent) => onY(index, event.nativeEvent.layout.y, ladder)}>
      {children}
    </Animated.View>
  );
}

/** A bracket's ranked rows, with "All 27" under its top five while the screen shows every deck. */
function RankList({ group, view, from, onAll }: { group: RankGroup; view: RankView; from: string | null; onAll: () => void }) {
  const { rows, more } = rankListRows(group, view);
  return (
    <Group>
      {rows.map((row) => (
        <RankLine key={row.deck.deck_id} row={row} from={row.deck.deck_id === from} />
      ))}
      {more != null ? <Row title={`All ${more}`} plain chevron minHeight={46} onPress={onAll} /> : null}
    </Group>
  );
}

function RankLine({ row, from }: { row: RankRow; from: boolean }) {
  const styles = useStyles();
  const { deck } = row;
  const label = [
    deck.deck_name,
    deck.player_name,
    `power ${powerText(deck.power)}`,
    row.lean ? `list Bracket ${deck.bracket}` : null,
    row.move ? `${row.move.up ? 'up' : 'down'} ${row.move.text}` : null,
  ]
    .filter(Boolean)
    .join(', ');
  return (
    <Row
      style={from ? styles.from : undefined}
      rank={row.rank}
      leading={
        <View>
          <ArtThumb src={deck.commander_image_url} width={40} />
          {row.lean ? <Sash lean={row.lean} on="thumb" /> : null}
        </View>
      }
      minHeight={56}
      accessibilityLabel={label}
      trailing={<RankValue power={deck.power} move={row.move} />}
      href={{ pathname: '/deck/[deckId]', params: { deckId: deck.deck_id, tab: 'power' } }}
    >
      <Text variant="title" numberOfLines={1}>
        {deck.deck_name}
      </Text>
      <View style={styles.sub}>
        {row.mine ? <View style={styles.me} /> : null}
        <Text variant="bodyS" color="textSecondary" numberOfLines={1} style={styles.owner}>
          {deck.player_name}
        </Text>
      </View>
    </Row>
  );
}

/** The deck's power, and under it its move since the last game night. */
function RankValue({ power, move }: { power: number; move: PowerMove | null }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const tint = move?.up ? colors.signalGain : colors.signalLoss;
  return (
    <View style={styles.value}>
      <Text style={styles.power}>{powerText(power)}</Text>
      {move ? (
        <View style={styles.move}>
          <Svg width={7} height={6} viewBox="0 0 7 6">
            <Path d={move.up ? 'M3.5 0 7 6H0Z' : 'M0 0h7L3.5 6Z'} fill={tint} />
          </Svg>
          <Text style={[styles.moveText, { color: tint }]}>{move.text}</Text>
        </View>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles(({ colors, radius, space, type }) => ({
  search: { marginTop: space[3] },
  searchButton: { marginLeft: 'auto' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space[2], marginTop: space[3] },
  layout: { flexDirection: 'row', gap: 2, padding: 2, borderRadius: radius.xs, backgroundColor: colors.bgSunken },
  layoutOption: { width: 30, height: 24, alignItems: 'center', justifyContent: 'center', borderRadius: radius.xs },
  layoutOn: { backgroundColor: colors.bgRaised },
  band: { marginTop: 22 },
  head: { fontFamily: type.displayS.fontFamily, fontSize: 21, lineHeight: 24, color: colors.textPrimary, marginTop: 26, marginBottom: 10 },
  from: { backgroundColor: colors.accentSoft },
  sub: { flexDirection: 'row', alignItems: 'center' },
  me: { width: 6, height: 6, borderRadius: 3, marginRight: 6, backgroundColor: colors.accent },
  owner: { flexShrink: 1 },
  value: { minWidth: 44, alignItems: 'flex-end' },
  power: { fontFamily: 'ArchivoCondensed-Bold', fontSize: 20, lineHeight: 20, fontVariant: ['tabular-nums'], color: colors.textPrimary },
  move: { flexDirection: 'row', alignItems: 'center', gap: 1, marginTop: 5 },
  moveText: { fontFamily: 'Archivo-SemiBold', fontSize: 11, lineHeight: 11, fontVariant: ['tabular-nums'] },
}));
