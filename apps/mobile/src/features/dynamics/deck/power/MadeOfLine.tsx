import { POWER_LAND, powerText, type MadeOf, type MadeOfPin } from '@podpal/core';
import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

import { makeStyles, useTheme } from '@/theme';
import { mix, Press, Text } from '@/ui';

import { landFade } from './landing';

interface MadeOfLineProps {
  made: MadeOf;
  clock: SharedValue<number>;
  onExplain: (key: MadeOfPin['key']) => void;
}

/** One piece of Made of, fading in at its turn as the landing ends. */
function Piece({ index, clock, style, children }: { index: number; clock: SharedValue<number>; style?: StyleProp<ViewStyle>; children?: ReactNode }) {
  const from = POWER_LAND.madeFrom + index * POWER_LAND.madeStagger;
  const fade = useAnimatedStyle(() => ({ opacity: landFade(clock.get(), from, POWER_LAND.madeMs) }));
  return (
    <Animated.View style={[style, fade]} pointerEvents="box-none">
      {children}
    </Animated.View>
  );
}

const LABEL = 88;

/** The list and the pilot as pins on the 1 to 10 line, the power between them, then each one's share. */
export function MadeOfLine({ made, clock, onExplain }: MadeOfLineProps) {
  const styles = useStyles();
  const { colors } = useTheme();
  // Each piece in the order it fades in: the span, the labels, the pins, the shares
  let piece = 0;
  const next = () => piece++;

  const labelBox = (pin: MadeOfPin): ViewStyle => {
    if (pin.left == null) return pin.side === 'left' ? { left: 0 } : { right: 0 };
    const at = `${pin.left}%` as const;
    return { left: at, marginLeft: pin.anchor === 'center' ? -LABEL / 2 : pin.anchor === 'end' ? -LABEL : 0 };
  };
  const labelAlign = (pin: MadeOfPin) => {
    const anchor = pin.left == null ? (pin.side === 'left' ? 'start' : 'end') : pin.anchor;
    return anchor === 'start' ? styles.alignStart : anchor === 'end' ? styles.alignEnd : styles.alignCenter;
  };
  const pinColor: Record<MadeOfPin['key'], string> = { list: colors.textTertiary, pilot: colors.textPrimary };

  const span = made.span ? (
    <Piece index={next()} clock={clock} style={[styles.span, { left: `${made.span.left}%`, width: `${made.span.width}%` }]} />
  ) : null;
  const labels = made.pins.map((pin) => (
    <Piece key={pin.key} index={next()} clock={clock} style={[styles.label, labelBox(pin)]}>
      <Press onPress={() => onExplain(pin.key)} label={`${pin.label} ${powerText(pin.value)}`} hitSlop={8} scale={0.98}>
        <Text variant="caption" color="textSecondary" style={labelAlign(pin)} numberOfLines={1}>
          {pin.label}
        </Text>
        <Text style={[styles.labelValue, pin.value == null && styles.none, labelAlign(pin)]}>{powerText(pin.value)}</Text>
      </Press>
    </Piece>
  ));
  const pins = made.pins
    .filter((pin) => pin.left != null)
    .map((pin) => <Piece key={pin.key} index={next()} clock={clock} style={[styles.pin, { left: `${pin.left}%`, backgroundColor: pinColor[pin.key] }]} />);
  const power = <Piece index={next()} clock={clock} style={[styles.pin, styles.pinPower, { left: `${made.left}%` }]} />;
  const shares = made.shares.map((share) => (
    <Piece key={share.key} index={next()} clock={clock} style={[styles.share, { flexGrow: share.percent }, share.key === 'list' ? styles.shareList : styles.shareGames]}>
      <Text variant="label" color={share.key === 'list' ? 'textSecondary' : 'textPrimary'} numberOfLines={1} style={styles.shareWord}>
        {share.label}
      </Text>
      <Text style={[styles.sharePercent, { color: share.key === 'list' ? colors.textSecondary : colors.textPrimary }]}>{share.percent}%</Text>
    </Piece>
  ));

  return (
    <>
      <View style={styles.made}>
        <View style={styles.axis} />
        {span}
        {labels}
        {pins}
        {power}
        <Text style={[styles.x, styles.xStart]}>1</Text>
        <Text style={[styles.x, styles.xEnd]}>10</Text>
      </View>
      <View style={styles.shares}>{shares}</View>
    </>
  );
}

const PIN = 12;
const POWER = 20;

const useStyles = makeStyles(({ colors, radius, type }) => ({
  made: { height: 86, marginTop: 4 },
  axis: { position: 'absolute', left: 0, right: 0, top: 54, height: 2, borderRadius: 1, backgroundColor: colors.lineSubtle },
  span: { position: 'absolute', top: 53, height: 4, borderRadius: 2, backgroundColor: colors.textSecondary },
  pin: { position: 'absolute', top: 49, width: PIN, height: PIN, marginLeft: -PIN / 2, borderRadius: PIN / 2, boxShadow: `0 0 0 3px ${colors.bgCanvas}` },
  pinPower: { top: 45, width: POWER, height: POWER, marginLeft: -POWER / 2, borderRadius: POWER / 2, backgroundColor: colors.accent },
  label: { position: 'absolute', top: 0, width: LABEL },
  alignStart: { textAlign: 'left' },
  alignCenter: { textAlign: 'center' },
  alignEnd: { textAlign: 'right' },
  labelValue: { marginTop: 3, fontFamily: type.statM.fontFamily, fontSize: 21, lineHeight: 22, fontVariant: ['tabular-nums'], color: colors.textPrimary },
  none: { color: colors.textTertiary },
  x: { position: 'absolute', top: 72, fontFamily: type.title.fontFamily, fontSize: 11, lineHeight: 12, color: colors.textTertiary },
  xStart: { left: 0 },
  xEnd: { right: 0 },
  shares: { flexDirection: 'row', gap: 3, marginTop: 6 },
  share: { flexBasis: 0, minWidth: 0, height: 36, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingHorizontal: 10, borderRadius: radius.xs, overflow: 'hidden' },
  shareList: { backgroundColor: colors.bgRaised },
  shareGames: { backgroundColor: mix(colors.textPrimary, colors.bgRaised, 0.14) },
  shareWord: { flexShrink: 1 },
  sharePercent: { fontFamily: type.statM.fontFamily, fontSize: 15, lineHeight: 18, fontVariant: ['tabular-nums'] },
}));
