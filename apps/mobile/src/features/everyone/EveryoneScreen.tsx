import {
  everyoneBrackets,
  everyoneColourMix,
  everyoneColourRows,
  everyoneFigures,
  everyoneTiles,
  type EveryoneBracketCell,
  type EveryoneColourRow,
  type EveryoneMixSegment,
  type EveryoneTile,
} from '@podpal/core';
import { everyoneGetEveryoneOptions, podsGetPendingInvitesOptions } from '@podpal/api-client/query';
import { manaKey } from '@podpal/tokens';
import { useQuery } from '@tanstack/react-query';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { View, type ScrollView, type TextInput } from 'react-native';

import { BarRow, StatsTitle } from '@/features/dynamics/parts';
import { fanCards, takeInviteFocus } from '@/features/everyone/hero';
import { PodHero } from '@/features/everyone/PodHero';
import { StartPodSheet } from '@/features/everyone/PodSheets';
import { LearnCard } from '@/features/learn/LearnCard';
import { useUserPods } from '@/features/manage/pods/userPods';
import { useSwitchPod } from '@/features/manage/podSwitch';
import { usePullToRefresh } from '@/features/stats/usePullToRefresh';
import { useAuth } from '@/lib/auth/AuthProvider';
import { makeStyles, useTheme } from '@/theme';
import { DeckRail, DeckTile, Figures, IconButton, LoadFailed, Loading, manaColorNames, ManaSymbol, Screen, Text } from '@/ui';

/** Long enough for How PodPal works to have gone before the keyboard comes up. */
const FOCUS_AFTER_MS = 400;

/**
 * Home for a signed-in player with no pod: the way into a pod as its hero, How PodPal works, then
 * what the whole of PodPal is playing. It sits in the Pod tab's place (home sends a podless player
 * here) and hands back to home once there is a pod.
 */
export function EveryoneScreen() {
  const styles = useStyles();
  const { player } = useAuth();
  const everyone = useQuery(everyoneGetEveryoneOptions());
  const invites = useQuery(podsGetPendingInvitesOptions());
  const { query: pods, pods: mine } = useUserPods();
  const { mutateAsync: switchTo } = useSwitchPod();
  const { refreshing, onRefresh } = usePullToRefresh([everyone, invites, pods]);
  const [starting, setStarting] = useState(false);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const code = useRef<ComponentRef<typeof TextInput>>(null);
  const cards = useMemo(() => fanCards(everyoneTiles(everyone.data)), [everyone.data]);

  // How PodPal works' Join comes back here with the cursor in the invite code field
  useFocusEffect(
    useCallback(() => {
      if (!takeInviteFocus()) return undefined;
      scroll.current?.scrollTo({ y: 0, animated: false });
      const timer = setTimeout(() => code.current?.focus(), FOCUS_AFTER_MS);
      return () => clearTimeout(timer);
    }, []),
  );

  const inPod = !!player?.current_pod_id;
  // In a pod already but with none current (a first invite accepted elsewhere): go into it
  const first = !inPod && pods.isFetchedAfterMount && !pods.isFetching ? (mine[0]?.id ?? null) : null;

  // Once there is a pod, home takes over
  useEffect(() => {
    if (inPod) router.replace('/');
  }, [inPod]);

  const entered = useRef<string | null>(null);
  useEffect(() => {
    if (!first || entered.current === first) return;
    entered.current = first;
    switchTo({ query: { pod_id: first } }).catch(() => {});
  }, [first, switchTo]);

  let body = null;
  if (everyone.isPending) body = <Loading style={styles.state} />;
  else if (everyone.isError && !everyone.data) body = <LoadFailed style={styles.state} onRetry={() => void everyone.refetch()} />;
  else if (everyone.data) body = <EveryoneStats data={everyone.data} />;

  return (
    <>
      <Screen refreshing={refreshing} onRefresh={onRefresh} scrollRef={scroll} testID="everyone">
        <PodHero cards={cards} invites={invites.data ?? []} onStart={() => setStarting(true)} codeRef={code} />
        <LearnCard style={styles.learn} />
        <View style={styles.head}>
          <Text variant="displayM" accessibilityRole="header">
            Everyone
          </Text>
          <IconButton icon="sliders" label="Settings" href="/me/settings" />
        </View>
        {body}
      </Screen>

      <StartPodSheet open={starting} onClose={() => setStarting(false)} />
    </>
  );
}

type EveryoneData = NonNullable<Parameters<typeof everyoneFigures>[0]>;

/** Each section shows only when it has something to show; with no games at all, none does. */
function EveryoneStats({ data }: { data: EveryoneData }) {
  const styles = useStyles();
  const figures = useMemo(() => everyoneFigures(data), [data]);
  const tiles = useMemo(() => everyoneTiles(data), [data]);
  const colours = useMemo(() => everyoneColourRows(data), [data]);
  const mix = useMemo(() => everyoneColourMix(data), [data]);
  const brackets = useMemo(() => everyoneBrackets(data), [data]);

  return (
    <>
      {figures.length > 0 ? <Figures style={styles.figures} items={figures.map(({ key, value, label }) => ({ key, value, label }))} /> : null}
      {tiles.length > 0 ? (
        <View style={styles.panel}>
          <StatsTitle>Most played</StatsTitle>
          <MostPlayed tiles={tiles} />
        </View>
      ) : null}
      {colours.length > 0 ? (
        <View style={styles.panel}>
          <StatsTitle>Win rate by colour</StatsTitle>
          <ColourRows rows={colours} />
        </View>
      ) : null}
      {mix.length > 0 ? (
        <View style={styles.panel}>
          <StatsTitle>Colour mix</StatsTitle>
          <ColourMix segments={mix} />
        </View>
      ) : null}
      {brackets.some((cell) => cell.lit) ? (
        <View style={styles.panel}>
          <StatsTitle>Brackets</StatsTitle>
          <Brackets cells={brackets} />
        </View>
      ) : null}
    </>
  );
}

/** The commanders played most, as tall art tiles in a row that scrolls sideways. They open nothing. */
function MostPlayed({ tiles }: { tiles: readonly EveryoneTile[] }) {
  return (
    <DeckRail>
      {tiles.map((tile) => (
        <DeckTile
          key={`${tile.rank}-${tile.name}`}
          name={tile.name}
          commander={tile.name}
          art={tile.imageUrl}
          colors={tile.colors}
          place={tile.rank}
          winRate={tile.percent}
          record={false}
          accessibilityLabel={`${tile.name}, win rate ${tile.winRate}`}
        />
      ))}
    </DeckRail>
  );
}

/** A bar a colour, in its own mana colour. Every percent is read in full, as the design has them. */
function ColourRows({ rows }: { rows: readonly EveryoneColourRow[] }) {
  const { colors } = useTheme();
  return (
    <>
      {rows.map((row, index) => (
        <BarRow
          key={row.color}
          first={index === 0}
          symbol={<ManaSymbol color={row.color} size={16} />}
          label={row.name}
          value={row.winRate}
          length={row.bar * 100}
          fill={[colors[manaKey[row.color]]]}
          best
        />
      ))}
    </>
  );
}

/** The colours of every seat as one bar, and under it each colour's share, largest first. */
function ColourMix({ segments }: { segments: readonly EveryoneMixSegment[] }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <>
      <View style={styles.mix} accessible accessibilityRole="image" accessibilityLabel={segments.map((segment) => `${manaColorNames(segment.color)} ${segment.percent}%`).join(', ')}>
        {segments.map((segment) => (
          <View key={segment.color} style={[styles.mixPart, { flex: segment.share, backgroundColor: colors[manaKey[segment.color]] }]} />
        ))}
      </View>
      <View style={styles.legend} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {segments.map((segment) => (
          <View key={segment.color} style={styles.legendItem}>
            <ManaSymbol color={segment.color} size={16} />
            <Text style={styles.figure}>{`${segment.percent}%`}</Text>
          </View>
        ))}
      </View>
    </>
  );
}

/** Brackets 1 to 5 as equal cells, the largest lit in the accent, each share under its cell. */
function Brackets({ cells }: { cells: readonly EveryoneBracketCell[] }) {
  const styles = useStyles();
  return (
    <View accessible accessibilityLabel={cells.map((cell) => `Bracket ${cell.bracket} ${cell.text}`).join(', ')}>
      <View style={styles.cells}>
        {cells.map((cell) => (
          <View key={cell.bracket} style={[styles.cell, cell.lit && styles.cellLit]}>
            {/* The cell fills from the bottom with its share, the largest four fifths full */}
            {cell.lit ? null : <View style={[styles.cellFill, { height: `${Math.round(cell.bar * 80)}%` }]} />}
            <Text style={[styles.cellText, cell.lit && styles.cellTextLit]}>{cell.bracket}</Text>
          </View>
        ))}
      </View>
      <View style={styles.cells}>
        {cells.map((cell) => (
          <Text key={cell.bracket} style={[styles.figure, styles.share]}>
            {cell.text}
          </Text>
        ))}
      </View>
    </View>
  );
}

const useStyles = makeStyles(({ colors, radius, space, type }) => ({
  learn: { marginTop: 18 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 26 },
  state: { marginTop: space[5] },
  figures: { marginTop: 14 },
  // The design's panels: 22 above each title, the title 12 above what it heads
  panel: { paddingTop: 22, paddingBottom: space[1] },
  mix: { flexDirection: 'row', height: 10, gap: 2, borderRadius: 3, overflow: 'hidden' },
  mixPart: { minWidth: 2, height: '100%' },
  legend: { flexDirection: 'row', justifyContent: 'space-between', marginTop: space[3] },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  figure: { fontFamily: type.statL.fontFamily, fontSize: 15, lineHeight: 18, color: colors.textPrimary, fontVariant: ['tabular-nums'] },
  cells: { flexDirection: 'row', gap: space[1] },
  cell: { flex: 1, height: 34, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderRadius: radius.xs, backgroundColor: colors.bgRaised },
  cellLit: { backgroundColor: colors.accent },
  cellFill: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: colors.textTertiary, opacity: 0.35 },
  cellText: { fontFamily: type.title.fontFamily, fontSize: 15, lineHeight: 18, color: colors.textSecondary },
  cellTextLit: { color: colors.actionPrimaryFg },
  share: { flex: 1, marginTop: space[2], textAlign: 'center' },
}));
