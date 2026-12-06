import { legacySpacing as spacing } from '@podpal/tokens';
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, type RefreshControl } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** Scrolling body for stack screens: the header covers the top inset, this pads the bottom */
export function StatsScroll({
  children,
  refreshControl,
}: {
  children: ReactNode;
  refreshControl?: React.ReactElement<React.ComponentProps<typeof RefreshControl>>;
}) {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.lg }]}
      refreshControl={refreshControl}
    >
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, gap: spacing.md },
});
