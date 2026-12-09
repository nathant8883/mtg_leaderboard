/**
 * The pieces of the event's scenes (web's SceneParts): the screen, the event's name, the round
 * dots, the pods and the players' cards. Each reads the scene's frame in its animated style, so
 * everything moves on the UI thread.
 */
import type { SceneCard, SceneCardFrame, SceneDealLayout, SceneDotsLayout, SceneFade, SceneHeadFrame, SceneHeadLayout } from '@podpal/core';
import { SCENE_CARD_HEIGHT, SCENE_CARD_WIDTH } from '@podpal/core';
import { Image } from 'expo-image';
import { useState, type ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

import { makeStyles, useTheme } from '@/theme';
import { alpha, Knot, Text } from '@/ui';

/** The whole screen. A tap anywhere (or Android back) skips the rest. */
export function SceneScreen({ onSkip, children }: { onSkip: () => void; children: ReactNode }) {
  const styles = useStyles();
  return (
    <Modal visible animationType="fade" onRequestClose={onSkip} statusBarTranslucent navigationBarTranslucent>
      <Pressable style={styles.screen} onPress={onSkip} accessibilityRole="button" accessibilityLabel="Skip">
        {children}
      </Pressable>
    </Modal>
  );
}

export type SceneRing = 'mythic' | 'rare' | 'uncommon';

/** A player's card: their commander's art, their name and deck on the plate; the back, the knot. */
export function SceneCardView<F extends { cards: readonly SceneCardFrame[]; rings?: readonly boolean[] }>({
  frame,
  index,
  card,
  seed,
  ring,
}: {
  frame: SharedValue<F>;
  index: number;
  card: SceneCard;
  seed?: number;
  /** The ring it wears once it is face up on the podium */
  ring?: SceneRing;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  const [failed, setFailed] = useState(false);

  const place = useAnimatedStyle(() => {
    const at = frame.get().cards[index];
    return {
      opacity: at ? at.opacity : 0,
      zIndex: at ? Math.round(at.z) : 0,
      transform: [
        { translateX: (at ? at.x : 0) - SCENE_CARD_WIDTH / 2 },
        { translateY: (at ? at.y : 0) - SCENE_CARD_HEIGHT / 2 },
        { rotate: `${at ? at.rotate : 0}deg` },
        { scale: at ? at.scale : 1 },
      ],
    };
  });
  // Each face turns on its own: the front shows for the first half of the turn, the back for the rest
  const front = useAnimatedStyle(() => {
    const flip = frame.get().cards[index]?.flip ?? 180;
    return { opacity: flip < 90 ? 1 : 0, transform: [{ perspective: 700 }, { rotateY: `${flip}deg` }] };
  });
  const back = useAnimatedStyle(() => {
    const flip = frame.get().cards[index]?.flip ?? 180;
    return { opacity: flip < 90 ? 0 : 1, transform: [{ perspective: 700 }, { rotateY: `${flip - 180}deg` }] };
  });
  const ringed = useAnimatedStyle(() => ({ opacity: frame.get().rings?.[index] ? 1 : 0 }));
  const ringColor = ring === 'mythic' ? colors.rarityMythic : ring === 'rare' ? colors.rarityRare : colors.rarityUncommon;

  return (
    <Animated.View style={[styles.card, place]} pointerEvents="none">
      <Animated.View style={[styles.face, styles.front, front]}>
        <View style={styles.art}>
          {card.art && !failed ? (
            <Image
              source={card.art}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
              contentPosition={{ top: '30%', left: '50%' }}
              recyclingKey={card.art}
              onError={() => setFailed(true)}
            />
          ) : null}
        </View>
        {seed !== undefined ? (
          <View style={styles.seed}>
            <Text style={styles.seedText}>{seed}</Text>
          </View>
        ) : null}
        <View style={styles.plate}>
          <Text style={styles.name} numberOfLines={1}>
            {card.name}
          </Text>
          {card.line ? (
            <Text style={styles.line} numberOfLines={1}>
              {card.line}
            </Text>
          ) : null}
        </View>
      </Animated.View>
      <Animated.View style={[styles.face, styles.back, back]}>
        <View style={styles.backRing}>
          <View style={styles.coin}>
            <Knot size={34} />
          </View>
        </View>
      </Animated.View>
      {ring ? (
        <Animated.View
          style={[styles.ring, { borderColor: ringColor }, ring === 'mythic' && { boxShadow: `0 0 34px ${alpha(ringColor, 0.5)}` }, ringed]}
        />
      ) : null}
    </Animated.View>
  );
}

/**
 * The event's name: big in the middle as it starts, then in the corner. It is laid out once at its
 * big size and scaled from its top left, so its width is known for centring it.
 */
export function SceneHead<F extends { head: SceneHeadFrame }>({
  frame,
  name,
  sub,
  layout,
  stageWidth,
}: {
  frame: SharedValue<F>;
  name: string;
  /** The line under the big name, as the event starts */
  sub?: string;
  layout: SceneHeadLayout;
  stageWidth: number;
}) {
  const styles = useStyles();
  const big = layout.big.size;
  const lineHeight = Math.round(big * 1.15);
  const [nameWidth, setNameWidth] = useState(0);
  const [subWidth, setSubWidth] = useState(0);
  const letters = name.length;

  const nameStyle = useAnimatedStyle(() => {
    const head = frame.get().head;
    const k = head.size / big;
    const width = Math.min(nameWidth + (head.letterSpacing + 0.01) * big * letters, layout.big.maxWidth) * k;
    return {
      opacity: head.nameOpacity,
      letterSpacing: head.letterSpacing * big,
      maxWidth: head.maxWidth / k,
      transform: [{ translateX: head.x + head.shift * width }, { translateY: head.y + head.nameY }, { scale: k }],
    };
  });
  const subStyle = useAnimatedStyle(() => ({ opacity: frame.get().head.subOpacity }));
  const ruleStyle = useAnimatedStyle(() => {
    const head = frame.get().head;
    const width = Math.max(nameWidth + (head.letterSpacing + 0.01) * big * letters, subWidth);
    return { opacity: head.ruleOpacity, width, left: layout.big.x - width / 2, transform: [{ scaleX: head.ruleScale }] };
  });
  const subTop = layout.big.y + big + layout.subGap;

  return (
    <>
      {/* Laid out unseen at the big size and the settled spacing, to know how wide the name is */}
      <Text
        style={[styles.headName, styles.measure, { fontSize: big, lineHeight, letterSpacing: -0.01 * big, maxWidth: layout.big.maxWidth }]}
        numberOfLines={1}
        aria-hidden
        onLayout={(event) => setNameWidth(event.nativeEvent.layout.width)}
      >
        {name}
      </Text>
      <Animated.Text style={[styles.headName, { fontSize: big, lineHeight }, nameStyle]} numberOfLines={1}>
        {name}
      </Animated.Text>
      {sub ? (
        <>
          <Animated.View style={[styles.subRow, { top: subTop, width: stageWidth }, subStyle]}>
            <Text
              style={[styles.sub, { fontSize: layout.subSize, lineHeight: Math.round(layout.subSize * 1.2) }]}
              onLayout={(event) => setSubWidth(event.nativeEvent.layout.width)}
            >
              {sub}
            </Text>
          </Animated.View>
          <Animated.View style={[styles.rule, { top: subTop + layout.subSize + layout.ruleGap - 2 }, ruleStyle]} />
        </>
      ) : null}
    </>
  );
}

/** The rounds as dots, with the round's words beside them */
export function SceneDots<F extends { dots: SceneFade }>({
  frame,
  rounds,
  done,
  current,
  label,
  layout,
}: {
  frame: SharedValue<F>;
  rounds: number;
  done: number;
  current: number;
  label: string;
  layout: SceneDotsLayout;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  const style = useAnimatedStyle(() => {
    const dots = frame.get().dots;
    return { opacity: dots.opacity, transform: [{ translateY: dots.y }] };
  });
  return (
    <Animated.View style={[styles.dots, { right: layout.right, top: layout.top, gap: layout.gap }, style]}>
      {Array.from({ length: Math.max(1, rounds) }, (_, index) => {
        const now = index === current - 1;
        return (
          <View
            key={index}
            style={[
              { width: layout.dot, height: layout.dot, borderRadius: layout.dot / 2 },
              { backgroundColor: index < done ? colors.textSecondary : now ? colors.accent : colors.lineStrong },
              now && { boxShadow: `0 0 0 4px ${alpha(colors.accent, 0.18)}` },
            ]}
          />
        );
      })}
      <Text style={[styles.dotsLabel, { fontSize: layout.labelSize, lineHeight: Math.round(layout.labelSize * 1.2) }]}>{label}</Text>
    </Animated.View>
  );
}

/** A pod's panel, its name over it */
export function ScenePod<F extends { pods: readonly SceneFade[] }>({
  frame,
  index,
  layout,
  name,
}: {
  frame: SharedValue<F>;
  index: number;
  layout: SceneDealLayout;
  name: string;
}) {
  const styles = useStyles();
  const pod = layout.pods[index];
  const style = useAnimatedStyle(() => {
    const at = frame.get().pods[index];
    return { opacity: at ? at.opacity : 0, transform: [{ translateY: at ? at.y : 0 }] };
  });
  return (
    <Animated.View style={[styles.pod, { left: pod.box.x, top: pod.box.y, width: pod.box.w, height: pod.box.h }, style]} pointerEvents="none">
      <Text
        style={[
          styles.podName,
          { left: pod.label.x - pod.box.x, top: pod.label.y - pod.box.y, fontSize: layout.labelSize, lineHeight: Math.round(layout.labelSize * 1.2) },
        ]}
        numberOfLines={1}
      >
        {name}
      </Text>
    </Animated.View>
  );
}

const useStyles = makeStyles(({ colors, radius, type }) => ({
  screen: { flex: 1, overflow: 'hidden', backgroundColor: colors.bgCanvas },
  card: { position: 'absolute', left: 0, top: 0, width: SCENE_CARD_WIDTH, height: SCENE_CARD_HEIGHT },
  face: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    overflow: 'hidden',
    borderRadius: radius.sm,
    backfaceVisibility: 'hidden',
    boxShadow: `0 10px 24px ${alpha(colors.bgSunken, 0.75)}`,
  },
  front: { backgroundColor: colors.bgSurface, borderWidth: 1, borderColor: alpha(colors.textPrimary, 0.12) },
  // Without the commander's art the card is plain
  art: { position: 'absolute', left: 0, right: 0, top: 0, height: 112, backgroundColor: colors.bgRaised },
  seed: {
    position: 'absolute',
    left: 7,
    top: 7,
    width: 24,
    height: 24,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: alpha(colors.bgCanvas, 0.82),
  },
  seedText: { fontFamily: type.displayXl.fontFamily, fontSize: 14, lineHeight: 17, color: colors.textPrimary },
  plate: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 50,
    paddingTop: 8,
    paddingHorizontal: 9,
    backgroundColor: colors.bgSurface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: alpha(colors.textPrimary, 0.08),
  },
  name: { fontFamily: type.displayXl.fontFamily, fontSize: 15, lineHeight: 17, color: colors.textPrimary },
  line: { marginTop: 3, fontFamily: type.label.fontFamily, fontSize: 9.5, lineHeight: 11, color: colors.textSecondary },
  back: { backgroundColor: colors.bgRaised, borderWidth: 6, borderColor: colors.bgSunken },
  // The accent line inside the back's frame
  backRing: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: alpha(colors.accent, 0.45),
    borderRadius: Math.max(0, radius.sm - 6),
  },
  coin: {
    width: 48,
    height: 48,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bgSunken,
    boxShadow: `0 0 0 1.5px ${alpha(colors.accent, 0.7)}`,
  },
  ring: { position: 'absolute', top: -2, right: -2, bottom: -2, left: -2, borderWidth: 2, borderRadius: radius.sm + 2 },
  headName: { position: 'absolute', left: 0, top: 0, transformOrigin: 'left top', fontFamily: type.displayXl.fontFamily, color: colors.textPrimary },
  measure: { opacity: 0 },
  subRow: { position: 'absolute', left: 0, alignItems: 'center' },
  sub: { fontFamily: type.label.fontFamily, color: colors.textSecondary },
  rule: { position: 'absolute', height: 2, backgroundColor: colors.accent },
  dots: { position: 'absolute', flexDirection: 'row', alignItems: 'center' },
  dotsLabel: { marginLeft: 8, fontFamily: type.title.fontFamily, color: colors.textPrimary },
  pod: {
    position: 'absolute',
    borderRadius: radius.sheet,
    backgroundColor: alpha(colors.textPrimary, 0.025),
    borderWidth: 1,
    borderColor: alpha(colors.textPrimary, 0.07),
  },
  podName: { position: 'absolute', fontFamily: type.title.fontFamily, color: colors.textSecondary },
}));
