import { ActivityIndicator, View, type StyleProp, type ViewStyle } from 'react-native';

import { makeStyles, useTheme } from '@/theme';
import { Button, EmptyState } from '@/ui';

/** A list that could not be loaded and has nothing from before. */
export function LoadFailed({ onRetry, style }: { onRetry: () => void; style?: StyleProp<ViewStyle> }) {
  return (
    <EmptyState icon="undo" title="Couldn't load" style={style}>
      <Button size="s" onPress={onRetry}>
        Try again
      </Button>
    </EmptyState>
  );
}

/** The wait before a list arrives. */
export function ListLoading({ style }: { style?: StyleProp<ViewStyle> }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={[styles.loading, style]} accessibilityRole="progressbar" accessibilityLabel="Loading">
      <ActivityIndicator color={colors.textSecondary} />
    </View>
  );
}

const useStyles = makeStyles(({ space }) => ({
  loading: { alignItems: 'center', justifyContent: 'center', paddingVertical: space[10] },
}));
