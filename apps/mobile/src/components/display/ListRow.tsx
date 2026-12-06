import { legacyColors as colors, legacyFontSizes as fontSizes, legacyRadii as radii, legacySpacing as spacing } from '@podpal/tokens';
import { ChevronRight } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

/** Tappable settings-style row: optional leading element, title, count badge, chevron */
export function ListRow({
  title,
  leading,
  badge,
  onPress,
  disabled,
}: {
  title: string;
  leading?: ReactNode;
  badge?: number;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={badge ? `${title}, ${badge}` : title}
      style={({ pressed }) => [styles.row, pressed && styles.pressed, disabled && styles.disabled]}
    >
      {leading}
      <Text style={styles.title} numberOfLines={1}>
        {title}
      </Text>
      {badge ? <CountBadge count={badge} /> : null}
      <ChevronRight color={colors.textMuted} size={18} />
    </Pressable>
  );
}

export function CountBadge({ count }: { count: number }) {
  return (
    <View style={styles.badge}>
      <Text style={styles.badgeText}>{count}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 48,
    paddingVertical: spacing.sm,
  },
  pressed: { opacity: 0.7 },
  disabled: { opacity: 0.5 },
  title: { flex: 1, color: colors.text, fontSize: fontSizes.md, fontWeight: '500' },
  badge: {
    minWidth: 22,
    height: 22,
    paddingHorizontal: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.warning,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: colors.background, fontSize: fontSizes.xs, fontWeight: '800' },
});
