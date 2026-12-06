import type { PlayerDeckStats, PlayerDetailResponse } from '@podpal/api-client';
import {
  playersGetPlayerDetailOptions,
  playersGetPlayerEventPlacementsOptions,
  podsGetUserPodsOptions,
  seasonsGetAwardsOptions,
} from '@podpal/api-client/query';
import { legacyColors as colors, legacyFontSizes as fontSizes, legacyRadii as radii, legacySpacing as spacing } from '@podpal/tokens';
import { useQuery } from '@tanstack/react-query';
import { Stack, useLocalSearchParams } from 'expo-router';
import type { ReactNode } from 'react';
import { ActivityIndicator, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { ColorPips } from '@/components/display/ColorPips';
import { CommanderArt } from '@/components/display/CommanderArt';
import { PlayerAvatar } from '@/components/display/PlayerAvatar';
import { SeasonBadgeChips } from '@/components/display/SeasonBadgeChips';
import { SeasonSelector } from '@/components/display/SeasonSelector';
import { ErrorState, Section } from '@/components/display/Section';
import { EmptyState, Loading } from '@/components/ui';
import { Badges } from '@/features/stats/Badges';
import { formatMonthYear } from '@/features/stats/format';
import { useSeason } from '@/features/stats/season';
import { StatsScroll } from '@/features/stats/StatsScroll';
import { usePullToRefresh } from '@/features/stats/usePullToRefresh';
import { useAuth } from '@/lib/auth/AuthProvider';

export default function PlayerDetailScreen() {
  const { playerId } = useLocalSearchParams<{ playerId: string }>();
  const { player: me } = useAuth();
  const { seasonParam } = useSeason();

  const detail = useQuery({
    ...playersGetPlayerDetailOptions({ path: { player_id: playerId }, query: { season: seasonParam } }),
    // Season switches refresh in place instead of blanking the screen
    placeholderData: (previous) => (previous?.player_id === playerId ? previous : undefined),
  });
  const awards = useQuery(seasonsGetAwardsOptions({ query: { player_id: playerId } }));
  const placements = useQuery(
    playersGetPlayerEventPlacementsOptions({ path: { player_id: playerId }, query: { pod_id: me?.current_pod_id } }),
  );
  const pods = useQuery(podsGetUserPodsOptions());
  const { refreshing, onRefresh } = usePullToRefresh([detail, awards, placements]);

  return (
    <>
      <Stack.Screen options={{ title: '' }} />
      {detail.isPending ? (
        <Loading />
      ) : detail.isError ? (
        <ErrorState title="Player not found" onRetry={() => void detail.refetch()} />
      ) : (
        <StatsScroll
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
        >
          <Profile detail={detail.data} updating={detail.isPlaceholderData} />

          {(placements.isPending || (awards.data?.length ?? 0) > 0 || (placements.data?.length ?? 0) > 0) && (
            <Section title="Badges">
              {placements.isPending || awards.isPending ? (
                <ActivityIndicator color={colors.primary} />
              ) : (
                <Badges
                  awards={awards.data ?? []}
                  placements={placements.data ?? []}
                  showPod={(pods.data?.length ?? 0) > 1}
                />
              )}
            </Section>
          )}

          <Section title="Decks">
            {detail.data.decks.length === 0 ? (
              <EmptyState title="No decks yet" />
            ) : (
              detail.data.decks.map((deck) => <DeckCard key={deck.deck_id} deck={deck} />)
            )}
          </Section>
        </StatsScroll>
      )}
    </>
  );
}

function Profile({ detail, updating }: { detail: PlayerDetailResponse; updating: boolean }) {
  return (
    <View style={styles.profile}>
      <PlayerAvatar
        name={detail.player_name}
        customAvatar={detail.custom_avatar}
        picture={detail.picture}
        avatar={detail.avatar}
        size={104}
        style={styles.avatar}
      />
      <Text style={styles.name}>{detail.player_name}</Text>
      <Text style={styles.meta}>
        {detail.rank ? `Rank #${detail.rank}` : 'Unranked'} · Since {formatMonthYear(detail.member_since)}
      </Text>
      <View style={styles.selectorRow}>
        <SeasonSelector />
        {updating && <ActivityIndicator color={colors.primary} size="small" />}
      </View>

      <View style={styles.statGrid}>
        {detail.season && (
          <StatTile label="Season Elo">
            <Text style={styles.statValue}>
              {detail.season_elo ?? '—'}
              {detail.season_peak_elo != null && detail.season_peak_elo > (detail.season_elo ?? 0) && (
                <Text style={styles.peak}> peak {detail.season_peak_elo}</Text>
              )}
            </Text>
          </StatTile>
        )}
        <StatTile label="Win Rate" value={`${detail.win_rate.toFixed(1)}%`} />
        <StatTile label="Games" value={detail.total_games} />
        <StatTile label="Wins" value={detail.wins} />
        <StatTile label="Losses" value={detail.losses} />
        <StatTile label="Active Decks" value={detail.active_decks} />
        {detail.favorite_single_color && (
          <StatTile label="Favorite Color">
            <ColorPips colors={[detail.favorite_single_color]} size={20} />
          </StatTile>
        )}
        {detail.favorite_color_combo && detail.favorite_color_combo.length > 0 && (
          <StatTile label="Favorite Identity">
            <ColorPips colors={detail.favorite_color_combo} size={20} />
          </StatTile>
        )}
      </View>
    </View>
  );
}

function StatTile({ label, value, children }: { label: string; value?: string | number; children?: ReactNode }) {
  return (
    <View style={styles.tile}>
      <Text style={styles.tileLabel}>{label}</Text>
      {children ?? <Text style={styles.statValue}>{value}</Text>}
    </View>
  );
}

function DeckCard({ deck }: { deck: PlayerDeckStats }) {
  return (
    <View style={[styles.deck, deck.disabled && styles.disabled]}>
      <View style={styles.deckTop}>
        <CommanderArt uri={deck.commander_image_url} deckColors={deck.colors} width={64} />
        <View style={styles.deckInfo}>
          <View style={styles.deckNameRow}>
            <Text style={styles.deckName} numberOfLines={2}>
              {deck.deck_name}
            </Text>
            {deck.disabled && (
              <View style={styles.disabledTag}>
                <Text style={styles.disabledText}>Disabled</Text>
              </View>
            )}
          </View>
          <SeasonBadgeChips badges={deck.season_badges} />
          <Text style={styles.commander} numberOfLines={1}>
            {deck.commander}
          </Text>
          <ColorPips colors={deck.colors} />
        </View>
      </View>
      <View style={styles.deckStats}>
        <DeckStat value={deck.games_played} label="Games" />
        <DeckStat value={deck.wins} label="Wins" />
        <DeckStat value={`${deck.win_rate.toFixed(0)}%`} label="Win Rate" />
      </View>
    </View>
  );
}

function DeckStat({ value, label }: { value: number | string; label: string }) {
  return (
    <View style={styles.deckStat}>
      <Text style={styles.deckStatValue}>{value}</Text>
      <Text style={styles.deckStatLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  profile: {
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.lg,
    borderRadius: radii.lg + 4,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundImage: `linear-gradient(135deg, ${colors.surface}, ${colors.surfaceGradientEnd})`,
    backgroundColor: colors.surface,
  },
  avatar: { borderWidth: 4, borderColor: colors.border, marginBottom: spacing.sm },
  name: { color: colors.text, fontSize: 26, fontWeight: '700', textAlign: 'center' },
  meta: { color: colors.textMuted, fontSize: fontSizes.sm },
  selectorRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginVertical: spacing.sm },
  statGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, alignSelf: 'stretch' },
  tile: {
    flexGrow: 1,
    flexBasis: '45%',
    padding: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceRaised,
    gap: 4,
  },
  tileLabel: { color: colors.textMuted, fontSize: 12 },
  statValue: { color: colors.primary, fontSize: 18, fontWeight: '700' },
  peak: { color: colors.textMuted, fontSize: 12, fontWeight: '600' },
  deck: {
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceRaised,
    overflow: 'hidden',
  },
  disabled: { opacity: 0.5 },
  deckTop: { flexDirection: 'row', gap: spacing.md, padding: spacing.md },
  deckInfo: { flex: 1, minWidth: 0, gap: 4, justifyContent: 'center' },
  deckNameRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  deckName: { color: colors.text, fontSize: 16, fontWeight: '600', flexShrink: 1 },
  disabledTag: { backgroundColor: 'rgba(144,146,150,0.9)', borderRadius: 12, paddingHorizontal: 8, paddingVertical: 2 },
  disabledText: { color: colors.text, fontSize: 10, fontWeight: '700', textTransform: 'uppercase' },
  commander: { color: colors.textMuted, fontSize: 12 },
  deckStats: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingVertical: spacing.md,
  },
  deckStat: { flex: 1, alignItems: 'center' },
  deckStatValue: { color: colors.primary, fontSize: 18, fontWeight: '700' },
  deckStatLabel: { color: colors.textFaint, fontSize: 10, textTransform: 'uppercase' },
});
