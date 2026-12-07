import { identityColors, type IdentityColor } from '@podpal/core';

/** A deck's colours as the API gives them: `["W", "U"]` or `"WU"`. */
export type ManaColors = readonly string[] | string | null | undefined;

const COLOR_NAMES: Record<IdentityColor, string> = {
  W: 'White',
  U: 'Blue',
  B: 'Black',
  R: 'Red',
  G: 'Green',
  C: 'Colourless',
};

/** "White, Blue, Black" for a deck's colours. */
export function manaColorNames(colors: ManaColors): string {
  return identityColors(colors)
    .map((color) => COLOR_NAMES[color])
    .join(', ');
}

/** The first photo there is: a player's own picture, then their Google one. */
export function avatarSrc(customAvatar?: string | null, picture?: string | null): string | null {
  return customAvatar || picture || null;
}
