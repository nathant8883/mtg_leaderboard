import { Image, type ImageProps } from 'expo-image';

/** The mark: the knot of four drops, on nothing. The picture carries its own margin, as the design's does. */
export const KNOT = require('@/assets/images/knot.png');

export function Knot({ size, style, onDisplay }: { size: number; style?: ImageProps['style']; onDisplay?: () => void }) {
  return (
    <Image
      source={KNOT}
      style={[{ width: size, height: size }, style]}
      contentFit="contain"
      accessible={false}
      onDisplay={onDisplay}
    />
  );
}
