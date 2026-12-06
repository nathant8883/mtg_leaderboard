import type { DeckLeaderboardEntry, PlayerLeaderboardEntry } from '@podpal/api-client';
import { getEloTier, getWinRateTier, TIERS, type TierLetter } from '@podpal/core';
import { legacyColors as colors, legacyRadii as radii, legacySpacing as spacing } from '@podpal/tokens';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ColorPips } from '@/components/display/ColorPips';
import { CommanderArt } from '@/components/display/CommanderArt';
import { EloChange } from '@/components/display/EloChange';
import { PlayerAvatar } from '@/components/display/PlayerAvatar';
import { RankBadge } from '@/components/display/RankBadge';
import { SeasonBadgeChips } from '@/components/display/SeasonBadgeChips';
import { TierBadge } from '@/components/display/TierBadge';
import { MIN_GAMES_FOR_RANKING } from '@/features/stats/format';

/** Rank numbers count ranked entries only; unranked entries get null */
export function withRanks<T extends { ranked: boolean }>(entries: T[]): { entry: T; rank: number | null }[] {
  let ranked = 0;
  return entries.map((entry) => ({ entry, rank: entry.ranked ? ++ranked : null }));
}

/** Elos of ranked players, for percentile tiers */
export function rankedElos(players: PlayerLeaderboardEntry[]): number[] {
  return players.filter((p) => p.ranked && p.elo).map((p) => p.elo as number);
}

function gamesNeeded(gamesPlayed: number) {
  const needed = Math.max(1, MIN_GAMES_FOR_RANKING - gamesPlayed);
  return `+${needed} game${needed === 1 ? '' : 's'}`;
}

/** Full leaderboard card: avatar, Elo with trend, win rate and micro stats */
export function PlayerLeaderboardCard({
  player,
  rank,
  tier,
  seasonView,
  onPress,
}: {
  player: PlayerLeaderboardEntry;
  rank: number | null;
  tier: TierLetter;
  seasonView: boolean;
  onPress: () => void;
}) {
  const ranked = player.ranked;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.card, !ranked && styles.unranked, pressed && styles.pressed]}
    >
      <View style={styles.headerRow}>
        <View>
          <PlayerAvatar
            name={player.player_name}
            customAvatar={player.custom_avatar}
            picture={player.picture}
            avatar={player.avatar}
            size={56}
          />
          <View style={styles.rankOverlay}>
            <RankBadge rank={rank} size={24} />
          </View>
        </View>
        <View style={styles.info}>
          <Text style={styles.name} numberOfLines={1}>
            {player.player_name}
          </Text>
          <SeasonBadgeChips badges={player.season_badges} />
          {!ranked && <Text style={styles.muted}>{gamesNeeded(player.games_played)}</Text>}
        </View>
        {ranked && <TierBadge tier={tier} />}
      </View>

      <View style={styles.boxRow}>
        <View style={styles.box}>
          <Text style={styles.boxLabel}>{seasonView ? 'Season Elo' : 'Elo'}</Text>
          {player.elo ? (
            <View style={styles.eloRow}>
              <Text style={[styles.boxValue, { color: TIERS[tier].color }]}>{player.elo}</Text>
              <EloChange change={player.elo_change} />
            </View>
          ) : (
            <Text style={[styles.boxValue, styles.dim]}>—</Text>
          )}
        </View>
        <View style={styles.box}>
          <Text style={styles.boxLabel}>Win Rate</Text>
          <Text style={[styles.boxValue, { color: ranked ? colors.textBody : colors.textMuted }]}>
            {player.win_rate.toFixed(1)}%
          </Text>
        </View>
      </View>

      <View style={styles.microRow}>
        <Micro value={player.games_played} label="Games" />
        <Micro value={player.wins} label="Wins" />
        <Micro value={player.losses} label="Losses" />
        <Micro value={player.deck_count} label="Decks" />
      </View>
    </Pressable>
  );
}

/** Full deck leaderboard card: framed commander art, record and win rate tier */
export function DeckLeaderboardCard({
  deck,
  rank,
  onPress,
}: {
  deck: DeckLeaderboardEntry;
  rank: number | null;
  onPress: () => void;
}) {
  const tier = getWinRateTier(deck.win_rate / 100);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.card, !deck.ranked && styles.unranked, pressed && styles.pressed]}
    >
      <View style={styles.headerRow}>
        <View>
          <CommanderArt uri={deck.commander_image_url} deckColors={deck.colors} width={64} height={88} />
          <View style={styles.rankOverlay}>
            <RankBadge rank={rank} size={24} />
          </View>
        </View>
        <View style={styles.info}>
          <Text style={styles.name} numberOfLines={1}>
            {deck.deck_name}
          </Text>
          <SeasonBadgeChips badges={deck.season_badges} />
          <Text style={styles.muted} numberOfLines={1}>
            {deck.commander}
          </Text>
          <Text style={styles.faint} numberOfLines={1}>
            by {deck.player_name}
          </Text>
          <ColorPips colors={deck.colors} />
        </View>
      </View>

      <View style={styles.footerRow}>
        <Pill value={deck.games_played} label="games" />
        <Pill value={`${deck.wins}-${deck.losses}`} label="record" />
        <View style={styles.spacer} />
        {deck.ranked ? (
          <View style={styles.eloRow}>
            <Text style={styles.rate}>{deck.win_rate.toFixed(1)}%</Text>
            <TierBadge tier={tier} variant="compact" size="sm" />
          </View>
        ) : (
          <Text style={styles.muted}>{gamesNeeded(deck.games_played)}</Text>
        )}
      </View>
    </Pressable>
  );
}

/** Compact dashboard row for a top player */
export function TopPlayerRow({
  player,
  rank,
  elos,
  onPress,
}: {
  player: PlayerLeaderboardEntry;
  rank: number;
  elos: number[];
  onPress: () => void;
}) {
  const tier = getEloTier(player.elo ?? undefined, elos);
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <View>
        <PlayerAvatar
          name={player.player_name}
          customAvatar={player.custom_avatar}
          picture={player.picture}
          avatar={player.avatar}
          size={56}
        />
        <View style={styles.rankOverlay}>
          <RankBadge rank={rank} size={24} />
        </View>
      </View>
      <View style={styles.info}>
        <View style={styles.nameRow}>
          <Text style={styles.name} numberOfLines={1}>
            {player.player_name}
          </Text>
          <SeasonBadgeChips badges={player.season_badges} max={1} />
        </View>
        <Text style={styles.muted}>
          {player.wins}-{player.losses} ({player.win_rate.toFixed(0)}%)
        </Text>
      </View>
      <View style={styles.right}>
        {player.elo ? (
          <>
            <View style={styles.eloRow}>
              <Text style={[styles.big, { color: TIERS[tier].color }]}>{player.elo}</Text>
              <EloChange change={player.elo_change} arrow={false} />
            </View>
            <TierBadge tier={tier} variant="pill" size="sm" />
          </>
        ) : (
          <Text style={[styles.big, styles.dim]}>-</Text>
        )}
      </View>
    </Pressable>
  );
}

/** Compact dashboard row for a top deck */
export function TopDeckRow({ deck, rank, onPress }: { deck: DeckLeaderboardEntry; rank: number; onPress: () => void }) {
  const tier = getWinRateTier(deck.win_rate / 100);
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <View>
        <CommanderArt uri={deck.commander_image_url} deckColors={deck.colors} width={56} height={78} />
        <View style={styles.rankOverlay}>
          <RankBadge rank={rank} size={24} />
        </View>
      </View>
      <View style={styles.info}>
        <View style={styles.nameRow}>
          <Text style={styles.name} numberOfLines={1}>
            {deck.deck_name}
          </Text>
          <SeasonBadgeChips badges={deck.season_badges} max={1} />
        </View>
        <Text style={styles.muted} numberOfLines={1}>
          {deck.commander}
        </Text>
        <Text style={styles.faint} numberOfLines={1}>
          by {deck.player_name}
        </Text>
        <Text style={styles.muted}>
          {deck.wins}-{deck.losses}
        </Text>
      </View>
      <View style={styles.right}>
        <Text style={[styles.big, { color: TIERS[tier].color }]}>{deck.win_rate.toFixed(0)}%</Text>
        <TierBadge tier={tier} variant="pill" size="sm" />
      </View>
    </Pressable>
  );
}

function Micro({ value, label }: { value: number; label: string }) {
  return (
    <View style={styles.micro}>
      <Text style={styles.microValue}>{value}</Text>
      <Text style={styles.microLabel}>{label}</Text>
    </View>
  );
}

function Pill({ value, label }: { value: number | string; label: string }) {
  return (
    <View style={styles.pill}>
      <Text style={styles.pillValue}>{value}</Text>
      <Text style={styles.pillLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: spacing.lg,
    gap: spacing.md,
  },
  unranked: { opacity: 0.7 },
  pressed: { opacity: 0.8, transform: [{ scale: 0.98 }] },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  rankOverlay: { position: 'absolute', top: -8, left: -8 },
  info: { flex: 1, minWidth: 0, gap: 3, justifyContent: 'center' },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6, minWidth: 0 },
  name: { color: colors.text, fontSize: 17, fontWeight: '700', flexShrink: 1 },
  muted: { color: colors.textMuted, fontSize: 13 },
  faint: { color: colors.textFaint, fontSize: 12 },
  dim: { color: colors.textMuted },
  boxRow: { flexDirection: 'row', gap: spacing.md },
  box: { flex: 1, padding: spacing.md, backgroundColor: colors.surfaceRaised, borderRadius: 10, gap: 4 },
  boxLabel: { color: colors.textMuted, fontSize: 10, textTransform: 'uppercase', letterSpacing: 0.5 },
  boxValue: { fontSize: 18, fontWeight: '700', fontVariant: ['tabular-nums'] },
  eloRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  microRow: { flexDirection: 'row', gap: spacing.sm },
  micro: { flex: 1, alignItems: 'center', paddingVertical: spacing.sm, borderRadius: radii.md, backgroundColor: colors.background },
  microValue: { color: colors.text, fontSize: 16, fontWeight: '700' },
  microLabel: { color: colors.textMuted, fontSize: 10, textTransform: 'uppercase' },
  footerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  spacer: { flex: 1 },
  pill: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 4,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceRaised,
  },
  pillValue: { color: colors.text, fontSize: 13, fontWeight: '700' },
  pillLabel: { color: colors.textMuted, fontSize: 11 },
  rate: { color: colors.text, fontSize: 20, fontWeight: '700' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundImage: 'linear-gradient(135deg, #25262B, #27282D)',
    backgroundColor: colors.surfaceRaised,
  },
  right: { alignItems: 'center', gap: 4, minWidth: 80 },
  big: { fontSize: 22, fontWeight: '700', fontVariant: ['tabular-nums'] },
});
