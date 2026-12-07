import type { ComponentRef, ReactElement, ReactNode, Ref } from 'react';
import { RefreshControl, ScrollView, View, type RefreshControlProps, type ScrollViewProps, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView, useSafeAreaInsets, type Edge } from 'react-native-safe-area-context';

import { makeStyles, useTheme } from '@/theme';
import { useUnderHeader } from '@/ui/StackHeader';

export interface ScreenProps {
  children: ReactNode;
  /** The content scrolls. Default true. */
  scroll?: boolean;
  /**
   * Safe-area edges the screen keeps clear of. Default top, left, right; under a stack header,
   * which has the top already, left and right. Leave out `top` under an `ArtHero`.
   */
  edges?: readonly Edge[];
  /** The page gutter each side. Default true. */
  gutter?: boolean;
  /** A page of fields: its children are spaced, it starts below the header, a drag puts the keyboard away and the focused field stays above it. */
  form?: boolean;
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

/** The themed colours of a pull-to-refresh spinner, for a `RefreshControl` of your own: spread them onto it. */
export function useRefreshTint(): Pick<RefreshControlProps, 'tintColor' | 'colors' | 'progressBackgroundColor'> {
  const { colors } = useTheme();
  return { tintColor: colors.textSecondary, colors: [colors.accent], progressBackgroundColor: colors.bgRaised };
}

/** What every v2 screen sits in: the themed canvas, safe areas, the gutter, an optional scroll with pull to refresh. */
export function Screen({
  children,
  scroll = true,
  edges,
  gutter = true,
  form = false,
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
  const { space } = useTheme();
  const insets = useSafeAreaInsets();
  const underHeader = useUnderHeader();
  const keepClear = edges ?? (underHeader ? SIDE_EDGES : TOP_EDGES);
  const tint = useRefreshTint();
  const refresh = refreshControl ?? (onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} {...tint} /> : undefined);
  return (
    <SafeAreaView style={[styles.screen, style]} edges={keepClear} testID={testID}>
      {header}
      {scroll ? (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          keyboardDismissMode={form ? 'on-drag' : undefined}
          automaticallyAdjustKeyboardInsets={form}
          {...scrollProps}
          ref={scrollRef}
          style={styles.fill}
          refreshControl={refresh}
          contentContainerStyle={[styles.content, gutter && styles.gutter, form && styles.form, form && { paddingBottom: insets.bottom + space[8] }, contentStyle]}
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

const TOP_EDGES: readonly Edge[] = ['top', 'left', 'right'];
const SIDE_EDGES: readonly Edge[] = ['left', 'right'];

const useStyles = makeStyles(({ colors, space }) => ({
  screen: { flex: 1, backgroundColor: colors.bgCanvas },
  fill: { flex: 1 },
  // Room at the end so the last thing clears the tab bar's raised disc
  content: { paddingBottom: space[8] },
  gutter: { paddingHorizontal: space.gutter },
  form: { paddingTop: space[4], gap: space[3] },
}));
