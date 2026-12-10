import {
  RANK_REVEAL,
  powerFilters,
  powerOpeningMs,
  powerText,
  rankGroups,
  rankRevealDelay,
  type PowerFilter,
  type PowerMove,
  type RankRow,
} from '@podpal/core';
import { powerGetPowerRankingsOptions } from '@podpal/api-client/query';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Fragment, useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { ScrollView, View, type LayoutChangeEvent } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import Svg, { Line, Path } from 'react-native-svg';

import { STATE_GAP } from '@/features/dynamics/parts';
import { usePullToRefresh } from '@/features/stats/usePullToRefresh';
import { useAuth } from '@/lib/auth/AuthProvider';
import { makeStyles, useTheme } from '@/theme';
import { alpha, ArtThumb, Chip, EmptyState, Group, LoadFailed, Loading, Ring, Row, Screen, Text, TopBar } from '@/ui';

import { PowerPile } from './PowerPile';

/** What rises in when the screen opens: the headers and groups on screen, timed from when it opened. */
interface Opening {
  at: number;
  rising: Set<number>;
}

/** Where things sit in the scroll, gathered as they lay out. */
interface Layout {
  list: number;
  viewport: number;
  parts: Map<number, number>;
  from: { part: number; y: number; height: number } | null;
}

const OUT = Easing.out(Easing.cubic);

/** The pod's decks by power: the pod map, then the decks by the bracket they play in. `from` scrolls to the
 *  deck it was opened from and tints it. */
export function PowerRankingsScreen({ from }: { from: string | null }) {
  const styles = useStyles();
  const { player } = useAuth();
  const viewerId = player?.id ?? null;
  const reduced = useReducedMotion();

  const [filter, setFilter] = useState<PowerFilter>('all');
  const [season, setSeason] = useState(false);
  // The screen stays up while the other season loads, so the pins move rather than drop in again
  const rankings = useQuery({ ...powerGetPowerRankingsOptions({ query: { season: season ? 'current' : 'all' } }), placeholderData: keepPreviousData });
  const { refreshing, onRefresh } = usePullToRefresh([rankings]);
  const data = rankings.data;
  const groups = data ? rankGroups(data.decks, filter, viewerId, data.precons) : [];
  const back = () => (router.canGoBack() ? router.back() : router.replace('/stats'));

  // The screen opening: the pile drops in, then the headers and groups on screen rise in after it
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const layout = useRef<Layout>({ list: 0, viewport: 0, parts: new Map(), from: null });
  const [opening, setOpening] = useState(true);
  const [plan, setPlan] = useState<Opening | null>(null);
  const ready = data != null;
  const duration = data ? powerOpeningMs(data.decks, groups.length * 2) : 0;
  const animate = opening && !reduced;

  useEffect(() => {
    if (!ready) return;
    const at = Date.now();
    // Once the first answer has laid out: scroll to the deck it was opened from, and rise in what is on screen there
    const timer = setTimeout(() => {
      const { list, viewport, parts, from: row } = layout.current;
      const top = row ? Math.max(0, list + (parts.get(row.part) ?? 0) + row.y + row.height / 2 - viewport / 2) : 0;
      if (row) scroll.current?.scrollTo({ y: top, animated: false });
      const rising = new Set(reduced ? [] : [...parts].filter(([, y]) => list + y < top + viewport).map(([index]) => index));
      setPlan({ at, rising });
    }, 60);
    return () => clearTimeout(timer);
    // The first answer only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  useEffect(() => {
    if (!ready || !opening) return;
    const timer = setTimeout(() => setOpening(false), duration);
    return () => clearTimeout(timer);
  }, [ready, opening, duration]);

  const part = (index: number) => ({
    index,
    plan,
    hidden: animate && plan == null,
    onY: (y: number) => layout.current.parts.set(index, y),
  });
  const preconRow = data?.precons ? <PreconRow median={data.precons.median} /> : null;

  return (
    <Screen
      refreshing={refreshing}
      onRefresh={onRefresh}
      scrollRef={scroll}
      scrollProps={{ onLayout: (event) => (layout.current.viewport = event.nativeEvent.layout.height) }}
    >
      <TopBar onBack={back} title="Power" />
      {!data ? (
        rankings.isError ? <LoadFailed style={STATE_GAP} onRetry={() => void rankings.refetch()} /> : <Loading />
      ) : (
        <View onLayout={(event) => (layout.current.list = event.nativeEvent.layout.y)}>
          <View style={styles.chips}>
            {powerFilters().map((f) => (
              <Chip key={f.value} on={filter === f.value} onPress={() => setFilter(f.value)}>
                {f.label}
              </Chip>
            ))}
            {data.current_season ? (
              <Chip on={season} onPress={() => setSeason((on) => !on)}>
                {data.current_season.label}
              </Chip>
            ) : null}
          </View>

          {data.decks.length > 0 ? (
            <PowerPile decks={data.decks} viewerId={viewerId} mineOnly={filter === 'mine'} mark={data.precons?.median} drop={animate} />
          ) : null}

          {groups.length === 0 ? (
            <EmptyState icon="deck" title="No decks yet" style={STATE_GAP} />
          ) : (
            groups.map((group, g) => (
              <Fragment key={group.bracket}>
                <Reveal {...part(g * 2)}>
                  <View style={styles.head} accessibilityRole="header" accessible accessibilityLabel={`${group.title} ${group.name}, ${group.range}`}>
                    <Text style={styles.headBracket}>{group.title}</Text>
                    <Text variant="displayS" color="textSecondary">
                      {group.name}
                    </Text>
                    <Text variant="label" color="textTertiary" tabular style={styles.headRange}>
                      {group.range}
                    </Text>
                  </View>
                </Reveal>
                <Reveal {...part(g * 2 + 1)}>
                  <Group>
                    {group.rows.flatMap((row, index) => {
                      const line = (
                        <RankLine
                          key={row.deck.deck_id}
                          row={row}
                          from={row.deck.deck_id === from}
                          onLayout={
                            row.deck.deck_id === from
                              ? (event) => {
                                  const { y, height } = event.nativeEvent.layout;
                                  layout.current.from = { part: g * 2 + 1, y, height };
                                }
                              : undefined
                          }
                        />
                      );
                      return index === group.precon ? [<Fragment key="precons">{preconRow}</Fragment>, line] : [line];
                    })}
                    {group.precon === group.rows.length ? <Fragment key="precons">{preconRow}</Fragment> : null}
                  </Group>
                </Reveal>
              </Fragment>
            ))
          )}
        </View>
      )}
    </Screen>
  );
}

/** A header or a group: hidden until the opening has worked out whether it is on screen, then risen in or just there. */
function Reveal({ index, plan, hidden, onY, children }: { index: number; plan: Opening | null; hidden: boolean; onY: (y: number) => void; children: ReactNode }) {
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
    <Animated.View style={motion} onLayout={(event: LayoutChangeEvent) => onY(event.nativeEvent.layout.y)}>
      {children}
    </Animated.View>
  );
}

function RankLine({ row, from, onLayout }: { row: RankRow; from: boolean; onLayout?: (event: LayoutChangeEvent) => void }) {
  const styles = useStyles();
  const { colors, radius } = useTheme();
  const { deck } = row;
  const label = [
    deck.deck_name,
    deck.player_name,
    row.listTag,
    `power ${powerText(deck.power)}`,
    row.move ? `${row.move.up ? 'up' : 'down'} ${row.move.text}` : null,
  ]
    .filter(Boolean)
    .join(', ');
  return (
    <View onLayout={onLayout}>
      <Row
        style={from ? styles.from : undefined}
        rank={row.rank}
        leading={<ArtThumb src={deck.commander_image_url} />}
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
          {row.listTag ? (
            <View style={styles.tag}>
              <Ring color={alpha(colors.signalWarn, 0.55)} radius={radius.xs} />
              <Text style={styles.tagText}>{row.listTag}</Text>
            </View>
          ) : null}
        </View>
      </Row>
    </View>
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

/** Where a recent precon's list sits among the decks: a dashed line with its word and the median. */
function PreconRow({ median }: { median: number }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={styles.precon} accessible accessibilityLabel={`Precons ${powerText(median)}`}>
      <Svg style={styles.preconLine} height={1} width="100%">
        <Line x1={0} y1={0.5} x2="100%" y2={0.5} stroke={colors.lineStrong} strokeWidth={1} strokeDasharray="3 3" />
      </Svg>
      <Text variant="label" color="textTertiary" style={[styles.preconWord, styles.preconLead]}>
        Precons
      </Text>
      <Text color="textTertiary" style={[styles.preconWord, styles.preconValue]}>
        {powerText(median)}
      </Text>
    </View>
  );
}

const useStyles = makeStyles(({ colors, radius, space }) => ({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2], marginTop: space[3] },
  head: { flexDirection: 'row', alignItems: 'baseline', gap: 10, marginTop: 28, marginBottom: 10 },
  headBracket: { fontFamily: 'Eczar-Bold', fontSize: 22, lineHeight: 26, color: colors.textPrimary },
  headRange: { marginLeft: 'auto' },
  from: { backgroundColor: colors.accentSoft },
  sub: { flexDirection: 'row', alignItems: 'center' },
  me: { width: 6, height: 6, borderRadius: 3, marginRight: 6, backgroundColor: colors.accent },
  owner: { flexShrink: 1 },
  tag: { marginLeft: 8, paddingHorizontal: 6, paddingVertical: 2, borderRadius: radius.xs, flexShrink: 0 },
  tagText: { fontFamily: 'Archivo-SemiBold', fontSize: 11, lineHeight: 14, color: colors.signalWarn },
  value: { minWidth: 44, alignItems: 'flex-end' },
  power: { fontFamily: 'ArchivoCondensed-Bold', fontSize: 20, lineHeight: 20, fontVariant: ['tabular-nums'], color: colors.textPrimary },
  move: { flexDirection: 'row', alignItems: 'center', gap: 1, marginTop: 5 },
  moveText: { fontFamily: 'Archivo-SemiBold', fontSize: 11, lineHeight: 11, fontVariant: ['tabular-nums'] },
  precon: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, paddingHorizontal: space[4] },
  preconLine: { position: 'absolute', left: space[4], right: space[4], top: '50%' },
  preconWord: { paddingHorizontal: 6, backgroundColor: colors.bgSurface },
  preconLead: { marginLeft: 32 },
  preconValue: { marginLeft: 'auto', fontFamily: 'Archivo-SemiBold', fontSize: 13, lineHeight: 16, fontVariant: ['tabular-nums'] },
}));
