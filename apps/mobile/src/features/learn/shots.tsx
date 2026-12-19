/**
 * How PodPal works' pictures: screenshots of the phone app (night theme, a made-up pod), the same
 * files the website shows (apps/web/public/learn). Each sits in the panel's frame at its own shape,
 * as large as the frame allows; the live game is landscape and keeps the gesture key under it.
 */
import { LEARN_TRACK_CALLS, type LearnPanelKey } from '@podpal/core';
import { Image, type ImageSource } from 'expo-image';
import { useState } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';

import { learnShotSizes, type LearnSize } from '@/features/learn/learnLogic';
import { makeStyles, useTheme } from '@/theme';
import { elevationStyle, Text } from '@/ui';

/** The frame's height on a phone with room for it. */
const LEARN_FRAME_H = 400;
/** Room round the pictures, between them, and the widest a landscape one is drawn */
const PAD = 20;
const GAP = 12;
const WIDE_MAX = 340;
/** The gesture key's rows */
const KEY_H = 34;
const KEY_GAP = 10;
const KEY_ROOM = LEARN_TRACK_CALLS.length * KEY_H + (LEARN_TRACK_CALLS.length - 1) * KEY_GAP + GAP;

interface Shot extends LearnSize {
  source: ImageSource;
}

/** The two New game screens and the live game, all one size */
const LANDSCAPE = { width: 760, height: 371 };

const SHOTS: Record<LearnPanelKey, readonly Shot[]> = {
  pod: [{ source: require('@/assets/images/learn/pod.jpg'), width: 560, height: 804 }],
  start: [
    { source: require('@/assets/images/learn/start-new.jpg'), ...LANDSCAPE },
    { source: require('@/assets/images/learn/start-seats.jpg'), ...LANDSCAPE },
  ],
  track: [{ source: require('@/assets/images/learn/track.jpg'), ...LANDSCAPE }],
  stats: [{ source: require('@/assets/images/learn/stats.jpg'), width: 560, height: 799 }],
  power: [{ source: require('@/assets/images/learn/power.jpg'), width: 560, height: 861 }],
  events: [{ source: require('@/assets/images/learn/events.jpg'), width: 560, height: 853 }],
};

/** The panel's raised frame with its screenshots. It takes the room it is given, up to 400 high. */
export function LearnPicture({ panel }: { panel: LearnPanelKey }) {
  const styles = useStyles();
  const { name } = useTheme();
  const [box, setBox] = useState<LearnSize | null>(null);
  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setBox((was) => (was && was.width === width && was.height === height ? was : { width, height }));
  };
  const shots = SHOTS[panel];
  const track = panel === 'track';
  const sizes = box
    ? learnShotSizes(shots, { width: box.width - 2 * PAD, height: box.height - 2 * PAD - (track ? KEY_ROOM : 0) }, GAP, WIDE_MAX)
    : [];

  return (
    <View style={[styles.frame, elevationStyle(name, 1)]} onLayout={onLayout}>
      {box ? (
        <View style={styles.inner} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {shots.map((shot, index) => (
            <Image
              key={index}
              source={shot.source}
              style={[styles.shot, shot.width > shot.height && styles.shotWide, sizes[index]]}
              contentFit="cover"
            />
          ))}
          {track ? (
            <View style={styles.calls}>
              {LEARN_TRACK_CALLS.map((call) => (
                <View key={call.gesture} style={styles.call}>
                  <View style={[styles.key, call.accent && styles.keyAccent]}>
                    <Text style={[styles.keyText, call.accent && styles.keyTextAccent]}>{call.gesture}</Text>
                  </View>
                  <Text style={styles.callText}>{call.does}</Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles(({ colors, radius, space, type }) => ({
  frame: { flex: 1, maxHeight: LEARN_FRAME_H, overflow: 'hidden', borderRadius: radius.md, backgroundColor: colors.bgSurface },
  inner: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center', gap: GAP, padding: PAD },
  shot: { borderRadius: radius.md, borderWidth: 1, borderColor: colors.lineStrong },
  shotWide: { borderRadius: radius.sm },
  calls: { alignSelf: 'stretch', gap: KEY_GAP, paddingHorizontal: 2 },
  call: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  key: { width: 92, height: KEY_H, alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm, backgroundColor: colors.bgRaised },
  keyAccent: { backgroundColor: colors.accentSoft },
  keyText: { fontFamily: type.title.fontFamily, fontSize: 13, lineHeight: 16, color: colors.textPrimary },
  keyTextAccent: { color: colors.accent },
  callText: { flex: 1, fontFamily: type.title.fontFamily, fontSize: 15, lineHeight: 18, color: colors.textPrimary },
}));
