import { useEffect, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import { GestureDetector, GestureHandlerRootView, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { makeStyles, useTheme } from '@/theme';
import { easeExit, easeStandard, useReducedMotion } from '@/ui/internal/motion';
import { elevationStyle } from '@/ui/internal/util';
import { Text } from '@/ui/Text';

export interface SheetProps {
  open: boolean;
  /** Asked for by a tap outside, the back button, Escape, or a drag down. Set `open` false in it. */
  onClose: () => void;
  /** The sheet's heading. */
  title?: string;
  /** Names a sheet with no title, for screen readers. */
  label?: string;
  /** At the end of the title's line: the sheet's Done or Save button. The title is then the smaller display size. */
  action?: ReactNode;
  children: ReactNode;
  /** The content scrolls when it is taller than the screen. Default true; pass false to bring a list of your own. */
  scroll?: boolean;
  /** Draws it in place inside its parent, without a modal: for previews and galleries, not for screens. */
  inline?: boolean;
  testID?: string;
  /** The panel. */
  style?: StyleProp<ViewStyle>;
  /** The content inside it. */
  contentStyle?: StyleProp<ViewStyle>;
}

/** Past this much of its height, or this fast (points a second), a drag down closes the sheet. */
const CLOSE_DISTANCE = 0.33;
const CLOSE_VELOCITY = 900;

/**
 * A bottom sheet over a dimmed page. It slides up, moves above the keyboard, drags down
 * by its grabber, and closes on a tap outside, the back button and Escape. Screen readers
 * and keyboard focus stay inside it while it is open.
 */
export function Sheet({ open, onClose, title, label, action, children, scroll = true, inline = false, testID, style, contentStyle }: SheetProps) {
  const styles = useStyles();
  const { motion, name, space } = useTheme();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const reduced = useReducedMotion();

  // Stays mounted while it slides away
  const [mounted, setMounted] = useState(open);
  if (open && !mounted) setMounted(true);

  // Starts hidden even when it mounts open, so a sheet that is rendered only while open still slides in
  const shown = useSharedValue(0);
  const drag = useSharedValue(0);
  const travel = useSharedValue(windowHeight);

  useEffect(() => {
    if (inline) return;
    if (open) {
      drag.set(0);
      shown.set(withTiming(1, { duration: reduced ? 0 : motion.base, easing: easeStandard }));
    } else {
      shown.set(
        withTiming(0, { duration: reduced ? 0 : motion.quick, easing: easeExit }, (finished) => {
          'worklet';
          if (finished) scheduleOnRN(setMounted, false);
        }),
      );
    }
  }, [open, inline, reduced, motion, shown, drag]);

  const pan = usePanGesture({
    enabled: !inline,
    activeOffsetY: 8,
    failOffsetX: [-24, 24],
    onUpdate: (event) => {
      'worklet';
      drag.set(Math.max(0, event.translationY));
    },
    onDeactivate: (event) => {
      'worklet';
      if (!event.canceled && (event.translationY > travel.get() * CLOSE_DISTANCE || event.velocityY > CLOSE_VELOCITY)) {
        scheduleOnRN(onClose);
      } else {
        drag.set(withTiming(0, { duration: motion.quick, easing: easeStandard }));
      }
    },
  });

  const overlayMotion = useAnimatedStyle(() => ({
    opacity: shown.get() * (1 - Math.min(1, drag.get() / Math.max(1, travel.get()))),
  }));
  const panelMotion = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - shown.get()) * travel.get() + drag.get() }],
  }));

  if (inline ? !open : !mounted) return null;

  const body = (
    <>
      <Animated.View style={[StyleSheet.absoluteFill, styles.overlay, !inline && overlayMotion]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" />
      </Animated.View>
      <Animated.View
        style={[
          styles.sheet,
          elevationStyle(name, 3),
          { paddingBottom: Math.max(insets.bottom + space[2], space[5]) },
          !inline && panelMotion,
          style,
        ]}
        onLayout={(event) => travel.set(event.nativeEvent.layout.height)}
        accessibilityViewIsModal
        onAccessibilityEscape={onClose}
        accessibilityLabel={title ? undefined : label}
        testID={testID}
      >
        <GestureDetector gesture={pan}>
          <View style={styles.head}>
            <View style={styles.grabber} />
            {title && action ? (
              <View style={styles.titleLine}>
                <Text variant="displayS" accessibilityRole="header" numberOfLines={1} style={styles.titleGrow}>
                  {title}
                </Text>
                {action}
              </View>
            ) : title ? (
              <Text variant="displayM" accessibilityRole="header" style={styles.title}>
                {title}
              </Text>
            ) : null}
          </View>
        </GestureDetector>
        {scroll ? (
          <ScrollView style={styles.scroll} contentContainerStyle={[styles.content, contentStyle]} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {children}
          </ScrollView>
        ) : (
          <View style={[styles.scroll, styles.content, contentStyle]}>{children}</View>
        )}
      </Animated.View>
    </>
  );

  if (inline) return <View style={[StyleSheet.absoluteFill, styles.root]}>{body}</View>;

  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <GestureHandlerRootView style={styles.fill}>
        {/* The room left above the keyboard and below the status bar: the sheet shrinks into it and its content scrolls */}
        <KeyboardAvoidingView behavior="padding" style={[styles.fill, styles.root, { paddingTop: insets.top + space[6] }]}>
          {body}
        </KeyboardAvoidingView>
      </GestureHandlerRootView>
    </Modal>
  );
}

const useStyles = makeStyles(({ colors, radius, space }) => ({
  fill: { flex: 1 },
  root: { justifyContent: 'flex-end' },
  overlay: { backgroundColor: colors.bgOverlay },
  // The gutter is on the head and the content, not the panel: a rail that runs to the edges is not cut short
  sheet: {
    flexShrink: 1,
    backgroundColor: colors.bgSurface,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
  },
  // The whole head drags, not just the grabber
  head: { paddingTop: 10, paddingHorizontal: space.gutter },
  grabber: { alignSelf: 'center', width: 40, height: 5, marginBottom: 14, borderRadius: 3, backgroundColor: colors.lineStrong },
  title: { marginBottom: 6 },
  titleLine: { flexDirection: 'row', alignItems: 'center', gap: space[3], marginBottom: space[4] },
  titleGrow: { flex: 1 },
  scroll: { flexGrow: 0, flexShrink: 1 },
  content: { paddingHorizontal: space.gutter },
}));
