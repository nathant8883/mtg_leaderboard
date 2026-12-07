/**
 * The primitives screens were built on before v2, kept with the same props so the screens
 * that have not moved yet keep compiling. Each is now a thin layer over the v2 kit (`@/ui`)
 * and follows the theme. A screen that has moved imports the kit directly.
 */
import { cloneElement, type ReactElement, type ReactNode } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  View,
  type PressableProps,
  type RefreshControlProps,
  type StyleProp,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import { makeStyles, useTheme, type Theme } from '@/theme';
import { Button as KitButton, Screen as KitScreen, Text, useRefreshTint, type TextColor, type TextVariant } from '@/ui';
import { elevationStyle } from '@/ui/internal/util';

/** A refresh control a screen built with the old colours, in the theme's. */
export function useThemedRefresh<T extends ReactElement<RefreshControlProps> | undefined>(refreshControl: T): T {
  const tint = useRefreshTint();
  return (refreshControl ? cloneElement(refreshControl, tint) : refreshControl) as T;
}

export function Screen({
  children,
  scroll = true,
  refreshControl,
}: {
  children: ReactNode;
  scroll?: boolean;
  refreshControl?: ReactElement<RefreshControlProps>;
}) {
  const styles = useStyles();
  return (
    <KitScreen scroll={scroll} refreshControl={useThemedRefresh(refreshControl)} contentStyle={scroll ? styles.scrolling : styles.still}>
      {children}
    </KitScreen>
  );
}

type Variant = 'title' | 'heading' | 'body' | 'muted' | 'label';

const LOOKS: Record<Variant, { variant: TextVariant; color: TextColor }> = {
  title: { variant: 'displayL', color: 'textPrimary' },
  heading: { variant: 'displayS', color: 'textPrimary' },
  body: { variant: 'body', color: 'textPrimary' },
  muted: { variant: 'bodyS', color: 'textSecondary' },
  label: { variant: 'label', color: 'textSecondary' },
};

/**
 * The v2 faces are one file per weight, so a `fontWeight` an old screen passes is turned
 * into the cut of that weight. The display styles keep their own cut.
 */
export function cutForWeight(style: StyleProp<TextStyle>, type: Theme['type'], display = false): TextStyle | undefined {
  const flat = StyleSheet.flatten(style);
  if (!flat || flat.fontWeight == null || flat.fontFamily) return flat ?? undefined;
  const { fontWeight, ...rest } = flat;
  if (display) return rest;
  const weight = fontWeight === 'bold' ? 700 : fontWeight === 'normal' ? 400 : Number(fontWeight);
  const family = weight >= 600 ? type.title.fontFamily : weight >= 500 ? type.label.fontFamily : type.body.fontFamily;
  return { ...rest, fontFamily: family };
}

export function AppText({ variant = 'body', style, ...props }: TextProps & { variant?: Variant }) {
  const { type } = useTheme();
  const look = LOOKS[variant];
  return <Text {...props} variant={look.variant} color={look.color} style={cutForWeight(style, type, variant === 'title' || variant === 'heading')} />;
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const styles = useStyles();
  const { name } = useTheme();
  return <View style={[styles.card, elevationStyle(name, 1), style]}>{children}</View>;
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  loading = false,
  disabled,
  onLongPress,
  accessibilityLabel,
  testID,
  style,
}: Omit<PressableProps, 'children'> & {
  label: string;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  loading?: boolean;
}) {
  return (
    <KitButton
      variant={variant}
      loading={loading}
      disabled={!!disabled}
      onPress={onPress ?? undefined}
      onLongPress={onLongPress ?? undefined}
      accessibilityLabel={accessibilityLabel}
      testID={testID}
      style={typeof style === 'function' ? undefined : style}
    >
      {label}
    </KitButton>
  );
}

export function Loading() {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={[styles.fill, styles.center]}>
      <ActivityIndicator color={colors.textSecondary} size="large" />
    </View>
  );
}

export function EmptyState({ title }: { title: string }) {
  const styles = useStyles();
  return (
    <View style={[styles.center, styles.empty]}>
      <Text variant="bodyS" color="textSecondary" align="center">
        {title}
      </Text>
    </View>
  );
}

const useStyles = makeStyles(({ colors, radius, space }) => ({
  // The old screens space their blocks with a gap; the kit screen leaves room for the tab bar's disc itself
  scrolling: { paddingTop: space[4], gap: space[3] },
  still: { paddingVertical: space[4], gap: space[3] },
  fill: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center' },
  empty: { paddingVertical: space[8] },
  card: {
    backgroundColor: colors.bgSurface,
    borderRadius: radius.md,
    // No line of its own: a screen that sets a borderColor (the chosen pod) still gets one
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'transparent',
    padding: space[4],
    gap: space[2],
  },
}));
