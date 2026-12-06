import type { MatchPlayerResponse, MatchResponse } from '@podpal/api-client';
import { matchesGetMatchOptions } from '@podpal/api-client/query';
import { legacyColors as colors, legacyRadii as radii, legacySpacing as spacing } from '@podpal/tokens';
import { useQuery } from '@tanstack/react-query';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Calendar, Clock, Crown, Flag, Medal, Skull, Swords, Trophy, Users } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { ColorPips } from '@/components/display/ColorPips';
import { CommanderArt } from '@/components/display/CommanderArt';
import { ErrorState } from '@/components/display/Section';
import { Card, Loading } from '@/components/ui';
import { formatDuration, formatLongDate, ordinal } from '@/features/stats/format';
import { EloDelta } from '@/features/stats/MatchCard';
import { StatsScroll } from '@/features/stats/StatsScroll';
import { usePullToRefresh } from '@/features/stats/usePullToRefresh';
import { useMatchEnrichment } from '@/features/stats/useMatchEnrichment';

const GOLD = '#FFD700';
const SILVER = '#C0C0C0';
const BRONZE = '#CD7F32';
const WINNER = '#FFA500';
const KILL = '#EF4444';
const SCOOP = '#60A5FA';
const ELIMINATED = '#9CA3AF';

export default function MatchDetailScreen() {
  const { matchId } = useLocalSearchParams<{ matchId: string }>();
  const match = useQuery(matchesGetMatchOptions({ path: { match_id: matchId } }));
  const { refreshing, onRefresh } = usePullToRefresh([match]);

  return (
    <>
      <Stack.Screen options={{ title: 'Match' }} />
      {match.isPending ? (
        <Loading />
      ) : match.isError ? (
        <ErrorState title="Match not found" onRetry={() => void match.refetch()} />
      ) : (
        <MatchDetail
          match={match.data}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
        />
      )}
    </>
  );
}

function sortPlayers(players: MatchPlayerResponse[], hasOrder: boolean) {
  return [...players].sort((a, b) =>
    hasOrder ? (a.elimination_order ?? 999) - (b.elimination_order ?? 999) : Number(b.is_winner) - Number(a.is_winner),
  );
}

function MatchDetail({
  match,
  refreshControl,
}: {
  match: MatchResponse;
  refreshControl: React.ReactElement<React.ComponentProps<typeof RefreshControl>>;
}) {
  const extras = useMatchEnrichment([match]);
  const hasOrder = match.players.some((p) => p.elimination_order !== null);
  const players = sortPlayers(match.players, hasOrder);
  const kills = (playerId: string) => match.players.filter((p) => p.eliminated_by_player_id === playerId).length;
  const nameOf = (playerId: string) => match.players.find((p) => p.player_id === playerId)?.player_name ?? 'Unknown';

  return (
    <StatsScroll refreshControl={refreshControl}>
      <Card style={styles.info}>
        <InfoRow icon={<Calendar color={colors.primary} size={18} />} label="Date" value={formatLongDate(match.match_date)} />
        <InfoRow
          icon={<Clock color={colors.primary} size={18} />}
          label="Duration"
          value={formatDuration(match.duration_seconds) ?? '—'}
        />
        <InfoRow icon={<Users color={colors.primary} size={18} />} label="Players" value={String(match.players.length)} />
      </Card>

      <Text style={styles.sectionTitle}>{hasOrder ? 'Final Standings' : 'Result'}</Text>

      {players.map((player) => {
        const killCount = kills(player.player_id);
        return (
          <Pressable
            key={`${player.player_id}-${player.deck_id}`}
            onPress={() => router.push({ pathname: '/players/[playerId]', params: { playerId: player.player_id } })}
            accessibilityRole="button"
            style={({ pressed }) => [styles.playerCard, player.is_winner && styles.winnerCard, pressed && styles.pressed]}
          >
            {hasOrder && player.elimination_order !== null ? (
              <Placement place={player.elimination_order} />
            ) : player.is_winner ? (
              <Banner icon={<Trophy color={WINNER} size={18} />} label="Winner" color={WINNER} />
            ) : null}

            <View style={styles.playerRow}>
              <CommanderArt uri={extras.commanderImage(player.deck_id)} deckColors={player.deck_colors} width={56} />
              <View style={styles.playerInfo}>
                <Text style={styles.playerName} numberOfLines={1}>
                  {player.player_name}
                </Text>
                <Text style={styles.deckName} numberOfLines={1}>
                  {player.deck_name}
                </Text>
                {player.borrowed_from_player_name && (
                  <Text style={styles.borrowed}>Borrowed from {player.borrowed_from_player_name}</Text>
                )}
                <EloDelta point={extras.elo(match.id, player.player_id)} />
              </View>
              <ColorPips colors={player.deck_colors} />
            </View>

            {hasOrder && (killCount > 0 || (!player.is_winner && player.elimination_type)) && (
              <View style={styles.chips}>
                {killCount > 0 && (
                  <Chip icon={<Skull color={KILL} size={14} />} color={KILL} label={`${killCount} ${killCount === 1 ? 'Kill' : 'Kills'}`} />
                )}
                {!player.is_winner && player.elimination_type === 'scoop' && (
                  <Chip icon={<Flag color={SCOOP} size={14} />} color={SCOOP} label="Scooped" />
                )}
                {!player.is_winner && player.elimination_type && player.elimination_type !== 'scoop' && (
                  <Chip
                    icon={<Swords color={ELIMINATED} size={14} />}
                    color={ELIMINATED}
                    label={`Eliminated by ${player.eliminated_by_player_id ? nameOf(player.eliminated_by_player_id) : 'Unknown'}`}
                  />
                )}
              </View>
            )}
          </Pressable>
        );
      })}
    </StatsScroll>
  );
}

function Placement({ place }: { place: number }) {
  const icon =
    place === 1 ? (
      <Crown color={GOLD} size={18} />
    ) : place <= 3 ? (
      <Medal color={place === 2 ? SILVER : BRONZE} size={18} />
    ) : undefined;
  return <Banner icon={icon} label={`${ordinal(place)} Place`} color={colors.primary} />;
}

function Banner({ icon, label, color }: { icon?: ReactNode; label: string; color: string }) {
  return (
    <View style={[styles.banner, { backgroundColor: `${color}1A`, borderColor: `${color}40` }]}>
      {icon}
      <Text style={[styles.bannerText, { color }]}>{label}</Text>
    </View>
  );
}

function Chip({ icon, label, color }: { icon: ReactNode; label: string; color: string }) {
  return (
    <View style={[styles.chip, { backgroundColor: `${color}1A`, borderColor: `${color}33` }]}>
      {icon}
      <Text style={[styles.chipText, { color }]}>{label}</Text>
    </View>
  );
}

function InfoRow({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <View style={styles.infoRow}>
      {icon}
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  info: { gap: spacing.md },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  infoLabel: { color: colors.textMuted, fontSize: 12, textTransform: 'uppercase', letterSpacing: 0.5, width: 72 },
  infoValue: { color: colors.text, fontSize: 15, fontWeight: '600', flex: 1, textAlign: 'right' },
  sectionTitle: { color: colors.text, fontSize: 20, fontWeight: '600', marginTop: spacing.sm },
  playerCard: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.lg + 4,
    padding: spacing.lg,
    gap: spacing.md,
    backgroundImage: 'linear-gradient(135deg, #25262B, #27282D)',
    backgroundColor: colors.surfaceRaised,
  },
  winnerCard: { borderColor: WINNER },
  pressed: { opacity: 0.8 },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
    borderWidth: 1,
  },
  bannerText: { fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  playerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  playerInfo: { flex: 1, minWidth: 0, gap: 3 },
  playerName: { color: colors.text, fontSize: 18, fontWeight: '600' },
  deckName: { color: colors.textMuted, fontSize: 14 },
  borrowed: { color: 'rgba(251,191,36,0.8)', fontSize: 11 },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.sm,
    borderWidth: 1,
  },
  chipText: { fontSize: 12, fontWeight: '600' },
});
