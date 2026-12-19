import { everyoneTiles, LEARN_PANELS } from '@podpal/core';
import { everyoneGetEveryoneOptions } from '@podpal/api-client/query';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useMemo, useRef, useState, type ComponentRef } from 'react';
import { ScrollView, useWindowDimensions, View, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { askInviteFocus } from '@/features/everyone/hero';
import { StartPodSheet } from '@/features/everyone/PodSheets';
import { learnFoot, learnPage } from '@/features/learn/learnLogic';
import { LearnFrame, LearnPicture } from '@/features/learn/pictures';
import { useAuth } from '@/lib/auth/AuthProvider';
import { makeStyles, useTheme } from '@/theme';
import { Button, IconButton, Text } from '@/ui';

/**
 * How PodPal works: six panels, each a picture, a title and one sentence, swiped or stepped with
 * Next; the close button leaves at any time. The last panel ends in Start a pod and Join for someone
 * with no pod, and Done for someone in one. The words are @podpal/core's (`LEARN_PANELS`), shared with the website.
 */
export function LearnScreen() {
  const styles = useStyles();
  const { space } = useTheme();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const { player } = useAuth();
  const inPod = !!player?.current_pod_id;
  // The pictures borrow the most played commanders' art for their seats and standings
  const everyone = useQuery(everyoneGetEveryoneOptions());
  const art = useMemo(
    () => everyoneTiles(everyone.data).flatMap((tile) => (tile.imageUrl ? [tile.imageUrl] : [])),
    [everyone.data],
  );
  const pager = useRef<ComponentRef<typeof ScrollView>>(null);
  const [size, setSize] = useState({ width: window.width, height: 0 });
  const { width } = size;
  const [page, setPage] = useState(0);
  const [starting, setStarting] = useState(false);
  const count = LEARN_PANELS.length;
  const foot = learnFoot(page, count, inPod);

  const leave = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const next = () => {
    const to = Math.min(count - 1, page + 1);
    pager.current?.scrollTo({ x: to * width, animated: true });
    setPage(to);
  };
  // Back on Everyone, with the cursor in the invite code field
  const join = () => {
    askInviteFocus();
    router.dismissTo('/everyone');
  };

  // Each panel is the pager's own size: the frame then takes what the words leave, up to 400 high
  const onLayout = (event: LayoutChangeEvent) => {
    const { width: w, height: h } = event.nativeEvent.layout;
    setSize((was) => (w > 0 && (w !== was.width || h !== was.height) ? { width: w, height: h } : was));
  };
  const onSettle = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    setPage(learnPage(event.nativeEvent.contentOffset.x, width, count));
  };

  return (
    <View style={[styles.screen, { paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right }]} testID="learn">
      <View style={styles.top}>
        <IconButton icon="close" label="Close" onPress={leave} testID="learn-close" />
      </View>

      <ScrollView
        ref={pager}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onLayout={onLayout}
        onMomentumScrollEnd={onSettle}
        style={styles.pager}
      >
        {LEARN_PANELS.map((panel) => (
          <View key={panel.key} style={[styles.page, { width, height: size.height || undefined }]}>
            <LearnFrame>
              <LearnPicture panel={panel.key} art={art} />
            </LearnFrame>
            <View style={styles.copy}>
              <Text variant="displayM" accessibilityRole="header" style={styles.title}>
                {panel.title}
              </Text>
              <Text color="textSecondary">{panel.line}</Text>
            </View>
          </View>
        ))}
      </ScrollView>

      <View style={styles.dots} accessible accessibilityLabel={`${page + 1} of ${count}`}>
        {LEARN_PANELS.map((panel, index) => (
          <View key={panel.key} style={[styles.dot, index === page && styles.dotOn]} />
        ))}
      </View>

      <View style={[styles.foot, foot === 'join' && styles.footTwo, { paddingBottom: Math.max(space[4], 52 - insets.bottom) + insets.bottom }]}>
        {foot === 'next' ? (
          <Button block onPress={next} style={styles.button} testID="learn-next">
            Next
          </Button>
        ) : foot === 'done' ? (
          <Button block onPress={leave} style={styles.button} testID="learn-done">
            Done
          </Button>
        ) : (
          <>
            <Button icon="plus" onPress={() => setStarting(true)} style={[styles.button, styles.half]} testID="learn-start">
              Start a pod
            </Button>
            <Button variant="secondary" icon="link" onPress={join} style={[styles.button, styles.half]} testID="learn-join">
              Join
            </Button>
          </>
        )}
      </View>

      <StartPodSheet
        open={starting}
        onClose={() => setStarting(false)}
        onStarted={() => {
          setStarting(false);
          router.dismissTo('/');
        }}
      />
    </View>
  );
}

const useStyles = makeStyles(({ colors, space }) => ({
  screen: { flex: 1, backgroundColor: colors.bgCanvas },
  top: { height: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', paddingHorizontal: space.gutter },
  pager: { flex: 1 },
  // The frame 7 under the close button and as tall as the room allows, up to 400; the words 30 under it
  page: { paddingTop: 7, paddingHorizontal: space.gutter },
  copy: { minHeight: 107, marginTop: 30, paddingHorizontal: space[1] },
  title: { marginBottom: 10 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 7, marginTop: space[4], marginBottom: 26 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.lineStrong },
  dotOn: { width: 22, backgroundColor: colors.accent },
  foot: { paddingHorizontal: space.gutter, gap: 10 },
  footTwo: { flexDirection: 'row' },
  button: { height: 54 },
  half: { flex: 1, minWidth: 0, paddingHorizontal: space[3] },
}));
