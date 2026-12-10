import { POWER_BANDS, stripLeft } from '@podpal/core';
import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Line } from 'react-native-svg';

import { makeStyles, useTheme } from '@/theme';
import { Text } from '@/ui/Text';

export interface BracketBandProps {
  /** What stands on the band, above its five brackets: the pod's pile of art, the pod's dots. Laid out against the band's width. */
  children?: ReactNode;
  /** The bracket drawn in the accent: the one the rules give a list. */
  lit?: number | null;
  /** A dotted tick under the band at this power, with `markLabel` beside it. */
  mark?: number | null;
  /** The tick's word. Default "Precons". */
  markLabel?: string;
  /** `s` 22 high (the pod map) | `m` 26 high (a deck's Power tab). Default `s`. */
  size?: 's' | 'm';
  style?: StyleProp<ViewStyle>;
}

const MARK_HEIGHT = 16;

/** The power scale, 1 to 10, cut into the five brackets, each with its even share; what sits on it goes in `children`. */
export function BracketBand({ children, lit = null, mark = null, markLabel = 'Precons', size = 's', style }: BracketBandProps) {
  const styles = useStyles();
  const { colors } = useTheme();
  const high = size === 'm' ? 26 : 22;
  return (
    <View style={style} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {children != null ? <View style={styles.on}>{children}</View> : null}
      <View style={[styles.segs, { height: high }]}>
        {POWER_BANDS.map((band) => {
          const on = band.bracket === lit;
          return (
            <View key={band.bracket} style={[styles.seg, { flexGrow: band.to - band.from }, on && styles.segLit]}>
              <Text style={[styles.segText, size === 'm' && styles.segTextM, { lineHeight: high, color: on ? colors.textInverse : colors.textTertiary }]}>
                {band.bracket}
              </Text>
            </View>
          );
        })}
      </View>
      <View style={styles.x}>
        <Text style={styles.xText}>1</Text>
        {mark != null ? (
          <View style={[styles.mark, { left: `${stripLeft(mark)}%` }]}>
            <Svg width={2} height={MARK_HEIGHT}>
              <Line x1={1} y1={0} x2={1} y2={MARK_HEIGHT} stroke={colors.textTertiary} strokeWidth={2} strokeDasharray="2 2" />
            </Svg>
            <Text style={styles.markText} numberOfLines={1}>
              {markLabel}
            </Text>
          </View>
        ) : null}
        <Text style={styles.xText}>10</Text>
      </View>
    </View>
  );
}

const useStyles = makeStyles(({ colors, radius }) => ({
  on: { marginBottom: 6 },
  segs: { flexDirection: 'row', gap: 3 },
  seg: { flexBasis: 0, minWidth: 0, borderRadius: radius.xs, backgroundColor: colors.bgRaised },
  segLit: { backgroundColor: colors.accent },
  segText: { fontFamily: 'Eczar-Bold', fontSize: 13, textAlign: 'center' },
  segTextM: { fontSize: 15 },
  x: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  xText: { fontFamily: 'Archivo-SemiBold', fontSize: 11, lineHeight: 11, fontVariant: ['tabular-nums'], color: colors.textTertiary },
  mark: { position: 'absolute', top: -4, height: MARK_HEIGHT, flexDirection: 'row' },
  markText: { position: 'absolute', left: 8, top: 3, fontFamily: 'Archivo-Medium', fontSize: 11, lineHeight: 11, color: colors.textTertiary, width: 80 },
}));
