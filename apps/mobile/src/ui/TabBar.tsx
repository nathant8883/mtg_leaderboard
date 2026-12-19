import { View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Rect } from 'react-native-svg';

import { makeStyles, useTheme } from '@/theme';
import { Icon, type IconName } from '@/ui/Icon';
import { Press } from '@/ui/internal/Press';
import { evenSides } from '@/ui/internal/sideInsets';
import { Text } from '@/ui/Text';

/** The destinations. The play disc between them is not a tab. */
export type TabKey = 'everyone' | 'pod' | 'stats' | 'events' | 'me';

/** The bar of a player in a pod. */
export const TAB_KEYS: readonly TabKey[] = ['pod', 'stats', 'events', 'me'];

/** The bar of a player with no pod. */
export const PODLESS_TAB_KEYS: readonly TabKey[] = ['everyone', 'me'];

const TABS: Record<TabKey, { label: string; icon: IconName }> = {
  everyone: { label: 'Everyone', icon: 'globe' },
  pod: { label: 'Pod', icon: 'home' },
  stats: { label: 'Stats', icon: 'stats' },
  events: { label: 'Events', icon: 'events' },
  me: { label: 'Me', icon: 'profile' },
};

/** The mock phone's home indicator: the tab bar token (88) includes it. */
const HOME_INDICATOR = 34;
/** The disc is 60 across in a 6-wide ring of canvas, and stands this far above the bar's top edge, ring included. */
const DISC = 60;
const DISC_RING = 6;
const DISC_RISE = 24;

/** The bar's height on a device with this bottom inset, for padding a screen that sits behind it. */
/** The Play mark (Milo's): three cards fanned like a hand, each edged in the disc's colour so they read apart. */
const HAND = [-26, 0, 26];

function HandOfCards({ color, edge }: { color: string; edge: string }) {
  return (
    <Svg width={38} height={38} viewBox="0 0 32 32">
      {HAND.map((angle) => (
        <Rect
          key={angle}
          x={-5.6}
          y={-23}
          width={11.2}
          height={15.5}
          rx={1.8}
          transform={`translate(16 33) rotate(${angle})`}
          fill={color}
          stroke={edge}
          strokeWidth={1.6}
        />
      ))}
    </Svg>
  );
}

export function tabBarHeight(tabBar: number, bottomInset: number): number {
  return tabBar - HOME_INDICATOR + bottomInset;
}

export interface TabBarProps {
  /** The tabs in order, half each side of the disc. Default Pod, Stats, Events, Me (`TAB_KEYS`); a player with no pod has Everyone and Me (`PODLESS_TAB_KEYS`). */
  tabs?: readonly TabKey[];
  /** The lit tab, or null on a page that belongs to none. */
  active: TabKey | null;
  onSelect: (tab: TabKey) => void;
  onLongPress?: (tab: TabKey) => void;
  /** The raised disc: a new game. */
  onPlay: () => void;
  /** Holding the disc down. */
  onPlayLongPress?: () => void;
  /** A number on a tab's icon. 0 draws nothing. */
  counts?: Partial<Record<TabKey, number>>;
  /** Tabs this person does not have. Each keeps its place empty so the disc stays in the middle. */
  hide?: readonly TabKey[];
  /** The disc's name for screen readers. Default "New game". */
  playLabel?: string;
  playDisabled?: boolean;
  /** Default: the device's bottom safe area. */
  safeAreaBottom?: number;
  style?: StyleProp<ViewStyle>;
}

/**
 * The bottom bar: Pod, Stats, the raised orange disc with a hand of cards, Events, Me (Everyone,
 * the disc and Me for a player with no pod). It only draws and reports taps; `RouterTabBar`
 * wires it to expo-router's tabs. The disc stands above the bar's top edge and the bar overlaps
 * the screen above it by that much.
 */
export function TabBar({ tabs = TAB_KEYS, active, onSelect, onLongPress, onPlay, onPlayLongPress, counts, hide, playLabel = 'New game', playDisabled = false, safeAreaBottom, style }: TabBarProps) {
  const styles = useStyles();
  const { colors, size } = useTheme();
  const insets = useSafeAreaInsets();
  const sides = evenSides(insets);
  const bottom = safeAreaBottom ?? insets.bottom;

  const half = Math.ceil(tabs.length / 2);

  const tab = (key: TabKey) => {
    if (hide?.includes(key)) return <View key={key} style={styles.tab} />;
    const on = key === active;
    const count = counts?.[key] ?? 0;
    const { label, icon } = TABS[key];
    return (
      <Press
        key={key}
        onPress={() => onSelect(key)}
        onLongPress={onLongPress ? () => onLongPress(key) : undefined}
        role="tab"
        state={{ selected: on }}
        label={count > 0 ? `${label}, ${count}` : label}
        focusRing="inside"
        style={styles.tab}
        testID={`tab-${key}`}
      >
        <View>
          <Icon name={icon} size={size.iconM} color={on ? colors.accent : colors.textTertiary} />
          {count > 0 ? (
            <View style={styles.count}>
              <Text style={styles.countText}>{count}</Text>
            </View>
          ) : null}
        </View>
        <Text style={[styles.label, { color: on ? colors.textPrimary : colors.textTertiary }]} numberOfLines={1}>
          {label}
        </Text>
      </Press>
    );
  };

  return (
    <View pointerEvents="box-none" style={[styles.wrap, style]}>
      <View
        style={[styles.bar, { height: tabBarHeight(size.tabBar, bottom), paddingLeft: 8 + sides.left, paddingRight: 8 + sides.right }]}
        accessibilityRole="tablist"
      >
        {tabs.slice(0, half).map(tab)}
        <View style={styles.tab} />
        {tabs.slice(half).map(tab)}
      </View>
      <View pointerEvents="box-none" style={styles.discLayer}>
        <View style={[styles.discRing, !playDisabled && styles.discShadow]}>
          <Press
            onPress={onPlay}
            onLongPress={onPlayLongPress}
            disabled={playDisabled}
            scale={0.96}
            label={playLabel}
            style={[styles.disc, playDisabled && styles.discDisabled]}
            testID="tab-play"
          >
            <HandOfCards
              color={playDisabled ? colors.textTertiary : colors.textInverse}
              edge={playDisabled ? colors.bgRaised : colors.accent}
            />
          </Press>
        </View>
      </View>
    </View>
  );
}

const useStyles = makeStyles(({ colors, radius, type }) => ({
  // Takes in the disc's rise, so the whole disc is inside the bar's own box for touches
  wrap: { marginTop: -DISC_RISE, paddingTop: DISC_RISE },
  bar: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingTop: 8,
    backgroundColor: colors.bgCanvas,
    borderTopWidth: 1,
    borderTopColor: colors.lineSubtle,
  },
  tab: { flex: 1, minWidth: 0, alignItems: 'center', gap: 4, paddingTop: 3, paddingBottom: 4, borderRadius: radius.xs },
  label: { fontFamily: type.label.fontFamily, fontSize: 11, lineHeight: 13 },
  count: {
    position: 'absolute',
    top: -6,
    left: 14,
    minWidth: 20,
    height: 20,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
    backgroundColor: colors.accent,
    // The cut-out between the count and the icon
    borderWidth: 2,
    borderColor: colors.bgCanvas,
  },
  countText: { fontFamily: type.title.fontFamily, fontSize: 10, lineHeight: 12, color: colors.textInverse, fontVariant: ['tabular-nums'] },
  discLayer: { position: 'absolute', top: 0, left: 0, right: 0, alignItems: 'center' },
  discRing: {
    width: DISC + DISC_RING * 2,
    height: DISC + DISC_RING * 2,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
    backgroundColor: colors.bgCanvas,
  },
  // The disc's own shadow, cast from inside the ring
  discShadow: { boxShadow: `0 10px 24px -${DISC_RING}px rgba(0, 0, 0, 0.45)` },
  disc: { width: DISC, height: DISC, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full, backgroundColor: colors.accent },
  discDisabled: { backgroundColor: colors.bgRaised },
}));
