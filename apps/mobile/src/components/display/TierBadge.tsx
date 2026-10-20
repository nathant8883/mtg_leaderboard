import { TIERS, type TierLetter } from '@podpal/core';
import { StyleSheet, Text, View } from 'react-native';

/**
 * Tier badge: 'badge' is icon + letter on a tinted gradient, 'pill' adds a
 * border, 'compact' is the icon in a square.
 */
export function TierBadge({
  tier,
  variant = 'badge',
  size = 'md',
}: {
  tier: TierLetter;
  variant?: 'badge' | 'pill' | 'compact';
  size?: 'sm' | 'md';
}) {
  const config = TIERS[tier];
  const fontSize = size === 'sm' ? 11 : 14;

  if (variant === 'compact') {
    const side = size === 'sm' ? 24 : 32;
    return (
      <View
        style={[styles.compact, { width: side, height: side, borderColor: `${config.color}55`, backgroundColor: `${config.color}22` }]}
        accessibilityLabel={`${tier} tier`}
      >
        <Text style={{ fontSize }}>{config.icon}</Text>
      </View>
    );
  }

  return (
    <View
      style={[
        styles.badge,
        size === 'sm' ? styles.sm : styles.md,
        {
          borderColor: `${config.color}${variant === 'pill' ? '66' : '30'}`,
          backgroundImage: `linear-gradient(135deg, ${config.color}33, ${config.color}1A)`,
        },
      ]}
      accessibilityLabel={`${tier} tier`}
    >
      <Text style={{ fontSize }}>{config.icon}</Text>
      <Text style={[styles.letter, { fontSize, color: config.color }]}>{tier}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, alignSelf: 'flex-start' },
  sm: { gap: 3, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  md: { gap: 5, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6 },
  letter: { fontWeight: '800' },
  compact: { alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: 6 },
});
