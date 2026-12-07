import { ManaPips } from '@/ui';

/** A deck's colours as mana symbols in WUBRG order; colourless when there are none. New screens use `ManaPips` from the kit. */
export function ColorPips({ colors, size = 18 }: { colors: string[]; size?: number }) {
  return <ManaPips colors={colors} size={size} />;
}
