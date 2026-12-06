import { WUBRG_ORDER, type ManaColor } from './manaColors';

/** A segment of an identity bar: one of a deck's colours, or C for a colourless deck */
export type IdentityColor = ManaColor | 'C';

/**
 * A deck's colours for its identity bar: W U B R G order, each once, and a
 * single C when the deck has no colours. Takes the API's list (`["R", "W"]`)
 * or a string (`"RW"`); case and anything that isn't a colour are ignored.
 */
export function identityColors(colors: readonly string[] | string | null | undefined): IdentityColor[] {
  const letters = (typeof colors === 'string' ? Array.from(colors) : colors ?? []).map((c) => String(c).toUpperCase());
  const ordered = (WUBRG_ORDER as ManaColor[]).filter((color) => letters.includes(color));
  return ordered.length > 0 ? ordered : ['C'];
}
