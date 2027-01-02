import type { ReactNode } from 'react';
import { ActivityIndicator, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';

import { makeStyles, useTheme } from '@/theme';
import { Icon, type IconName } from '@/ui/Icon';
import { Press, type HeldState, type PressTarget } from '@/ui/internal/Press';
import { Ring } from '@/ui/internal/Ring';
import { alpha, artShade, onArt } from '@/ui/internal/util';
import { Text } from '@/ui/Text';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'm' | 's';

export interface ButtonProps extends PressTarget {
  /** The button's words. */
  children: ReactNode;
  /** Default `primary`. */
  variant?: ButtonVariant;
  /** `m` is 52 high (default), `s` 36. */
  size?: ButtonSize;
  /** Fills the width whatever its parent does. (In a column a button fills the width anyway, unless the parent aligns its children.) */
  block?: boolean;
  /** An icon before the words. */
  icon?: IconName;
  /** An icon after the words. */
  iconAfter?: IconName;
  /** Default 18. */
  iconSize?: number;
  /** Busy: a spinner in place of the words, and it cannot be pressed. */
  loading?: boolean;
  /** Read by screen readers in place of the words. */
  accessibilityLabel?: string;
  /** Holds it pressed or focused, for stills. */
  held?: HeldState;
  testID?: string;
  style?: StyleProp<ViewStyle>;
  /** The words' style, for the rare button on a fill of its own. */
  labelStyle?: StyleProp<TextStyle>;
}

/** The app's button. */
export function Button({
  children,
  variant = 'primary',
  size = 'm',
  block = false,
  icon,
  iconAfter,
  iconSize,
  loading = false,
  accessibilityLabel,
  held,
  testID,
  style,
  labelStyle,
  ...target
}: ButtonProps) {
  const styles = useStyles();
  const { colors, radius, size: sizes } = useTheme();
  const ink = { primary: colors.actionPrimaryFg, secondary: colors.actionSecondaryFg, ghost: colors.textPrimary, danger: colors.actionDangerFg }[variant];
  const outlined = variant === 'secondary' || variant === 'danger';
  return (
    <Press
      {...target}
      disabled={target.disabled || loading}
      held={held}
      scale={0.98}
      label={accessibilityLabel ?? (loading && typeof children === 'string' ? children : undefined)}
      state={loading ? { busy: true } : undefined}
      testID={testID}
      style={[styles.button, styles[variant], size === 's' && styles.small, variant === 'ghost' && styles.ghostPad, block && styles.block, style]}
      pressedStyle={variant === 'primary' && styles.primaryPressed}
      // A busy button keeps its full colour: only the spinner says it is waiting
      disabledStyle={loading ? undefined : styles.disabled}
    >
      {outlined ? <Ring color={colors.lineStrong} radius={radius.sm} /> : null}
      {loading ? (
        <ActivityIndicator color={ink} />
      ) : (
        <>
          {icon ? <Icon name={icon} size={iconSize ?? sizes.iconS} color={ink} /> : null}
          <Text style={[size === 's' ? styles.labelSmall : styles.label, { color: ink }, labelStyle]} numberOfLines={1}>
            {children}
          </Text>
          {iconAfter ? <Icon name={iconAfter} size={iconSize ?? sizes.iconS} color={ink} /> : null}
        </>
      )}
    </Press>
  );
}

export type IconButtonVariant = 'raised' | 'secondary' | 'plain' | 'scrim';

export interface IconButtonProps extends PressTarget {
  icon: IconName;
  /** Its name for screen readers. */
  label: string;
  /** `raised` on a fill (default), `secondary` outlined like the button beside it, `plain` with none, `scrim` over art. */
  variant?: IconButtonVariant;
  /** `m` is 44 square (default), `s` 36, or any size. */
  size?: 'm' | 's' | number;
  /** Default 24. */
  iconSize?: number;
  held?: HeldState;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

/** A square button that is only an icon. */
export function IconButton({ icon, label, variant = 'raised', size = 'm', iconSize, held, testID, style, ...target }: IconButtonProps) {
  const styles = useStyles();
  const { colors, radius, size: sizes } = useTheme();
  const side = size === 'm' ? sizes.touch : size === 's' ? 36 : size;
  return (
    <Press
      {...target}
      held={held}
      scale={0.98}
      label={label}
      testID={testID}
      // A small button still answers a touch across the whole 44
      hitSlop={side < sizes.touch ? (sizes.touch - side) / 2 : undefined}
      style={[styles.button, styles.icon, styles[`icon_${variant}`], { width: side, height: side }, style]}
      disabledStyle={styles.disabled}
    >
      {variant === 'secondary' ? <Ring color={colors.lineStrong} radius={radius.sm} /> : null}
      <Icon name={icon} size={iconSize ?? sizes.iconM} color={variant === 'scrim' ? onArt : colors.textPrimary} />
    </Press>
  );
}

const useStyles = makeStyles(({ colors, radius, space, type }) => ({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[2],
    height: 52,
    paddingHorizontal: space[5],
    borderRadius: radius.sm,
  },
  block: { alignSelf: 'stretch' },
  small: { height: 36, paddingHorizontal: 14 },
  ghostPad: { paddingHorizontal: space[3] },
  primary: { backgroundColor: colors.actionPrimaryBg },
  primaryPressed: { backgroundColor: colors.actionPrimaryPressed },
  secondary: { backgroundColor: colors.actionSecondaryBg },
  ghost: { backgroundColor: 'transparent' },
  danger: { backgroundColor: 'transparent' },
  disabled: { opacity: 0.38 },
  label: { fontFamily: type.title.fontFamily, fontSize: 16, lineHeight: 20 },
  labelSmall: { fontFamily: type.title.fontFamily, fontSize: 14, lineHeight: 18 },
  icon: { paddingHorizontal: 0 },
  icon_raised: { backgroundColor: colors.bgRaised },
  icon_secondary: { backgroundColor: colors.actionSecondaryBg },
  icon_plain: { backgroundColor: 'transparent' },
  icon_scrim: { backgroundColor: alpha(artShade, 0.55) },
}));
