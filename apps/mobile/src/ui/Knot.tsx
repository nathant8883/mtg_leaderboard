import { Image, type ImageProps } from 'expo-image';

/** The picture carries its own margin, as the design's does. */
const KNOT = require('@/assets/images/knot.png');

export interface KnotProps {
  /** Its width and height. Default 40. */
  size?: number;
  /** Names it for screen readers ("PodPal"). Without one it is decorative. */
  label?: string;
  /** Called once the picture is on screen. */
  onDisplay?: () => void;
  style?: ImageProps['style'];
}

/** The mark: the knot of four drops, on nothing. */
export function Knot({ size = 40, label, onDisplay, style }: KnotProps) {
  return (
    <Image
      source={KNOT}
      style={[{ width: size, height: size }, style]}
      contentFit="contain"
      accessible={label ? true : false}
      accessibilityLabel={label}
      onDisplay={onDisplay}
    />
  );
}
