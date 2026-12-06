/** Layout bits shared by the management screens */
import { legacyColors as colors, legacyFontSizes as fontSizes, legacyRadii as radii, legacySpacing as spacing } from '@podpal/tokens';
import type { LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** Scrolling body for stack screens; keeps focused inputs above the keyboard */
export function FormScroll({
  children,
  refreshing,
  onRefresh,
}: {
  children: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.xl }]}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      automaticallyAdjustKeyboardInsets
      refreshControl={
        onRefresh ? (
          <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={colors.primary} />
        ) : undefined
      }
    >
      {children}
    </ScrollView>
  );
}

export function ErrorText({ children }: { children: ReactNode }) {
  if (!children) return null;
  return (
    <Text style={styles.error} accessibilityRole="alert">
      {children}
    </Text>
  );
}

/** Icon button for a stack header */
export function HeaderIconButton({ icon: Icon, label, onPress }: { icon: LucideIcon; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={10} accessibilityRole="button" accessibilityLabel={label} style={styles.headerButton}>
      <Icon color={colors.text} size={22} />
    </Pressable>
  );
}

/** Small inline action, e.g. "Keep" / "Switch" on a row */
export function PillButton({
  label,
  onPress,
  tone = 'neutral',
  disabled,
}: {
  label: string;
  onPress: () => void;
  tone?: 'neutral' | 'primary' | 'danger' | 'success';
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={6}
      accessibilityRole="button"
      style={({ pressed }) => [styles.pill, pillTones[tone], pressed && styles.pressed, disabled && styles.disabled]}
    >
      <Text style={[styles.pillLabel, { color: pillText[tone] }]}>{label}</Text>
    </Pressable>
  );
}

/** Small uppercase chip, e.g. a member's role */
export function Chip({ label, color = colors.primary }: { label: string; color?: string }) {
  return (
    <View style={[styles.chip, { borderColor: color }]}>
      <Text style={[styles.chipLabel, { color }]}>{label}</Text>
    </View>
  );
}

export const manageStyles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  grow: { flex: 1, minWidth: 0 },
  name: { color: colors.text, fontSize: fontSizes.md, fontWeight: '600' },
  sub: { color: colors.textMuted, fontSize: fontSizes.sm },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  actions: { flexDirection: 'row', gap: spacing.sm },
});

const styles = StyleSheet.create({
  content: { padding: spacing.lg, gap: spacing.md },
  error: { color: colors.danger, fontSize: fontSizes.sm },
  headerButton: { padding: spacing.xs },
  pill: {
    minHeight: 34,
    paddingHorizontal: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillLabel: { fontSize: fontSizes.sm, fontWeight: '700' },
  pressed: { opacity: 0.7 },
  disabled: { opacity: 0.5 },
  chip: { borderWidth: 1, borderRadius: radii.sm, paddingHorizontal: 6, paddingVertical: 1 },
  chipLabel: { fontSize: 10, fontWeight: '800', textTransform: 'uppercase' },
});

const pillTones = StyleSheet.create({
  neutral: { backgroundColor: colors.surfaceRaised, borderColor: colors.border },
  primary: { backgroundColor: 'rgba(102,126,234,0.15)', borderColor: 'rgba(102,126,234,0.4)' },
  danger: { backgroundColor: 'rgba(250,82,82,0.12)', borderColor: 'rgba(250,82,82,0.35)' },
  success: { backgroundColor: 'rgba(16,185,129,0.12)', borderColor: 'rgba(16,185,129,0.35)' },
});

const pillText = {
  neutral: colors.textBody,
  primary: colors.primary,
  danger: colors.danger,
  success: colors.success,
} as const;
