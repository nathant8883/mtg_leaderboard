/**
 * Layout bits the management screens (and a few others) share, kept with their old props
 * and drawn with the v2 kit. A screen that has moved uses the kit directly: `Screen`,
 * `IconButton`, `Button size="s"`, `Chip`, `Row`.
 */
import { legacyColors, nightColors, space, type } from '@podpal/tokens';
import { Pencil, Plus, Share2, type LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { makeStyles, useTheme, type ThemeColors } from '@/theme';
import { Button, Chip as KitChip, IconButton, Text, useRefreshTint, type IconName } from '@/ui';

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
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const tint = useRefreshTint();
  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + space[8] }]}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      automaticallyAdjustKeyboardInsets
      showsVerticalScrollIndicator={false}
      refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} {...tint} /> : undefined}
    >
      {children}
    </ScrollView>
  );
}

export function ErrorText({ children }: { children: ReactNode }) {
  if (!children) return null;
  return (
    <Text variant="bodyS" color="signalLoss" accessibilityRole="alert">
      {children}
    </Text>
  );
}

/** The icons screens hand over from the old icon library, as the set's own. */
const SET_ICONS = new Map<LucideIcon, IconName>([
  [Plus, 'plus'],
  [Pencil, 'edit'],
  [Share2, 'share'],
]);

/** Icon button for a stack header. `icon` is one of the old library's; it is drawn from the icon set when the set has it. */
export function HeaderIconButton({ icon: LegacyIcon, label, onPress }: { icon: LucideIcon; label: string; onPress: () => void }) {
  const styles = useStyles();
  const { colors, size } = useTheme();
  const name = SET_ICONS.get(LegacyIcon);
  if (name) return <IconButton icon={name} label={label} onPress={onPress} />;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={styles.headerButton}>
      <LegacyIcon color={colors.textPrimary} size={size.iconM} strokeWidth={1.75} />
    </Pressable>
  );
}

const PILL_VARIANTS = { neutral: 'secondary', primary: 'primary', success: 'primary', danger: 'danger' } as const;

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
    <Button size="s" variant={PILL_VARIANTS[tone]} onPress={onPress} disabled={disabled}>
      {label}
    </Button>
  );
}

/** What the old status colours screens still pass mean in the theme. */
const CHIP_INK: Record<string, keyof ThemeColors> = {
  [legacyColors.warning]: 'signalWarn',
  [legacyColors.danger]: 'signalLoss',
  [legacyColors.success]: 'signalGain',
};

/** Small chip, e.g. a member's role or an event's status. `color` is one of the old status colours. */
export function Chip({ label, color }: { label: string; color?: string }) {
  const { colors } = useTheme();
  const ink = color ? CHIP_INK[color] : undefined;
  return <KitChip labelStyle={ink ? { color: colors[ink] } : undefined}>{label}</KitChip>;
}

/**
 * Row layouts and text styles for screens that have not moved. A StyleSheet cannot follow
 * the theme, so `name`, `sub` and `divider` are the night colours whatever the theme is:
 * use `useManageStyles()` for the same styles in the theme on screen, or the kit's `Row`.
 */
export const manageStyles = StyleSheet.create(manageSheet(nightColors));

/** `manageStyles` in the theme on screen. */
export const useManageStyles = makeStyles(({ colors }) => manageSheet(colors));

function manageSheet(colors: ThemeColors) {
  return {
    row: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
    grow: { flex: 1, minWidth: 0 },
    name: { ...type.title, color: colors.textPrimary },
    sub: { ...type.bodyS, color: colors.textSecondary },
    divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.lineSubtle },
    actions: { flexDirection: 'row', gap: space[2] },
  } as const;
}

const useStyles = makeStyles(({ colors, radius, size, space: gap }) => ({
  scroll: { flex: 1, backgroundColor: colors.bgCanvas },
  content: { paddingTop: gap[4], paddingHorizontal: gap.gutter, gap: gap[3] },
  headerButton: { width: size.touch, height: size.touch, alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm, backgroundColor: colors.bgRaised },
}));
