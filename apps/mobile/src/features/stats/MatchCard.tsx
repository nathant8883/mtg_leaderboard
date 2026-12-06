import type { MatchPlayerResponse, MatchResponse } from '@podpal/api-client';
import { legacyColors as colors, legacyRadii as radii, legacySpacing as spacing } from '@podpal/tokens';
import { Clock, Trophy } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { CommanderArt } from '@/components/display/CommanderArt';
import { formatDuration, formatRelativeDate } from '@/features/stats/format';
import type { MatchExtras } from '@/features/stats/useMatchEnrichment';

const GOLD = '#FFA500';

/** Match summary: winner up top with large art, then the other placements */
export function MatchCard({
  match,
  extras,
  onPress,
}: {
  match: MatchResponse;
  extras: MatchExtras;
  onPress: () => void;
}) {
  const duration = formatDuration(match.duration_seconds);
  const is1v1 = match.players.length === 2;
  const winner = match.players.find((p) => p.is_winner);
  const others = match.players
    .filter((p) => !p.is_winner)
    .sort((a, b) =>
      a.elimination_order && b.elimination_order
        ? a.elimination_order - b.elimination_order
        : a.player_name.localeCompare(b.player_name),
    );
  const wentFirst = (player: MatchPlayerResponse) =>
    match.first_player_position !== null && match.players[match.first_player_position] === player;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <View style={styles.header}>
        <Text style={styles.meta}>{formatRelativeDate(match.match_date)}</Text>
        <View style={styles.headerRight}>
          {match.event_round !== null && <Tag label={`Rd ${match.event_round}`} />}
          {is1v1 && <Tag label="1v1" color={colors.primary} />}
          {duration && (
            <View style={styles.duration}>
              <Clock color={colors.textMuted} size={12} />
              <Text style={styles.meta}>{duration}</Text>
            </View>
          )}
        </View>
      </View>

      {winner && (
        <View style={styles.winner}>
          <CommanderArt uri={extras.commanderImage(winner.deck_id)} deckColors={winner.deck_colors} width={72} />
          <View style={styles.info}>
            <View style={styles.nameRow}>
              <Trophy color={GOLD} size={16} />
              <Text style={styles.winnerName} numberOfLines={1}>
                {winner.player_name}
              </Text>
              {wentFirst(winner) && <Tag label="1st" color={colors.primary} />}
            </View>
            <Text style={styles.deck} numberOfLines={1}>
              {winner.deck_name}
            </Text>
            {winner.borrowed_from_player_name && (
              <Text style={styles.borrowed}>Borrowed from {winner.borrowed_from_player_name}</Text>
            )}
            <EloDelta point={extras.elo(match.id, winner.player_id)} />
          </View>
        </View>
      )}

      {!is1v1 &&
        others.map((player, index) => (
          <View key={`${player.player_id}-${player.deck_id}`} style={styles.placement}>
            <View>
              <CommanderArt
                uri={extras.commanderImage(player.deck_id)}
                deckColors={player.deck_colors}
                width={40}
                border={2}
                radius={6}
              />
              <PlacementDot place={player.elimination_order || index + 2} />
            </View>
            <View style={styles.info}>
              <View style={styles.nameRow}>
                <Text style={styles.name} numberOfLines={1}>
                  {player.player_name}
                </Text>
                {wentFirst(player) && <Tag label="1st" color={colors.primary} />}
              </View>
              <Text style={styles.deckSmall} numberOfLines={1}>
                {player.deck_name}
              </Text>
              {player.borrowed_from_player_name && (
                <Text style={styles.borrowed}>Borrowed from {player.borrowed_from_player_name}</Text>
              )}
            </View>
            <EloDelta point={extras.elo(match.id, player.player_id)} />
          </View>
        ))}
    </Pressable>
  );
}

export function EloDelta({ point }: { point?: { change: number; elo: number } }) {
  if (!point) return null;
  const up = point.change >= 0;
  const color = up ? '#4ADE80' : '#F87171';
  return (
    <View style={styles.eloRow}>
      <View style={[styles.eloPill, { backgroundColor: `${color}1A` }]}>
        <Text style={[styles.eloText, { color }]}>
          {up ? '+' : ''}
          {Math.round(point.change)}
        </Text>
      </View>
      <Text style={styles.meta}>({Math.round(point.elo)})</Text>
    </View>
  );
}

function PlacementDot({ place }: { place: number }) {
  const background =
    place === 2
      ? 'linear-gradient(135deg, #D1D5DB, #9CA3AF)'
      : place === 3
        ? 'linear-gradient(135deg, #D97706, #B45309)'
        : undefined;
  return (
    <View style={[styles.dot, background ? { backgroundImage: background } : styles.dotPlain]}>
      <Text style={[styles.dotText, { color: place === 2 ? '#1F2937' : place === 3 ? colors.text : colors.textMuted }]}>
        {place}
      </Text>
    </View>
  );
}

function Tag({ label, color = colors.textMuted }: { label: string; color?: string }) {
  return (
    <View style={[styles.tag, { backgroundColor: `${color}33` }]}>
      <Text style={[styles.tagText, { color }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: 'rgba(37,38,43,0.5)',
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: spacing.md,
    gap: spacing.sm,
  },
  pressed: { opacity: 0.8 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  duration: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  meta: { color: colors.textMuted, fontSize: 12 },
  winner: {
    flexDirection: 'row',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radii.md,
    borderLeftWidth: 3,
    borderLeftColor: 'rgba(255,165,0,0.5)',
    backgroundImage: 'linear-gradient(90deg, rgba(255,165,0,0.08), rgba(255,165,0,0))',
  },
  info: { flex: 1, minWidth: 0, justifyContent: 'center', gap: 2 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  winnerName: { color: colors.text, fontSize: 15, fontWeight: '600', flexShrink: 1 },
  name: { color: colors.text, fontSize: 14, fontWeight: '500', flexShrink: 1 },
  deck: { color: colors.textMuted, fontSize: 14, marginBottom: 4 },
  deckSmall: { color: colors.textMuted, fontSize: 12 },
  borrowed: { color: 'rgba(251,191,36,0.8)', fontSize: 10 },
  placement: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.sm,
    borderRadius: radii.md,
    backgroundColor: 'rgba(37,38,43,0.3)',
  },
  dot: {
    position: 'absolute',
    top: -4,
    left: -4,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotPlain: { backgroundColor: colors.border },
  dotText: { fontSize: 10, fontWeight: '800' },
  eloRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  eloPill: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  eloText: { fontSize: 12, fontWeight: '700' },
  tag: { borderRadius: 4, paddingHorizontal: 6, paddingVertical: 1 },
  tagText: { fontSize: 10, fontWeight: '700' },
});
