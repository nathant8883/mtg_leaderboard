import { useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useRef, useState, type ComponentRef, type ReactElement, type ReactNode, type Ref } from 'react';
import {
  RefreshControl,
  ScrollView,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type RefreshControlProps,
  type ScrollViewProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets, type Edge } from 'react-native-safe-area-context';

import { makeStyles, useTheme } from '@/theme';
import { HeroBar } from '@/ui/internal/heroBar';
import { useKeyboardRoom, type ViewRef } from '@/ui/internal/keyboardRoom';
import { evenSides } from '@/ui/internal/sideInsets';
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
  const sides = evenSides(insets);
  const underHeader = useUnderHeader();
  const keepClear = edges ?? (underHeader ? SIDE_EDGES : TOP_EDGES);
  const body = useRef<ViewRef>(null);
  const keyboard = useKeyboardRoom(body);
  const tint = useRefreshTint();
  const refresh = refreshControl ?? (onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} {...tint} /> : undefined);

  // Under an ArtHero the status bar is over art: light there, the page's own from where the art fades
  // into the page, and backed by the canvas once the art has gone under it
  const [hero, setHero] = useState<number | null>(null);
  const [scrolled, setScrolled] = useState(0);
  const focused = useIsFocused();
  const overFade = hero != null && scrolled > hero * HERO_FADE - insets.top;
  const pastHero = hero != null && scrolled > hero - insets.top - HERO_TAIL;
  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    scrollProps?.onScroll?.(event);
    if (hero == null) return;
    // Only the two crossings matter: kept as the step it is in, so a scroll draws nothing new between them
    const y = event.nativeEvent.contentOffset.y;
    const step = y > hero - insets.top - HERO_TAIL ? hero : y > hero * HERO_FADE - insets.top ? hero * HERO_FADE : 0;
    if (step !== scrolled) setScrolled(step);
  };

  // Padded from the insets known as it draws. The native SafeAreaView works them out only once it is on
  // screen, so on Android a page that had just opened (Stats' Power tab) drew a frame under the status bar.
  const clear = {
    paddingTop: keepClear.includes('top') ? insets.top : 0,
    paddingRight: keepClear.includes('right') ? sides.right : 0,
    paddingBottom: keepClear.includes('bottom') ? insets.bottom : 0,
    paddingLeft: keepClear.includes('left') ? sides.left : 0,
  };

  return (
    <View style={[styles.screen, style, clear]} testID={testID}>
      {hero != null && focused && !overFade ? <StatusBar style="light" /> : null}
      {header}
      <View ref={body} onLayout={keyboard.onLayout} style={[styles.fill, keyboard.style]}>
        {scroll ? (
          <ScrollView
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            keyboardDismissMode={form ? 'on-drag' : undefined}
            automaticallyAdjustKeyboardInsets={form}
            {...scrollProps}
            onScroll={hero != null ? onScroll : scrollProps?.onScroll}
            scrollEventThrottle={hero != null ? 16 : scrollProps?.scrollEventThrottle}
            ref={scrollRef}
            style={styles.fill}
            refreshControl={refresh}
            contentContainerStyle={[styles.content, gutter && styles.gutter, form && styles.form, form && { paddingBottom: insets.bottom + space[8] }, contentStyle]}
          >
            <HeroBar value={setHero}>{children}</HeroBar>
          </ScrollView>
        ) : (
          <View style={[styles.fill, gutter && styles.gutter, contentStyle]}>
            <HeroBar value={setHero}>{children}</HeroBar>
          </View>
        )}
      </View>
      {pastHero ? <View pointerEvents="none" style={[styles.bar, { height: insets.top }]} /> : null}
      {footer}
    </View>
  );
}

const TOP_EDGES: readonly Edge[] = ['top', 'left', 'right'];
const SIDE_EDGES: readonly Edge[] = ['left', 'right'];

/** Where down an ArtHero its scrim has turned into the page. */
const HERO_FADE = 0.55;
/** The last of a hero is the page's colour already: the bar's backing comes in over that. */
const HERO_TAIL = 12;

const useStyles = makeStyles(({ colors, space }) => ({
  screen: { flex: 1, backgroundColor: colors.bgCanvas },
  bar: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: colors.bgCanvas },
  fill: { flex: 1 },
  // Room at the end so the last thing clears the tab bar's raised disc
  content: { paddingBottom: space[8] },
  gutter: { paddingHorizontal: space.gutter },
  form: { paddingTop: space[4], gap: space[3] },
}));
