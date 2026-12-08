import { LAUNCH_INKS, MASCOT, type MascotInk } from '@podpal/core';
import { nightColors } from '@podpal/tokens';
import type { CSSProperties } from 'react';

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
  /** Width and height in px. */
  size: number;
  /** Names it for screen readers. Without one it is decorative. */
  label?: string;
  className?: string;
  style?: CSSProperties;
}

/** The PodPal wizard: hat, happy face, a fan of three cards and two sparkles. */
export function Mascot({ size, label, className, style }: MascotProps) {
  return (
    <svg
      viewBox={`0 0 ${MASCOT.size} ${MASCOT.size}`}
      width={size}
      height={size}
      className={className}
      style={style}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {MASCOT.parts.map((part, index) => (
        <path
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
    </svg>
  );
}
