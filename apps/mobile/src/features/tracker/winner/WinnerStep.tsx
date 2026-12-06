/** Winner and save (port of web's WinnerScreen) */
import type { ActiveGameState, PlayerSlot } from '@podpal/core';
import { legacyColors as colors, legacyFontSizes as fontSizes, legacyRadii as radii, legacySpacing as spacing } from '@podpal/tokens';
import { Image } from 'expo-image';
import { Check, Clock, RotateCcw, Save, Trophy, UsersRound, X } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PillButton, trackerColors } from '@/features/tracker/components/primitives';
import { formatDuration } from '@/features/tracker/layout';

export function WinnerStep({
  players,
  gameState,
  winnerPosition,
  saving,
  error,
  onSave,
  onPlayAgain,
  onDiscard,
  saveLabel = 'Save Match',
  altWin,
}: {
  players: PlayerSlot[];
  gameState?: ActiveGameState;
  winnerPosition?: number;
  saving: boolean;
  error: string | null;
  onSave: () => void;
  /** Omitted for event matches, which end at save */
  onPlayAgain?: () => void;
  onDiscard: () => void;
  saveLabel?: string;
  /** Event tournaments score an alternate-win-condition bonus */
  altWin?: { value: boolean; onChange: (value: boolean) => void };
}) {
  const winner = winnerPosition
    ? players.find((p) => p.position === winnerPosition)
    : players.find((p) => gameState && !gameState.playerStates[p.position]?.eliminated);

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom', 'left', 'right']}>
      <View style={styles.half}>
        {winner && (
          <Animated.View entering={ZoomIn.springify()} style={styles.card}>
            <Trophy color={trackerColors.gold} size={40} />
            {winner.commanderImageUrl ? (
              <Image source={winner.commanderImageUrl} style={styles.art} contentFit="cover" contentPosition="top" />
            ) : null}
            <Text style={styles.name} numberOfLines={1}>
              {winner.playerName}
            </Text>
            <Text style={styles.deck} numberOfLines={1}>
              {winner.deckName}
            </Text>
          </Animated.View>
        )}
      </View>

      <View style={[styles.half, styles.side]}>
        <View style={styles.stat}>
          <Clock color={colors.textMuted} size={16} />
          <Text style={styles.statValue}>{formatDuration(gameState?.elapsedSeconds ?? 0)}</Text>
        </View>
        <View style={styles.stat}>
          <UsersRound color={colors.textMuted} size={16} />
          <Text style={[styles.statValue, styles.statPlayers]}>{players.length}</Text>
        </View>

        {onPlayAgain && (
          <PillButton
            label="Play Again"
            tone="gold"
            icon={<RotateCcw color={colors.background} size={18} />}
            onPress={onPlayAgain}
            disabled={saving}
          />
        )}
        {altWin && (
          <Pressable
            onPress={() => altWin.onChange(!altWin.value)}
            disabled={saving}
            accessibilityRole="switch"
            accessibilityState={{ checked: altWin.value }}
            style={[styles.stat, altWin.value && styles.altWinOn]}
          >
            <Text style={styles.altWinLabel}>Alt Win</Text>
            <View style={[styles.check, altWin.value && styles.checkOn]}>
              {altWin.value && <Check color={colors.text} size={14} />}
            </View>
          </Pressable>
        )}
        <View style={styles.row}>
          <PillButton label="Discard" icon={<X color={colors.text} size={16} />} onPress={onDiscard} disabled={saving} style={styles.grow} />
          <PillButton
            label={saving ? 'Saving…' : saveLabel}
            tone="primary"
            icon={<Save color={colors.text} size={16} />}
            onPress={onSave}
            disabled={saving}
            style={styles.grow}
          />
        </View>
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, flexDirection: 'row', backgroundColor: colors.background, padding: spacing.lg, gap: spacing.lg },
  half: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  side: { alignItems: 'stretch', gap: spacing.md },
  card: {
    minWidth: 220,
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.lg,
    borderRadius: radii.lg,
    borderWidth: 3,
    borderColor: trackerColors.gold,
    backgroundColor: colors.surface,
  },
  art: { width: 100, height: 100, borderRadius: radii.lg, borderWidth: 2, borderColor: trackerColors.gold },
  name: { color: trackerColors.gold, fontSize: 28, fontWeight: '900' },
  deck: { color: colors.textMuted, fontSize: fontSizes.sm, fontStyle: 'italic' },
  stat: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  statValue: { color: trackerColors.gold, fontSize: fontSizes.lg, fontWeight: '700', fontVariant: ['tabular-nums'] },
  statPlayers: { color: colors.primary },
  row: { flexDirection: 'row', gap: spacing.sm },
  grow: { flex: 1 },
  error: { color: colors.danger, fontSize: fontSizes.sm, textAlign: 'center' },
  altWinOn: { borderColor: trackerColors.gold },
  altWinLabel: { color: colors.text, fontSize: fontSizes.md, fontWeight: '600' },
  check: {
    width: 22,
    height: 22,
    borderRadius: radii.sm,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkOn: { backgroundColor: trackerColors.gold, borderColor: trackerColors.gold },
});
