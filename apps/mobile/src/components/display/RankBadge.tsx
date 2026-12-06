import { legacyColors as colors, legacyGradients as gradients } from '@podpal/tokens';
import { StyleSheet, Text, View } from 'react-native';

const MEDALS = {
  1: { gradient: gradients.gold, text: colors.surface, glow: 'rgba(255, 215, 0, 0.6)' },
  2: { gradient: gradients.silver, text: colors.surface, glow: 'rgba(192, 192, 192, 0.5)' },
  3: { gradient: gradients.bronze, text: colors.text, glow: 'rgba(205, 127, 50, 0.5)' },
} as const;

/** Round rank number: gold, silver and bronze for the top three; "—" when unranked */
export function RankBadge({ rank, size = 28 }: { rank: number | null; size?: number }) {
  const medal = rank !== null && rank <= 3 ? MEDALS[rank as 1 | 2 | 3] : null;

  return (
    <View
      style={[
        styles.badge,
        { width: size, height: size, borderRadius: size / 2 },
        medal
          ? {
              backgroundImage: `linear-gradient(135deg, ${medal.gradient[0]}, ${medal.gradient[1]})`,
              boxShadow: `0 0 8px ${medal.glow}`,
            }
          : styles.plain,
      ]}
    >
      <Text style={[styles.text, { fontSize: size * 0.45, color: medal ? medal.text : colors.textMuted }]}>
        {rank ?? '—'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
  },
  plain: { backgroundColor: colors.border },
  text: { fontWeight: '800' },
});
