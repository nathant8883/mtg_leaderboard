import { powerFill, powerText } from '@podpal/core';
import { View } from 'react-native';

import { makeStyles } from '@/theme';
import { Press, Text } from '@/ui';

/** A word, a bar filled to the value on 1 to 10, and the value; "–" and an empty bar with none.
 *  With `onPress` the whole meter is a button. */
export function PowerMeter({ label, value, onPress }: { label: string; value: number | null; onPress?: () => void }) {
  const styles = useStyles();
  if (onPress) {
    return (
      <Press onPress={onPress} label={`${label} ${powerText(value)}`} style={styles.meter} scale={0.98}>
        <Parts label={label} value={value} />
      </Press>
    );
  }
  return (
    <View style={styles.meter} accessible accessibilityLabel={`${label} ${powerText(value)}`}>
      <Parts label={label} value={value} />
    </View>
  );
}

function Parts({ label, value }: { label: string; value: number | null }) {
  const styles = useStyles();
  const none = value == null;
  return (
    <>
      <Text variant="label" color="textSecondary" style={styles.word}>
        {label}
      </Text>
      <View style={styles.bar}>
        <View style={[styles.fill, { width: `${powerFill(value)}%` }]} />
      </View>
      <Text style={[styles.value, none && styles.none]}>{powerText(value)}</Text>
    </>
  );
}

const useStyles = makeStyles(({ colors, type }) => ({
  meter: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  word: { width: 92 },
  bar: { flex: 1, height: 6, borderRadius: 3, overflow: 'hidden', backgroundColor: colors.bgRaised },
  fill: { height: '100%', borderRadius: 3, backgroundColor: colors.textPrimary },
  value: { width: 40, textAlign: 'right', fontFamily: type.statM.fontFamily, fontSize: 20, lineHeight: 22, fontVariant: ['tabular-nums'], color: colors.textPrimary },
  none: { color: colors.textTertiary },
}));
