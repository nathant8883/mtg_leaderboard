import type { ColorStatsResponse, CommanderStats, DeckStatsResponse, PodPlayerDeckStats } from '@podpal/api-client';
import { podDynamicsGetColorStatsOptions, podDynamicsGetDeckStatsOptions } from '@podpal/api-client/query';
import { getColorIdentityName, MANA_COLORS } from '@podpal/core';
import { legacyColors as colors, legacyRadii as radii, legacySpacing as spacing } from '@podpal/tokens';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown, ChevronUp, Trophy } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { BarList } from '@/components/charts/BarList';
import { ColorPips } from '@/components/display/ColorPips';
import { Section } from '@/components/display/Section';
import { SegmentedControl } from '@/components/display/SegmentedControl';
import { TierBadge } from '@/components/display/TierBadge';

import { StatTile, TabState, TONE_COLORS } from './parts';
import { colorCountRows, colorRows, identityColors, metaRows } from './shape';

const COLLAPSED_COUNT = 8;

export function DecksTab({ season, playerName }: { season: string; playerName: string }) {
  const decks = useQuery(podDynamicsGetDeckStatsOptions({ query: { season } }));
  const colorStats = useQuery(podDynamicsGetColorStatsOptions({ query: { season } }));
  const hasDecks = !!decks.data && (decks.data.commanders.length > 0 || decks.data.player_decks.length > 0);
  const hasColors = !!colorStats.data && colorStats.data.total_games > 0;

  return (
    <TabState
      pending={decks.isPending || colorStats.isPending}
      error={decks.isError || colorStats.isError}
      onRetry={() => {
        void decks.refetch();
        void colorStats.refetch();
      }}
      empty={!hasDecks && !hasColors}
      emptyTitle="No games yet"
    >
      {() => (
        <>
          {hasDecks && decks.data && (
            <Section title="Commander Performance">
              <CommanderTierList data={decks.data} playerName={playerName} />
            </Section>
          )}
          {hasColors && colorStats.data && (
            <Section title="Color Analysis">
              <ColorPerformance data={colorStats.data} />
            </Section>
          )}
        </>
      )}
    </TabState>
  );
}

/** Win rate color: green over 30%, red under 20% */
function rateColor(rate: number) {
  if (rate >= 30) return TONE_COLORS.good;
  if (rate >= 20) return colors.text;
  return TONE_COLORS.bad;
}

const VIEWS = [
  { value: 'pod', label: 'Pod Meta' },
  { value: 'mine', label: 'My Decks' },
] as const;

function CommanderTierList({ data, playerName }: { data: DeckStatsResponse; playerName: string }) {
  const [view, setView] = useState<'pod' | 'mine'>('pod');
  const [showAll, setShowAll] = useState(false);
  const shown = showAll ? data.commanders : data.commanders.slice(0, COLLAPSED_COUNT);
  const mine = data.player_decks.length > 0 && view === 'mine';

  return (
    <View style={styles.list}>
      {data.player_decks.length > 0 && <SegmentedControl options={VIEWS} value={view} onChange={setView} />}
      {mine ? (
        data.player_decks.map((deck, index) => <MyDeckRow key={deck.deck_id} deck={deck} index={index} />)
      ) : (
        <>
          {shown.map((commander, index) => (
            <CommanderRow
              key={commander.name}
              commander={commander}
              rank={index + 1}
              mine={commander.players.includes(playerName)}
            />
          ))}
          {data.commanders.length > COLLAPSED_COUNT && (
            <Pressable
              onPress={() => setShowAll(!showAll)}
              accessibilityRole="button"
              style={({ pressed }) => [styles.more, pressed && styles.pressed]}
            >
              <Text style={styles.moreLabel}>{showAll ? 'Show Less' : `Show All (${data.commanders.length})`}</Text>
              {showAll ? <ChevronUp color={colors.primary} size={16} /> : <ChevronDown color={colors.primary} size={16} />}
            </Pressable>
          )}
        </>
      )}
    </View>
  );
}

function CommanderRow({ commander, rank, mine }: { commander: CommanderStats; rank: number; mine: boolean }) {
  return (
    <View style={[styles.row, mine && styles.rowMine]}>
      <Text style={styles.rank}>{rank}</Text>
      {commander.tier === '?' ? (
        <View style={styles.unranked} accessibilityLabel="Unranked">
          <Text style={styles.unrankedText}>?</Text>
        </View>
      ) : (
        <TierBadge tier={commander.tier} variant="compact" />
      )}
      <View style={styles.flex}>
        <View style={styles.nameRow}>
          <Text style={[styles.name, styles.shrink]} numberOfLines={1}>
            {commander.name}
          </Text>
          {commander.colors.length > 0 && <ColorPips colors={commander.colors} size={14} />}
        </View>
        <Text style={styles.sub} numberOfLines={1}>
          {commander.players.length === 1 ? commander.players[0] : `${commander.players.length} players`}
        </Text>
      </View>
      <View style={styles.stats}>
        <Text style={[styles.rate, { color: rateColor(commander.win_rate) }]}>{commander.win_rate.toFixed(0)}%</Text>
        <Text style={styles.sub}>
          {commander.wins}W / {commander.games}G
        </Text>
      </View>
    </View>
  );
}

function MyDeckRow({ deck, index }: { deck: PodPlayerDeckStats; index: number }) {
  return (
    <View style={styles.row}>
      <View style={styles.rankBox}>
        {index === 0 && deck.games >= 3 ? <Trophy color="#FFD700" size={16} /> : <Text style={styles.rank}>{index + 1}</Text>}
      </View>
      <View style={styles.flex}>
        <View style={styles.nameRow}>
          <Text style={[styles.name, styles.shrink]} numberOfLines={1}>
            {deck.name}
          </Text>
          {deck.colors.length > 0 && <ColorPips colors={deck.colors} size={14} />}
        </View>
      </View>
      <View style={styles.stats}>
        <Text style={[styles.rate, { color: rateColor(deck.win_rate) }]}>{deck.win_rate.toFixed(0)}%</Text>
        <Text style={styles.sub}>
          {deck.wins}W / {deck.games}G
        </Text>
      </View>
    </View>
  );
}

function ColorPerformance({ data }: { data: ColorStatsResponse }) {
  const byColor = colorRows(data.by_color);
  const byCount = colorCountRows(data.by_color_count);
  const meta = metaRows(data.meta_composition);
  const metaList = meta.other ? [...meta.rows, meta.other] : meta.rows;

  return (
    <View style={styles.colorSections}>
      {byColor.length > 0 && (
        <View style={styles.subSection}>
          <Text style={styles.heading}>By Color</Text>
          <BarList
            labelWidth={84}
            max={Math.max(50, ...byColor.map((r) => r.winRate))}
            rows={byColor.map((row) => ({
              key: MANA_COLORS[row.color].name,
              label: (
                <View style={styles.pipLabel}>
                  <ColorPips colors={[row.color]} size={16} />
                  <Text style={styles.pipText}>{MANA_COLORS[row.color].name}</Text>
                </View>
              ),
              value: row.winRate,
              valueLabel: `${row.winRate.toFixed(0)}%`,
              detail: `${row.games}g`,
            }))}
          />
        </View>
      )}

      {byCount.length > 0 && (
        <View style={styles.subSection}>
          <Text style={styles.heading}>By Color Count</Text>
          <View style={styles.countGrid}>
            {byCount.map((row) => (
              <View key={row.label} style={styles.countCell}>
                <StatTile inset size="sm" label={row.label} value={`${row.winRate.toFixed(0)}%`} detail={`${row.games}g`} />
              </View>
            ))}
          </View>
        </View>
      )}

      {metaList.length > 0 && (
        <View style={styles.subSection}>
          <Text style={styles.heading}>Meta Share</Text>
          <BarList
            labelWidth={120}
            max={Math.max(...metaList.map((r) => r.percentage))}
            rows={metaList.map((row) => ({
              key: row.identity,
              label: (
                <View style={styles.pipLabel}>
                  {row.identity !== 'Other' && <ColorPips colors={identityColors(row.identity)} size={12} />}
                  <Text style={[styles.pipText, styles.shrink]} numberOfLines={1}>
                    {row.identity === 'Other' ? 'Other' : getColorIdentityName(row.identity)}
                  </Text>
                </View>
              ),
              value: row.percentage,
              valueLabel: `${Math.round(row.percentage)}%`,
            }))}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  shrink: { flexShrink: 1 },
  list: { gap: spacing.sm },
  pressed: { opacity: 0.7 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: 'transparent',
    backgroundColor: colors.background,
  },
  rowMine: { borderColor: 'rgba(102,126,234,0.5)' },
  rank: { width: 20, textAlign: 'center', color: colors.textMuted, fontSize: 13, fontWeight: '600' },
  rankBox: { width: 20, alignItems: 'center' },
  unranked: {
    width: 32,
    height: 32,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(144,146,150,0.3)',
    backgroundColor: 'rgba(144,146,150,0.2)',
  },
  unrankedText: { color: colors.textMuted, fontWeight: '700' },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  name: { color: colors.text, fontSize: 14, fontWeight: '600' },
  sub: { color: colors.textMuted, fontSize: 12 },
  stats: { alignItems: 'flex-end' },
  rate: { fontSize: 15, fontWeight: '700' },
  more: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingVertical: spacing.sm },
  moreLabel: { color: colors.primary, fontSize: 14, fontWeight: '600' },
  colorSections: { gap: spacing.lg },
  subSection: { gap: spacing.sm },
  heading: { color: colors.text, fontSize: 14, fontWeight: '600' },
  pipLabel: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  pipText: { color: colors.textBody, fontSize: 13 },
  countGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  countCell: { width: '31%', flexGrow: 1 },
});
