import { legacyColors as colors, legacyRadii as radii, legacySpacing as spacing } from '@podpal/tokens';
import { Info, type LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { ErrorState } from '@/components/display/Section';
import { EmptyState } from '@/components/ui';

import type { Tone } from './shape';

export const TONE_COLORS: Record<Tone, string> = {
  good: colors.accentCyan,
  neutral: colors.text,
  warn: '#FFA500',
  bad: '#FF6B6B',
};

/**
 * Loading, error and empty states for a tab's queries, so each tab only
 * renders its content once every query it needs has data.
 */
export function TabState({
  pending,
  error,
  onRetry,
  empty,
  emptyTitle,
  children,
}: {
  pending: boolean;
  error: boolean;
  onRetry: () => void;
  empty: boolean;
  emptyTitle: string;
  children: () => ReactNode;
}) {
  if (pending) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }
  if (error) return <ErrorState onRetry={onRetry} />;
  if (empty) return <EmptyState title={emptyTitle} />;
  return <View style={styles.tab}>{children()}</View>;
}

/** Label over a value; `inset` sits on a card, otherwise it is its own card */
export function StatTile({
  label,
  value,
  detail,
  icon: Icon,
  iconColor = colors.textMuted,
  valueColor = colors.text,
  inset = false,
  onPress,
  size = 'md',
}: {
  label: string;
  value: ReactNode;
  detail?: string;
  icon?: LucideIcon;
  iconColor?: string;
  valueColor?: string;
  inset?: boolean;
  onPress?: () => void;
  size?: 'sm' | 'md';
}) {
  const body = (
    <>
      <View style={styles.tileLabelRow}>
        {Icon && <Icon color={iconColor} size={12} />}
        <Text style={styles.tileLabel} numberOfLines={1}>
          {label}
        </Text>
        {onPress && <Info color={colors.textMuted} size={10} />}
      </View>
      <Text
        style={[size === 'sm' ? styles.tileValueSm : styles.tileValue, { color: valueColor }]}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {value}
      </Text>
      {detail !== undefined && <Text style={styles.tileDetail}>{detail}</Text>}
    </>
  );
  const style = [styles.tile, inset ? styles.inset : styles.card];
  if (!onPress) return <View style={style}>{body}</View>;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [...style, pressed && styles.pressed]}
    >
      {body}
    </Pressable>
  );
}

/** Row of equal-width tiles */
export function TileRow({ children }: { children: ReactNode }) {
  return <View style={styles.tileRow}>{children}</View>;
}

/** One row in an explainer sheet: colored icon, name, criterion */
export function LegendRow({
  icon,
  color,
  title,
  detail,
}: {
  icon: ReactNode;
  color: string;
  title: string;
  detail: string;
}) {
  return (
    <View style={styles.legendRow}>
      <View style={[styles.legendIcon, { backgroundColor: `${color}33` }]}>{icon}</View>
      <Text style={[styles.legendTitle, { color }]}>{title}</Text>
      <Text style={styles.legendDetail}>{detail}</Text>
    </View>
  );
}

/** Column headings over a list, aligned with the value columns of its rows */
export function ListHeader({ columns }: { columns: { label: string; width: number }[] }) {
  return (
    <View style={styles.listHeader}>
      <View style={styles.flex} />
      {columns.map((c) => (
        <Text key={c.label} style={[styles.listHeaderLabel, { width: c.width }]}>
          {c.label}
        </Text>
      ))}
    </View>
  );
}

export const styles = StyleSheet.create({
  flex: { flex: 1 },
  loading: { paddingVertical: spacing.xxl, alignItems: 'center' },
  tab: { gap: spacing.md },
  tileRow: { flexDirection: 'row', gap: spacing.sm },
  tile: { flex: 1, borderRadius: radii.md, paddingHorizontal: spacing.sm, paddingVertical: spacing.sm, alignItems: 'center', gap: 2 },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  inset: { backgroundColor: colors.background },
  pressed: { opacity: 0.7 },
  tileLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  tileLabel: { color: colors.textMuted, fontSize: 11, flexShrink: 1 },
  tileValue: { fontSize: 20, fontWeight: '700' },
  tileValueSm: { fontSize: 17, fontWeight: '700' },
  tileDetail: { color: colors.textMuted, fontSize: 11 },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.background,
  },
  legendIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  legendTitle: { fontSize: 14, fontWeight: '600', minWidth: 96 },
  legendDetail: { color: colors.textMuted, fontSize: 12, flex: 1 },
  listHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.md },
  listHeaderLabel: { color: colors.textFaint, fontSize: 10, fontWeight: '600', textTransform: 'uppercase', textAlign: 'right' },
});
