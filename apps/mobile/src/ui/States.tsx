import { ActivityIndicator, View, type StyleProp, type ViewStyle } from 'react-native';

import { makeStyles, useTheme } from '@/theme';
import { Button } from '@/ui/Button';
import { alpha, artInk } from '@/ui/internal/util';
import { EmptyState } from '@/ui/Page';

export interface SpinnerProps {
  /** `s` (in an input, default) | `m` (a list or a panel on its way). */
  size?: 's' | 'm';
  /** What is under way, for screen readers. Default "Loading". Pass `null` when words beside it already say so. */
  label?: string | null;
  style?: StyleProp<ViewStyle>;
}

/** A turning ring: something is under way. */
export function Spinner({ size = 's', label = 'Loading', style }: SpinnerProps) {
  const { colors } = useTheme();
  return (
    <ActivityIndicator
      size={size === 'm' ? 'large' : 'small'}
      color={colors.textSecondary}
      style={style}
      accessible={label != null}
      accessibilityRole={label != null ? 'progressbar' : undefined}
      accessibilityLabel={label ?? undefined}
    />
  );
}

export interface LoadingProps {
  /** The spinner's size. Default `s`. */
  size?: SpinnerProps['size'];
  /** For screen readers. Default "Loading". */
  label?: string;
  /** Fills the screen, on the canvas: a whole page that is still loading. */
  fill?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** A block that holds a list's or a page's place while it loads: the spinner in the middle. */
export function Loading({ size, label = 'Loading', fill = false, style }: LoadingProps) {
  const styles = useStyles();
  return (
    <View style={[styles.loading, fill && styles.loadingFill, style]} accessible accessibilityRole="progressbar" accessibilityLabel={label}>
      <Spinner size={size} label={null} />
    </View>
  );
}

export interface LoadFailedProps {
  /** Asks again. */
  onRetry: () => void;
  /** Default "Couldn't load". */
  title?: string;
  style?: StyleProp<ViewStyle>;
}

/** What a list shows when its request failed and it has nothing from before: not the same as having nothing. */
export function LoadFailed({ onRetry, title = "Couldn't load", style }: LoadFailedProps) {
  return (
    <EmptyState title={title} style={style}>
      <Button size="s" onPress={onRetry}>
        Try again
      </Button>
    </EmptyState>
  );
}

export interface LiveDotProps {
  /** On commander art: the dot sits on a dark disc. */
  onArt?: boolean;
  /** Its name for screen readers. Default "Live". Pass `null` when "Live" is written beside it. */
  label?: string | null;
  style?: StyleProp<ViewStyle>;
}

/** The live mark: a green dot in a halo, for a game, pod or event being played right now. */
export function LiveDot({ onArt = false, label = 'Live', style }: LiveDotProps) {
  const styles = useStyles();
  return (
    <View style={[onArt ? styles.liveOnArt : styles.liveHalo, style]} accessible={label != null} accessibilityRole={label != null ? 'image' : undefined} accessibilityLabel={label ?? undefined}>
      <View style={styles.live} />
    </View>
  );
}

const useStyles = makeStyles(({ colors, radius }) => ({
  loading: { alignItems: 'center', justifyContent: 'center', minHeight: 120 },
  loadingFill: { flex: 1, backgroundColor: colors.bgCanvas },
  live: { width: 10, height: 10, borderRadius: radius.full, backgroundColor: colors.signalGain },
  liveHalo: { padding: 4, borderRadius: radius.full, backgroundColor: alpha(colors.signalGain, 0.18), flexShrink: 0 },
  liveOnArt: { padding: 4, borderRadius: radius.full, backgroundColor: artInk.sunken, flexShrink: 0 },
}));
