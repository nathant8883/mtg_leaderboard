import { powerFill, powerText } from '@podpal/core';
import { View } from 'react-native';

import { makeStyles } from '@/theme';
import { Press, Text } from '@/ui';

interface PowerMeterProps {
  label: string;
  value: number | null;
  /** A line across the bar at this value: where a recent precon sits. */
  mark?: number | null;
  /** The word over the line. */
  markLabel?: string;
  onPress?: () => void;
}

/** A word, a bar filled to the value on 1 to 10, and the value; "–" and an empty bar with none.
 *  With `onPress` the whole meter is a button. */
export function PowerMeter({ label, value, mark = null, markLabel, onPress }: PowerMeterProps) {
  const styles = useStyles();
  if (onPress) {
    return (
      <Press onPress={onPress} label={`${label} ${powerText(value)}`} style={styles.meter} scale={0.98}>
        <Parts label={label} value={value} mark={mark} markLabel={markLabel} />
      </Press>
    );
  }
  return (
    <View style={styles.meter} accessible accessibilityLabel={`${label} ${powerText(value)}`}>
      <Parts label={label} value={value} mark={mark} markLabel={markLabel} />
    </View>
  );
}

function Parts({ label, value, mark, markLabel }: Omit<PowerMeterProps, 'onPress'>) {
  const styles = useStyles();
  const none = value == null;
  return (
    <>
      <Text variant="label" color="textSecondary" style={styles.word}>
        {label}
      </Text>
      <View style={styles.track}>
        <View style={styles.bar}>
          <View style={[styles.fill, { width: `${powerFill(value)}%` }]} />
        </View>
        {mark != null ? (
          <View style={[styles.mark, { left: `${powerFill(mark)}%` }]}>
            {markLabel ? (
              <Text variant="caption" color="textTertiary" numberOfLines={1} style={styles.markWord}>
                {markLabel}
              </Text>
            ) : null}
          </View>
        ) : null}
      </View>
      <Text style={[styles.value, none && styles.none]}>{powerText(value)}</Text>
    </>
  );
}

const MARK_WORD = 64;

const useStyles = makeStyles(({ colors, type }) => ({
  meter: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  word: { width: 92 },
  track: { flex: 1 },
  bar: { height: 6, borderRadius: 3, overflow: 'hidden', backgroundColor: colors.bgRaised },
  fill: { height: '100%', borderRadius: 3, backgroundColor: colors.textPrimary },
  // Where a recent precon sits: a line across the bar, its word over the first one
  mark: { position: 'absolute', top: -5, width: 2, height: 16, marginLeft: -1, borderRadius: 1, backgroundColor: colors.textSecondary },
  markWord: { position: 'absolute', bottom: 19, left: 1 - MARK_WORD / 2, width: MARK_WORD, textAlign: 'center' },
  value: { width: 40, textAlign: 'right', fontFamily: type.statM.fontFamily, fontSize: 20, lineHeight: 22, fontVariant: ['tabular-nums'], color: colors.textPrimary },
  none: { color: colors.textTertiary },
}));
