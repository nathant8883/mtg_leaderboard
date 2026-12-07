import { ManaPips } from '../ui';

interface ColorPipsProps {
  colors: string[];
  size?: 'sm' | 'md' | 'lg';
}

/* Symbol sizes in px: a tight list, a row, a figure. */
const SIZES = { sm: 13, md: 15, lg: 18 } as const;

/**
 * A deck's colours as mana symbols, W U B R G; no colours draws colourless.
 * Keeps the centred block older screens lay out around; new screens use `ManaPips` from the kit.
 */
function ColorPips({ colors, size = 'md' }: ColorPipsProps) {
  return (
    <div className="color-pips">
      <ManaPips colors={colors} size={SIZES[size] ?? SIZES.md} />
    </div>
  );
}

export default ColorPips;
