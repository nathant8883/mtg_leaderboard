import { router, Stack, type Href, type NativeStackHeaderProps, type NativeStackNavigationOptions } from 'expo-router';
import { createContext, use, type ComponentProps, type ReactNode } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { makeStyles, useTheme } from '@/theme';
import { evenSides } from '@/ui/internal/sideInsets';
import { TopBar } from '@/ui/Page';

/** True for a screen that sits under a stack header: the header has taken the top safe area. */
const UnderHeader = createContext(false);

/** Whether the screen this is called in has a `StackHeader` above it. */
export function useUnderHeader(): boolean {
  return use(UnderHeader);
}

export interface StackHeaderProps extends NativeStackHeaderProps {
  /** Where the back arrow leads when the page has nothing under it (opened by a link from outside). */
  home?: Href;
  /** The stack's first page, which gets no back arrow. Default `index`. */
  root?: string;
}

/**
 * The header every stack draws: the back arrow from the icon set, the page's title in the
 * display face, and whatever the screen put in `headerRight`. It reads the same options the
 * system header does (`title`, `headerTitle`, `headerLeft`, `headerRight`, `headerBackVisible`),
 * so a screen sets it with `<Stack.Screen options={{ title: 'Games' }} />` and switches it off
 * with `headerShown: false`.
 */
export function StackHeader({ back, options, route, navigation, home, root = 'index' }: StackHeaderProps) {
  const styles = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const sides = evenSides(insets);

  const title = typeof options.headerTitle === 'string' ? options.headerTitle : (options.title ?? '');
  const custom = typeof options.headerTitle === 'function' ? options.headerTitle({ children: title, tintColor: colors.textPrimary }) : null;

  // The stack's own first page has no arrow, whatever lies under the stack. Any other page has one,
  // even with nothing under it (opened by a link from outside): then it leads to `home`.
  const first = route.name === root;
  const arrow = !first && options.headerBackVisible !== false && !options.headerLeft && (!!back || home != null);
  const goBack = () => {
    if (back) navigation.goBack();
    else if (home != null) router.replace(home);
  };

  const left: ReactNode = options.headerLeft?.({ tintColor: colors.textPrimary, canGoBack: !!back, label: back?.title, href: back?.href });
  const right: ReactNode = options.headerRight?.({ tintColor: colors.textPrimary, canGoBack: !!back });

  return (
    <View style={[styles.header, { paddingTop: insets.top, paddingLeft: sides.left, paddingRight: sides.right }]}>
      <TopBar
        title={custom ? undefined : title}
        // The big title is a tab's own page; a pushed page shares the row with its arrow
        size={arrow || left ? 'm' : 'l'}
        onBack={arrow ? goBack : undefined}
        leading={
          left || custom ? (
            <>
              {left}
              {custom}
            </>
          ) : undefined
        }
        actions={right}
        style={styles.bar}
      />
    </View>
  );
}

export interface PageStackProps extends Omit<ComponentProps<typeof Stack>, 'screenOptions' | 'screenLayout'> {
  /** Where a page with nothing under it goes back to: the tab's own address, or `/` above the tabs. */
  home?: Href;
  /** The stack's first page. Default `index`. */
  root?: string;
  /** Options for every screen, on top of the header and the canvas. */
  screenOptions?: NativeStackNavigationOptions;
}

/**
 * A stack with the app's header on every screen. Layouts use it in place of `Stack`:
 *
 *   <PageStack home="/me">
 *     <Stack.Screen name="index" options={{ headerShown: false }} />
 *   </PageStack>
 *
 * A screen that draws its own top (a `TopBar`, an `ArtHero`) sets `headerShown: false`, in the
 * layout or with `<Stack.Screen options={{ headerShown: false }} />` in the screen itself.
 */
export function PageStack({ home, root, screenOptions, children, ...rest }: PageStackProps) {
  const { colors } = useTheme();
  return (
    <Stack
      {...rest}
      screenOptions={{
        header: (props) => <StackHeader {...props} home={home} root={root} />,
        contentStyle: { backgroundColor: colors.bgCanvas },
        ...screenOptions,
      }}
      screenLayout={({ children: screen, options }) => <UnderHeader value={options.headerShown !== false}>{screen}</UnderHeader>}
    >
      {children}
    </Stack>
  );
}

const useStyles = makeStyles(({ colors, space }) => ({
  header: { backgroundColor: colors.bgCanvas },
  bar: { paddingHorizontal: space.gutter, paddingBottom: space[1] },
}));
