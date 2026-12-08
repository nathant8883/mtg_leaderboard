import { LAUNCH_INKS, MASCOT, type MascotInk } from '@podpal/core';
import { nightColors } from '@podpal/tokens';
import type { StyleProp, ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

/** The wizard keeps the same colours in both themes, as the knot does */
const INKS: Record<MascotInk, string> = {
  rim: LAUNCH_INKS.cream,
  line: LAUNCH_INKS.line,
  hat: LAUNCH_INKS.hat,
  hatShade: LAUNCH_INKS.hatShade,
  brim: LAUNCH_INKS.brim,
  band: nightColors.accent,
  face: LAUNCH_INKS.cream,
  blush: nightColors.accent,
  cardU: nightColors.manaU,
  cardR: nightColors.manaR,
  cardG: nightColors.manaG,
  spark: nightColors.accent,
};

export interface MascotProps {
  /** Width and height. */
  size: number;
  /** Names it for screen readers. Without one it is decorative. */
  label?: string;
  style?: StyleProp<ViewStyle>;
}

/** The PodPal wizard: hat, happy face, a fan of three cards and two sparkles. */
export function Mascot({ size, label, style }: MascotProps) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox={`0 0 ${MASCOT.size} ${MASCOT.size}`}
      style={style}
      accessible={label ? true : false}
      accessibilityLabel={label}
      accessibilityRole={label ? 'image' : undefined}
    >
      {MASCOT.parts.map((part, index) => (
        <Path
          key={index}
          d={part.d}
          fill={part.fill ? INKS[part.fill] : 'none'}
          stroke={part.stroke ? INKS[part.stroke] : undefined}
          strokeWidth={part.width}
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={part.opacity}
        />
      ))}
    </Svg>
  );
}
