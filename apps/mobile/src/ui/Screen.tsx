import type { ComponentRef, ReactElement, ReactNode, Ref } from 'react';
import { RefreshControl, ScrollView, View, type RefreshControlProps, type ScrollViewProps, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { makeStyles, useTheme } from '@/theme';

export interface ScreenProps {
  children: ReactNode;
  /** The content scrolls. Default true. */
  scroll?: boolean;
  /** Safe-area edges the screen keeps clear of. Default top, left, right. Leave out `top` under an `ArtHero`. */
  edges?: readonly Edge[];
  /** The page gutter each side. Default true. */
  gutter?: boolean;
  /** Pull to refresh: draws a themed spinner. */
  refreshing?: boolean;
  onRefresh?: () => void;
  /** Or a refresh control of your own, handed straight to the scroll view. */
  refreshControl?: ReactElement<RefreshControlProps>;
  /** Pinned above the scrolling content: a header that stays. */
  header?: ReactNode;
  /** Pinned under the scrolling content: a bar of buttons. */
  footer?: ReactNode;
  /** The rest of what a ScrollView takes. */
  scrollProps?: Omit<ScrollViewProps, 'refreshControl' | 'contentContainerStyle' | 'style' | 'children'>;
  scrollRef?: Ref<ComponentRef<typeof ScrollView>>;
  testID?: string;
  /** The screen itself. */
  style?: StyleProp<ViewStyle>;
  /** The content inside the scroll view (or the plain view when `scroll` is false). */
  contentStyle?: StyleProp<ViewStyle>;
}

/** What every v2 screen sits in: the themed canvas, safe areas, the gutter, an optional scroll with pull to refresh. */
export function Screen({
  children,
  scroll = true,
  edges = ['top', 'left', 'right'],
  gutter = true,
  refreshing = false,
  onRefresh,
  refreshControl,
  header,
  footer,
  scrollProps,
  scrollRef,
  testID,
  style,
  contentStyle,
}: ScreenProps) {
  const styles = useStyles();
  const { colors } = useTheme();
  const refresh =
    refreshControl ??
    (onRefresh ? (
      <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.textSecondary} colors={[colors.accent]} progressBackgroundColor={colors.bgRaised} />
    ) : undefined);
  return (
    <SafeAreaView style={[styles.screen, style]} edges={edges} testID={testID}>
      {header}
      {scroll ? (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          {...scrollProps}
          ref={scrollRef}
          style={styles.fill}
          refreshControl={refresh}
          contentContainerStyle={[styles.content, gutter && styles.gutter, contentStyle]}
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.fill, gutter && styles.gutter, contentStyle]}>{children}</View>
      )}
      {footer}
    </SafeAreaView>
  );
}

const useStyles = makeStyles(({ colors, space }) => ({
  screen: { flex: 1, backgroundColor: colors.bgCanvas },
  fill: { flex: 1 },
  // Room at the end so the last thing clears the tab bar's raised disc
  content: { paddingBottom: space[8] },
  gutter: { paddingHorizontal: space.gutter },
}));
