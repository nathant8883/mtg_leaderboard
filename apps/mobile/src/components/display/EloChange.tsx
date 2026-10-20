import { StyleSheet, Text, View } from 'react-native';

export const ELO_UP = '#33D9B2';
export const ELO_DOWN = '#FF6B6B';

/** "▲ +12" / "▼ -8" pill; nothing for no change */
export function EloChange({ change, arrow = true }: { change: number | null | undefined; arrow?: boolean }) {
  if (change === null || change === undefined || Math.round(change) === 0) return null;
  const up = change > 0;
  const color = up ? ELO_UP : ELO_DOWN;

  return (
    <View style={[styles.pill, { backgroundColor: `${color}26` }]}>
      <Text style={[styles.text, { color }]}>
        {arrow ? (up ? '▲ ' : '▼ ') : ''}
        {up ? '+' : ''}
        {Math.round(change)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: { borderRadius: 999, paddingHorizontal: 6, paddingVertical: 2 },
  text: { fontSize: 11, fontWeight: '700', fontVariant: ['tabular-nums'] },
});
