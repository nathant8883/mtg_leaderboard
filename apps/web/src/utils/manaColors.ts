import type { CSSProperties } from 'react';
import { COLORLESS_MANA, MANA_COLORS, getColorGradientStops, sortManaColors } from '@podpal/core';

export {
  MANA_COLORS,
  COLOR_IDENTITY_NAMES,
  getColorIdentityName,
  getDominantColor,
  getColorGradientStops,
} from '@podpal/core';

/**
 * Generate CSS custom properties for color identity border styling.
 * These properties are used by the player-card-border class.
 */
export function getColorIdentityStyle(colors: string[]): CSSProperties {
  const sortedColors = sortManaColors(colors);

  if (sortedColors.length === 0) {
    // Colorless - gray border with subtle glow
    return {
      '--border-gradient': `linear-gradient(135deg, ${COLORLESS_MANA.primary} 0%, #4B5563 100%)`,
      '--border-glow': `0 0 4px ${COLORLESS_MANA.glow}`,
    } as CSSProperties;
  }

  if (sortedColors.length === 1) {
    // Single color - solid with matching glow
    const color = MANA_COLORS[sortedColors[0]];
    return {
      '--border-gradient': `linear-gradient(135deg, ${color.primary} 0%, ${color.primary}dd 100%)`,
      '--border-glow': `0 0 5px ${color.glow}`,
    } as CSSProperties;
  }

  // Multi-color - smooth gradient blend
  const gradientStops = sortedColors.map((c, i) => {
    const percentage = (i / (sortedColors.length - 1)) * 100;
    return `${MANA_COLORS[c].primary} ${percentage}%`;
  }).join(', ');

  // Use first and last colors for glow
  const firstColor = MANA_COLORS[sortedColors[0]];
  const lastColor = MANA_COLORS[sortedColors[sortedColors.length - 1]];

  return {
    '--border-gradient': `linear-gradient(135deg, ${gradientStops})`,
    '--border-glow': `0 0 4px ${firstColor.glow}, 0 0 4px ${lastColor.glow}`,
  } as CSSProperties;
}

/**
 * Get CSS linear-gradient string for multi-color identities
 */
export function getColorGradientCSS(identity: string): string {
  const stops = getColorGradientStops(identity);
  const stopsStr = stops.map(s => `${s.color} ${s.offset}`).join(', ');
  return `linear-gradient(135deg, ${stopsStr})`;
}
