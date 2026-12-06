import { legacyColors as colors, legacyGradients as gradients } from '@podpal/tokens';
import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

/**
 * Player avatar with web's fallback order: custom avatar, then profile
 * picture, then the avatar letter (or the name's first letter).
 */
export function PlayerAvatar({
  name,
  customAvatar,
  picture,
  avatar,
  size = 40,
  style,
}: {
  name: string;
  customAvatar?: string | null;
  picture?: string | null;
  avatar?: string | null;
  size?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const [failed, setFailed] = useState<string[]>([]);
  const src = [customAvatar, picture].find((url): url is string => !!url && !failed.includes(url));
  const letter = (avatar || name.charAt(0) || '?').toUpperCase();

  return (
    <View
      style={[styles.circle, { width: size, height: size, borderRadius: size / 2 }, src && styles.bordered, style]}
      accessibilityLabel={name}
    >
      {src ? (
        <Image
          source={src}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          transition={150}
          recyclingKey={src}
          onError={() => setFailed((urls) => [...urls, src])}
        />
      ) : (
        <Text style={[styles.letter, { fontSize: size * 0.42 }]}>{letter}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  circle: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    backgroundImage: `linear-gradient(135deg, ${gradients.primary[0]}, ${gradients.primary[1]})`,
    backgroundColor: colors.primary,
  },
  bordered: { borderWidth: 2, borderColor: colors.border },
  letter: { color: colors.text, fontWeight: '700' },
});
