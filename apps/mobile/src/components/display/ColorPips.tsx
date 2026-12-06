import { COLORLESS_MANA, MANA_COLORS, sortManaColors } from '@podpal/core';
import { legacyColors as tokens } from '@podpal/tokens';
import { StyleSheet, Text, View } from 'react-native';

// Dark text on the light mana colors, light text on the rest
const LIGHT_PIPS = new Set(['W']);

/** Mana pips in WUBRG order; a single colorless pip when there are none */
export function ColorPips({ colors, size = 18 }: { colors: string[]; size?: number }) {
  const sorted = sortManaColors(colors);

  return (
    <View style={styles.row} accessibilityLabel={sorted.length ? sorted.join('') : 'Colorless'}>
      {sorted.length === 0 ? (
        <Pip letter="C" fill={COLORLESS_MANA.primary} size={size} />
      ) : (
        sorted.map((color, index) => (
          <Pip key={`${color}-${index}`} letter={color} fill={MANA_COLORS[color].primary} size={size} />
        ))
      )}
    </View>
  );
}

function Pip({ letter, fill, size }: { letter: string; fill: string; size: number }) {
  return (
    <View style={[styles.pip, { width: size, height: size, borderRadius: size / 2, backgroundColor: fill }]}>
      <Text
        style={[
          styles.letter,
          { fontSize: size * 0.55, color: LIGHT_PIPS.has(letter) ? tokens.background : tokens.text },
        ]}
      >
        {letter}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 3, alignItems: 'center' },
  pip: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.35)',
    boxShadow: '0 1px 2px rgba(0,0,0,0.5)',
  },
  letter: { fontWeight: '800' },
});
