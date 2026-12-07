/** Player count, facing and starting life (port of web's GameSetup) */
import { FACING_LABELS, FACINGS, PLAYER_COUNTS, type Facing } from '@podpal/core';
import { legacyColors as colors, legacyFontSizes as fontSizes, legacyRadii as radii, legacySpacing as spacing } from '@podpal/tokens';
import { Minus, Plus, Zap } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CloseButton, PillButton, trackerColors } from '@/features/tracker/components/primitives';
import { LIFE_PRESETS, MAX_LIFE, MIN_LIFE } from '@/features/tracker/layout';

export function SetupStep({
  initialPlayerCount,
  initialStartingLife,
  initialFacing = 'across',
  isQuickPlay,
  canQuickPlay,
  onNext,
  onQuickPlay,
  onExit,
}: {
  initialPlayerCount: number;
  initialStartingLife: number;
  initialFacing?: Facing;
  isQuickPlay: boolean;
  /** Offer the quick-play shortcut beside Next (normal mode only) */
  canQuickPlay: boolean;
  onNext: (playerCount: number, startingLife: number, facing: Facing) => void;
  onQuickPlay: (playerCount: number, startingLife: number, facing: Facing) => void;
  onExit: () => void;
}) {
  const [playerCount, setPlayerCount] = useState(PLAYER_COUNTS.includes(initialPlayerCount) ? initialPlayerCount : 4);
  const [facing, setFacing] = useState<Facing>(initialFacing);
  const [life, setLife] = useState(initialStartingLife);
  const changeLife = (delta: number) => setLife((v) => Math.min(MAX_LIFE, Math.max(MIN_LIFE, v + delta)));

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom', 'left', 'right']}>
      <View style={styles.header}>
        <CloseButton onPress={onExit} label="Exit" />
        <Text style={styles.title}>{isQuickPlay ? 'Quick Play' : 'Match Setup'}</Text>
        <View style={styles.headerSpacer} />
      </View>

      <View style={styles.body}>
        <View style={styles.table}>
          <View style={[styles.section, styles.grow]}>
            <Text style={styles.label}>Players</Text>
            <View style={styles.row}>
              {PLAYER_COUNTS.map((count) => (
                <Pressable
                  key={count}
                  onPress={() => setPlayerCount(count)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: playerCount === count }}
                  style={[styles.countBtn, playerCount === count && styles.countBtnOn]}
                >
                  <Text style={styles.countText}>{count}</Text>
                </Pressable>
              ))}
            </View>
          </View>

          <View style={[styles.section, styles.grow]}>
            <Text style={styles.label}>Facing</Text>
            <View style={[styles.row, styles.grow]}>
              {FACINGS.map((way) => (
                <Pressable
                  key={way}
                  onPress={() => setFacing(way)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: facing === way }}
                  style={[styles.countBtn, facing === way && styles.countBtnOn]}
                >
                  <Text style={styles.facingText} numberOfLines={1}>
                    {FACING_LABELS[way]}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.label}>Starting Life</Text>
          <View style={styles.lifeRow}>
            <Pressable
              onPress={() => changeLife(-1)}
              accessibilityRole="button"
              accessibilityLabel="Less life"
              style={({ pressed }) => [styles.stepBtn, pressed && styles.stepBtnPressed]}
            >
              <Minus color={colors.text} size={28} />
            </Pressable>
            <Text style={styles.life}>{life}</Text>
            <Pressable
              onPress={() => changeLife(1)}
              accessibilityRole="button"
              accessibilityLabel="More life"
              style={({ pressed }) => [styles.stepBtn, pressed && styles.stepBtnPressed]}
            >
              <Plus color={colors.text} size={28} />
            </Pressable>
            <View style={styles.presets}>
              {LIFE_PRESETS.map((preset) => (
                <Pressable
                  key={preset}
                  onPress={() => setLife(preset)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: life === preset }}
                  style={[styles.preset, life === preset && styles.presetOn]}
                >
                  <Text style={[styles.presetText, life === preset && styles.presetTextOn]}>{preset}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        </View>
      </View>

      <View style={styles.actions}>
        {isQuickPlay ? (
          <PillButton label="Start Game" tone="success" onPress={() => onQuickPlay(playerCount, life, facing)} style={styles.grow} />
        ) : (
          <>
            <PillButton label="Next" tone="primary" onPress={() => onNext(playerCount, life, facing)} style={styles.grow} />
            {canQuickPlay && (
              <PillButton
                tone="secondary"
                accessibilityLabel="Quick Play"
                onPress={() => onQuickPlay(playerCount, life, facing)}
                icon={<Zap color={colors.textMuted} size={20} />}
                style={styles.zap}
              />
            )}
          </>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerSpacer: { width: 44 },
  title: { color: colors.primary, fontSize: fontSizes.xl, fontWeight: '700' },
  body: { flex: 1, justifyContent: 'center', gap: spacing.lg },
  // Players and Facing share a row: a landscape phone has no height for a row each
  table: { flexDirection: 'row', gap: spacing.xl },
  section: { gap: spacing.sm },
  label: { color: colors.textMuted, fontSize: fontSizes.sm, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5 },
  row: { flexDirection: 'row', gap: spacing.sm },
  countBtn: {
    flex: 1,
    paddingVertical: spacing.md,
    borderRadius: radii.md,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countBtnOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  countText: { color: colors.text, fontSize: fontSizes.lg, fontWeight: '700' },
  facingText: { color: colors.text, fontSize: fontSizes.md, fontWeight: '700' },
  lifeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.lg },
  stepBtn: {
    width: 56,
    height: 56,
    borderRadius: radii.lg,
    backgroundColor: trackerColors.raised,
    borderWidth: 2,
    borderColor: trackerColors.raisedBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnPressed: { backgroundColor: colors.primary, borderColor: colors.primary },
  life: { color: colors.success, fontSize: 48, fontWeight: '800', minWidth: 100, textAlign: 'center', fontVariant: ['tabular-nums'] },
  presets: { flexDirection: 'row', gap: spacing.sm, marginLeft: spacing.lg },
  preset: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  presetOn: { borderColor: colors.success, backgroundColor: 'rgba(16,185,129,0.2)' },
  presetText: { color: colors.textMuted, fontSize: fontSizes.sm, fontWeight: '600' },
  presetTextOn: { color: colors.success },
  actions: { flexDirection: 'row', gap: spacing.sm },
  grow: { flex: 1 },
  zap: { width: 56, paddingHorizontal: 0 },
});
