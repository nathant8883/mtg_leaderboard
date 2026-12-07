import type { ReactElement, ReactNode } from 'react';
import { ScrollView, type RefreshControlProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useThemedRefresh } from '@/components/ui';
import { makeStyles, useTheme } from '@/theme';

/**
 * Scrolling body for stack screens: the header covers the top inset, this pads the bottom.
 * New screens use `Screen` from the kit, which does both.
 */
export function StatsScroll({ children, refreshControl }: { children: ReactNode; refreshControl?: ReactElement<RefreshControlProps> }) {
  const styles = useStyles();
  const { space } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + space[8] }]}
      showsVerticalScrollIndicator={false}
      refreshControl={useThemedRefresh(refreshControl)}
    >
      {children}
    </ScrollView>
  );
}

const useStyles = makeStyles(({ colors, space }) => ({
  scroll: { flex: 1, backgroundColor: colors.bgCanvas },
  content: { paddingTop: space[4], paddingHorizontal: space.gutter, gap: space[3] },
}));
