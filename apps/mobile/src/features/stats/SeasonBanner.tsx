import { legacyColors as colors, legacyGradients as gradients, legacySpacing as spacing } from '@podpal/tokens';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { SeasonSelector } from '@/components/display/SeasonSelector';
import { daysBetween } from '@/features/stats/format';
import { useSeason } from '@/features/stats/season';

/** Dashboard season bar: selector, time left in the current season, Hall of Fame link */
export function SeasonBanner() {
  const { currentSeason, selected } = useSeason();
  if (!currentSeason) return null;

  const totalDays = daysBetween(currentSeason.start, currentSeason.end) + 1;
  const progress = Math.min(100, Math.max(0, ((totalDays - currentSeason.days_remaining) / totalDays) * 100));

  return (
    <View style={styles.row}>
      <SeasonSelector />
      {selected === 'current' ? (
        <View style={styles.progressRow}>
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${progress}%` }]} />
          </View>
          <Text style={styles.days}>{currentSeason.days_remaining}d left</Text>
        </View>
      ) : (
        <View style={styles.spacer} />
      )}
      <Pressable
        onPress={() => router.push('/seasons')}
        accessibilityRole="button"
        accessibilityLabel="Hall of Fame"
        hitSlop={6}
        style={({ pressed }) => [styles.crown, pressed && styles.pressed]}
      >
        <Text>👑</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  progressRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  track: { flex: 1, height: 6, borderRadius: 3, backgroundColor: colors.surfaceRaised, overflow: 'hidden' },
  fill: {
    height: '100%',
    borderRadius: 3,
    backgroundImage: `linear-gradient(135deg, ${gradients.primary[0]}, ${gradients.primary[1]})`,
  },
  days: { color: colors.textMuted, fontSize: 12 },
  spacer: { flex: 1 },
  crown: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceRaised,
  },
  pressed: { borderColor: '#FFD700' },
});
