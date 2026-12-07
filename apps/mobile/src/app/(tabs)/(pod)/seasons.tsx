import type { HallOfFameSeason, SeasonAwardResponse, SeasonStandingsResponse } from '@podpal/api-client';
import { seasonsGetHallOfFameOptions, seasonsGetSeasonStandingsOptions } from '@podpal/api-client/query';
import { getSeasonBadgeStyle } from '@podpal/core';
import { legacyColors as colors, legacyRadii as radii, legacySpacing as spacing } from '@podpal/tokens';
import { useQuery } from '@tanstack/react-query';
import { router, Stack } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { ColorPips } from '@/components/display/ColorPips';
import { CommanderArt } from '@/components/display/CommanderArt';
import { LiveChip } from '@/components/display/LiveChip';
import { PlayerAvatar } from '@/components/display/PlayerAvatar';
import { ErrorState, Section } from '@/components/display/Section';
import { EmptyState, Loading } from '@/components/ui';
import { useSeason } from '@/features/stats/season';
import { StatsScroll } from '@/features/stats/StatsScroll';
import { usePullToRefresh } from '@/features/stats/usePullToRefresh';

const PODIUM_ORDER = [2, 1, 3]; // Visual order: 2nd, 1st, 3rd
const PEAK = '#A78BFA';

const openPlayer = (playerId: string) => router.push({ pathname: '/players/[playerId]', params: { playerId } });

/** Hall of Fame: the live season's top 3, every finished season's podium and top decks, and the season list */
export default function SeasonsScreen() {
  const { seasons, currentSeason, setSelected, isLoading: seasonsLoading } = useSeason();
  const hallOfFame = useQuery(seasonsGetHallOfFameOptions());
  const standings = useQuery({
    ...seasonsGetSeasonStandingsOptions({ path: { season_number: currentSeason?.number ?? 0 }, query: { limit: 3 } }),
    enabled: !!currentSeason,
  });
  const { refreshing, onRefresh } = usePullToRefresh(currentSeason ? [hallOfFame, standings] : [hallOfFame]);

  const pickSeason = (number: number) => {
    setSelected(number);
    router.navigate('/leaderboard');
  };

  let body;
  if (hallOfFame.isPending || seasonsLoading || (currentSeason && standings.isPending)) {
    body = <Loading />;
  } else if (hallOfFame.isError) {
    body = <ErrorState onRetry={() => void hallOfFame.refetch()} />;
  } else {
    const live = standings.data;
    body = (
      <StatsScroll
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
      >
        {live && <LiveStandings standings={live} />}
        {standings.isError && <ErrorState onRetry={() => void standings.refetch()} />}
        {hallOfFame.data.map((entry) => (
          <SeasonCard key={entry.season.number} entry={entry} />
        ))}
        {!live && hallOfFame.data.length === 0 && <EmptyState title="No seasons yet" />}
        {seasons.length > 0 && (
          <Section title="Seasons">
            {seasons.map((season) => (
              <Pressable
                key={season.number}
                onPress={() => pickSeason(season.number)}
                accessibilityRole="button"
                style={({ pressed }) => [styles.listRow, pressed && styles.pressed]}
              >
                <Text style={styles.listLabel}>{season.label}</Text>
                <View style={styles.spacer} />
                {season.is_current ? <LiveChip /> : <Text style={styles.muted}>{season.quarter_label}</Text>}
                <ChevronRight color={colors.textMuted} size={16} />
              </Pressable>
            ))}
          </Section>
        )}
      </StatsScroll>
    );
  }

  return (
    <>
      <Stack.Screen options={{ title: 'Hall of Fame' }} />
      {body}
    </>
  );
}

function LiveStandings({ standings }: { standings: SeasonStandingsResponse }) {
  return (
    <View style={[styles.card, styles.liveCard]}>
      <View style={styles.cardHeader}>
        <Text style={styles.cardTitle}>{standings.season.label}</Text>
        <LiveChip />
      </View>
      {standings.players.length === 0 ? (
        <EmptyState title="No ranked players yet" />
      ) : (
        standings.players.map((p, i) => (
          <Pressable
            key={p.player_id}
            onPress={() => openPlayer(p.player_id)}
            accessibilityRole="button"
            style={({ pressed }) => [styles.listRow, pressed && styles.pressed]}
          >
            <Text style={styles.rank}>{i + 1}</Text>
            <PlayerAvatar name={p.player_name} customAvatar={p.custom_avatar} picture={p.picture} avatar={p.avatar} size={36} />
            <Text style={styles.listLabel} numberOfLines={1}>
              {p.player_name}
            </Text>
            <View style={styles.spacer} />
            <Text style={styles.elo}>{p.elo ?? '-'}</Text>
          </Pressable>
        ))
      )}
    </View>
  );
}

function SeasonCard({ entry }: { entry: HallOfFameSeason }) {
  const players = entry.awards.filter((a) => a.award_type === 'player_placement');
  const decks = entry.awards.filter((a) => a.award_type === 'deck_placement').sort((a, b) => a.placement - b.placement);
  const peak = entry.awards.find((a) => a.award_type === 'peak_elo');

  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <Text style={styles.cardTitle}>{entry.season.label}</Text>
        <Text style={styles.muted}>{entry.season.quarter_label}</Text>
      </View>

      {players.length === 0 ? (
        <EmptyState title="No ranked players" />
      ) : (
        <View style={styles.podium}>
          {PODIUM_ORDER.map((place) => {
            const award = players.find((a) => a.placement === place);
            return award ? <PodiumSpot key={place} award={award} /> : <View key={place} style={styles.spacer} />;
          })}
        </View>
      )}

      {peak && (
        <Pressable
          onPress={() => openPlayer(peak.player_id)}
          accessibilityRole="button"
          style={({ pressed }) => [styles.peak, pressed && styles.pressed]}
        >
          <Text style={styles.peakText} numberOfLines={1}>
            ⚡ Peak Elo · <Text style={styles.peakName}>{peak.player_name}</Text>
          </Text>
          <Text style={styles.peakValue}>{peak.stats.peak_elo}</Text>
        </Pressable>
      )}

      {decks.length > 0 && (
        <View style={styles.decks}>
          <Text style={styles.subhead}>Top Decks</Text>
          {decks.map((d) => (
            <DeckRow key={d.id} award={d} />
          ))}
        </View>
      )}
    </View>
  );
}

function PodiumSpot({ award }: { award: SeasonAwardResponse }) {
  const style = getSeasonBadgeStyle(award);
  const first = award.placement === 1;
  return (
    <Pressable
      onPress={() => openPlayer(award.player_id)}
      accessibilityRole="button"
      style={[styles.spot, !first && styles.spotLower]}
    >
      <Text style={{ fontSize: first ? 24 : 18 }}>{style.emoji}</Text>
      <View style={[styles.ring, { backgroundColor: style.color, boxShadow: `0 0 12px ${style.glow}` }]}>
        <PlayerAvatar
          name={award.player_name}
          customAvatar={award.player_custom_avatar}
          picture={award.player_picture}
          size={first ? 72 : 52}
        />
      </View>
      <Text style={styles.spotName} numberOfLines={1}>
        {award.player_name}
      </Text>
      <Text style={styles.spotStats}>
        {award.stats.elo ?? '-'} Elo · {award.stats.wins ?? 0}W
      </Text>
    </Pressable>
  );
}

function DeckRow({ award }: { award: SeasonAwardResponse }) {
  const style = getSeasonBadgeStyle(award);
  return (
    <Pressable
      onPress={() => openPlayer(award.player_id)}
      accessibilityRole="button"
      style={({ pressed }) => [styles.listRow, pressed && styles.pressed]}
    >
      <View style={[styles.deckRing, { borderColor: style.color }]}>
        {award.commander_image_url ? (
          <CommanderArt uri={award.commander_image_url} deckColors={award.colors} width={34} border={0} round />
        ) : (
          <Text>{style.emoji}</Text>
        )}
      </View>
      <View style={styles.deckInfo}>
        <Text style={styles.listLabel} numberOfLines={1}>
          {award.deck_name}
        </Text>
        <Text style={styles.small} numberOfLines={1}>
          by {award.player_name}
        </Text>
      </View>
      {award.colors.length > 0 && <ColorPips colors={award.colors} size={14} />}
      <View style={styles.deckRight}>
        <Text style={[styles.deckPlace, { color: style.color }]}>#{award.placement}</Text>
        <Text style={styles.small}>{award.stats.win_rate ?? 0}%</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: spacing.lg,
    gap: spacing.md,
    borderRadius: radii.lg + 4,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundImage: `linear-gradient(135deg, ${colors.surface}, ${colors.surfaceGradientEnd})`,
    backgroundColor: colors.surface,
  },
  liveCard: { borderColor: 'rgba(102,126,234,0.4)' },
  cardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  cardTitle: { color: colors.text, fontSize: 20, fontWeight: '700' },
  muted: { color: colors.textMuted, fontSize: 13 },
  small: { color: colors.textMuted, fontSize: 11 },
  spacer: { flex: 1 },
  pressed: { opacity: 0.7 },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.sm,
    minHeight: 48,
    borderRadius: 10,
    backgroundColor: colors.surfaceRaised,
  },
  listLabel: { color: colors.text, fontSize: 14, fontWeight: '600', flexShrink: 1 },
  rank: { width: 20, textAlign: 'center', color: colors.textMuted, fontWeight: '700' },
  elo: { color: colors.primary, fontSize: 14, fontWeight: '700' },
  podium: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  spot: { flex: 1, minWidth: 0, alignItems: 'center', gap: 6 },
  spotLower: { marginTop: spacing.lg },
  ring: { borderRadius: 999, padding: 3 },
  spotName: { color: colors.text, fontSize: 14, fontWeight: '600', maxWidth: '100%' },
  spotStats: { color: colors.textMuted, fontSize: 11 },
  peak: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(167,139,250,0.3)',
    backgroundColor: 'rgba(167,139,250,0.08)',
  },
  peakText: { color: colors.textBody, fontSize: 14, flexShrink: 1 },
  peakName: { color: colors.text, fontWeight: '600' },
  peakValue: { color: PEAK, fontSize: 14, fontWeight: '700' },
  decks: { gap: spacing.sm },
  subhead: { color: colors.textMuted, fontSize: 11, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5 },
  deckRing: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 3,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
  deckInfo: { flex: 1, minWidth: 0 },
  deckRight: { alignItems: 'flex-end' },
  deckPlace: { fontSize: 14, fontWeight: '700' },
});
