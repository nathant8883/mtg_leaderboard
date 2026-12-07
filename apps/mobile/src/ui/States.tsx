import { ActivityIndicator, View, type StyleProp, type ViewStyle } from 'react-native';

import { makeStyles, useTheme } from '@/theme';
import { Button } from '@/ui/Button';
import { alpha, artInk } from '@/ui/internal/util';
import { EmptyState } from '@/ui/Page';

export interface LoadingBlockProps {
  /** Fills the screen, on the canvas: a whole page that is still loading. */
  fill?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** What a list or a page shows while its request is under way: a centred spinner. */
export function LoadingBlock({ fill = false, style }: LoadingBlockProps) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={[styles.loading, fill && styles.loadingFill, style]} accessible accessibilityRole="progressbar" accessibilityLabel="Loading">
      <ActivityIndicator color={colors.textSecondary} />
    </View>
  );
}

export interface LoadFailedProps {
  /** Asks again. */
  onRetry: () => void;
  style?: StyleProp<ViewStyle>;
}

/** What a list shows when its request failed and it has nothing from before: not the same as having nothing. */
export function LoadFailed({ onRetry, style }: LoadFailedProps) {
  return (
    <EmptyState title="Couldn't load" style={style}>
      <Button size="s" onPress={onRetry}>
        Try again
      </Button>
    </EmptyState>
  );
}

export interface LiveMarkProps {
  /** On commander art: the dot sits on a dark disc. */
  onArt?: boolean;
  /** Default "Live". */
  label?: string;
  style?: StyleProp<ViewStyle>;
}

/** The live mark: a green dot in a halo, for an event or a pod that is being played right now. */
export function LiveMark({ onArt = false, label = 'Live', style }: LiveMarkProps) {
  const styles = useStyles();
  return (
    <View style={[onArt ? styles.liveOnArt : styles.liveHalo, style]} accessible accessibilityRole="image" accessibilityLabel={label}>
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
