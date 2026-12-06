import { legacyColors as colors } from '@podpal/tokens';
import { StyleSheet, Text, View } from 'react-native';

/** Small cyan "LIVE" tag for the current season */
export function LiveChip() {
  return (
    <View style={styles.chip}>
      <Text style={styles.text}>Live</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: { borderRadius: 999, paddingHorizontal: 6, paddingVertical: 2, backgroundColor: 'rgba(51,217,178,0.15)' },
  text: { color: colors.accentCyan, fontSize: 10, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.5 },
});
