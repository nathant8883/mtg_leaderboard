import { useEffect, useSyncExternalStore } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { makeStyles, useTheme } from '@/theme';
import { Press } from '@/ui/internal/Press';
import { Text } from '@/ui/Text';

export interface ToastProps {
  message: string;
  /** One word for the button: "Undo". */
  actionLabel?: string;
  onAction?: () => void;
  style?: StyleProp<ViewStyle>;
}

/** A toast's look alone. Screens call `showToast`; the shell mounts `Toasts`. */
export function Toast({ message, actionLabel, onAction, style }: ToastProps) {
  const styles = useStyles();
  return (
    <View style={[styles.toast, !actionLabel && styles.toastPlain, style]} accessibilityRole="alert" accessibilityLiveRegion="polite">
      <Text style={styles.message} numberOfLines={2}>
        {message}
      </Text>
      {actionLabel ? (
        <Press onPress={onAction} scale={0.98} label={actionLabel} hitSlop={8} style={styles.action}>
          <Text style={styles.actionText}>{actionLabel}</Text>
        </Press>
      ) : null}
    </View>
  );
}

export interface ShowToastOptions {
  actionLabel?: string;
  onAction?: () => void;
  /** How long it stays, in ms. Default 4000; null stays until its button is pressed or it is dismissed. */
  duration?: number | null;
  /** Replaces the toast with the same id instead of adding another. */
  id?: string;
}

interface ToastEntry extends ToastProps {
  id: string;
  duration: number | null;
}

let entries: readonly ToastEntry[] = [];
let nextId = 0;
const listeners = new Set<() => void>();

function publish(next: readonly ToastEntry[]) {
  entries = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Shows a toast above the tab bar. Returns its id. */
export function showToast(message: string, { actionLabel, onAction, duration = 4000, id }: ShowToastOptions = {}): string {
  const entry: ToastEntry = { id: id ?? `toast-${++nextId}`, message, actionLabel, onAction, duration };
  publish([...entries.filter((other) => other.id !== entry.id), entry]);
  return entry.id;
}

/** Takes one toast away, or all of them. */
export function dismissToast(id?: string): void {
  publish(id == null ? [] : entries.filter((entry) => entry.id !== id));
}

function Timed({ entry }: { entry: ToastEntry }) {
  useEffect(() => {
    if (entry.duration == null) return;
    const timer = setTimeout(() => dismissToast(entry.id), entry.duration);
    return () => clearTimeout(timer);
  }, [entry]);
  return (
    <Animated.View entering={FadeInDown} exiting={FadeOutDown}>
      <Toast
        message={entry.message}
        actionLabel={entry.actionLabel}
        onAction={() => {
          entry.onAction?.();
          dismissToast(entry.id);
        }}
      />
    </Animated.View>
  );
}

export interface ToastsProps {
  /** How far above the bottom of the screen they sit, on top of the safe area. Default: clear of the tab bar and its disc. */
  offset?: number;
}

/** The app's toaster. Mount it once, above the navigator; every `showToast` comes out here. */
export function Toasts({ offset }: ToastsProps) {
  const styles = useStyles();
  const { size, space } = useTheme();
  const insets = useSafeAreaInsets();
  const shown = useSyncExternalStore(subscribe, () => entries, () => entries);
  const lift = offset ?? size.tabBar - HOME_INDICATOR + DISC_RISE + space[2];
  return (
    <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, styles.host, { paddingBottom: insets.bottom + lift }]}>
      {shown.map((entry) => (
        <Timed key={entry.id} entry={entry} />
      ))}
    </View>
  );
}

/** The mock phone's home indicator: the tab bar token includes it. */
const HOME_INDICATOR = 34;
/** How far the play disc stands above the bar. */
const DISC_RISE = 26;

const useStyles = makeStyles(({ colors, radius, space, type }) => ({
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    gap: 14,
    minHeight: 48,
    maxWidth: '100%',
    paddingLeft: space[4],
    paddingRight: space[2],
    borderRadius: radius.sm,
    backgroundColor: colors.textPrimary,
  },
  toastPlain: { paddingRight: space[4] },
  message: { flexShrink: 1, fontFamily: type.title.fontFamily, fontSize: 15, lineHeight: 19, color: colors.textInverse },
  action: { height: 34, paddingHorizontal: space[3], alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm },
  actionText: { fontFamily: type.title.fontFamily, fontSize: 14, lineHeight: 18, color: colors.textInverse },
  host: { justifyContent: 'flex-end', alignItems: 'center', gap: space[2], paddingHorizontal: space.gutter },
}));
