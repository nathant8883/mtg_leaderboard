import { getColorGradientStops } from '@podpal/core';
import { legacyColors as colors } from '@podpal/tokens';
import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';

/** CSS gradient for a color identity: the deck's colors in WUBRG order */
export function identityGradient(deckColors: string[]): string {
  const stops = getColorGradientStops(deckColors.join(''));
  return `linear-gradient(135deg, ${stops.map((s) => `${s.color} ${s.offset}`).join(', ')})`;
}

/**
 * Commander art cropped toward the top (where the face usually is), framed
 * by a color identity border. Falls back to a card emoji.
 */
export function CommanderArt({
  uri,
  deckColors,
  width,
  height = width,
  radius = 8,
  border = 3,
  round = false,
}: {
  uri?: string | null;
  deckColors: string[];
  width: number;
  height?: number;
  radius?: number;
  border?: number;
  round?: boolean;
}) {
  const outerRadius = round ? (width + border * 2) / 2 : radius + border;
  const innerRadius = round ? width / 2 : radius;

  return (
    <View style={{ padding: border, borderRadius: outerRadius, backgroundImage: identityGradient(deckColors) }}>
      <View style={[styles.inner, { width, height, borderRadius: innerRadius }]}>
        {uri ? (
          <Image
            source={uri}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            contentPosition={{ top: '20%', left: '50%' }}
            transition={150}
            recyclingKey={uri}
          />
        ) : (
          <Text style={{ fontSize: Math.min(width, height) * 0.4 }}>🎴</Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  inner: {
    overflow: 'hidden',
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
