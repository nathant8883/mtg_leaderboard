# @podpal/tokens

The PodPal v2 design tokens ("Command Zone", Graphite), the icon set and the mana symbols, shared by `apps/web` and `apps/mobile`. The TypeScript in `src/` is the single source; the CSS files are generated from it.

| File | What |
|---|---|
| `src/index.ts` | `nightColors`, `dayColors`, `themes`, `manaKey`, `tierRarity`, `fontFiles`, `type`, `space`, `radius`, `size`, `elevation`, `motion` |
| `src/web.ts` | Web-only values: `fontStacks`, `condensedWidth`, `webElevation` (box shadows), `scrims` |
| `src/icons.ts` | `icons`, `iconNames`, `IconName`, `iconGrid`, `iconStroke` |
| `src/mana.ts` | `manaSymbols`, `manaViewBox`, `manaFiles`, `ManaLetter` (generated from `assets/mana/*.svg`) |
| `src/legacy.ts` | The v1 tokens as `legacy*`, until every screen has moved |
| `tokens.css` | Generated: every token as a CSS variable, night and day |
| `tailwind.css` | Generated: the Tailwind v4 theme map and the text-style utilities |

Everything in `src/` is also exported from the package root. Subpaths: `@podpal/tokens/icons`, `/mana`, `/tokens.css`, `/tailwind.css`, `/assets/mana/mana-W.svg`.

## Changing a token

Edit `src/`, then:

```sh
npm run generate -w @podpal/tokens   # rewrites tokens.css, tailwind.css and src/mana.ts
npm test -w @podpal/tokens           # fails when a generated file is out of date
```

Never edit `tokens.css`, `tailwind.css` or `src/mana.ts` by hand.

## Web (`apps/web`)

`src/index.css` imports `tokens.css` and `tailwind.css`. `data-theme="night" | "day"` on `<html>` picks the colours; `useTheme()` from `src/theme` reads and sets the preference.

**Colours.** A token `colors.bgSurface` is the variable `--color-bg-surface` and the Tailwind colour `bg-surface`, so utilities read `bg-bg-surface`, `text-text-primary`, `border-line-subtle`, `text-accent`, `bg-accent-soft`, `text-signal-gain`, `bg-mana-w`, `text-rarity-mythic`, `ring-focus`. They follow the theme by themselves. In CSS use `var(--color-bg-surface)`.

**Type.** One class per text style sets family, weight, size and line height: `type-display-xl`, `type-display-l`, `type-display-m`, `type-display-s`, `type-title`, `type-body`, `type-body-s`, `type-label`, `type-caption`, `type-stat-l`, `type-stat-m`, `type-stat-s` (the stat styles are condensed with tabular figures), `type-life`. Families alone: `font-display` (Eczar), `font-ui` (Archivo). In CSS: `font: var(--type-title)`.

**The rest.** Radii `rounded-xs` 4, `rounded-sm` 8, `rounded-md` 14, `rounded-sheet` 24 (these are the token radii, not Tailwind's own; `rounded-lg` and up are still Tailwind's). Sizes as spacing: `px-gutter`, `size-avatar-m`, `min-h-touch`, `h-tab-bar`, `size-icon-s`. Shadows `elevation-0` to `elevation-3`. `scrim-art` over commander art. Easing `ease-standard`, `ease-exit`; durations `duration-(--motion-quick)`. Spacing is Tailwind's own 4px scale (`p-4` is `space[4]`).

**Icons.** `<Icon name="d20" />` from `apps/web/src/ui/Icon.tsx` (`size` 24, `strokeWidth` 1.75, `className`, `title`). The colour is `currentColor`: set it with a text colour class.

**Mana symbols.** `import w from '@podpal/tokens/assets/mana/mana-W.svg'` for an `<img>`, or draw `manaSymbols.W` inline inside `<svg viewBox={manaViewBox}>`.

## Native (`apps/mobile`)

```tsx
import { makeStyles, useTheme } from '@/theme';
import { Icon } from '@/ui/Icon';

const useStyles = makeStyles(({ colors, space, radius, type }) => ({
  panel: { backgroundColor: colors.bgSurface, borderRadius: radius.md, padding: space[4] },
  title: { ...type.title, color: colors.textPrimary },
}));

function Panel() {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={styles.panel}>
      <Text style={styles.title}>Decks</Text>
      <Icon name="deck" color={colors.textSecondary} />
    </View>
  );
}
```

**Colours.** `useTheme().colors` is `nightColors` or `dayColors`. `useTheme()` also gives `name`, `type`, `space`, `radius`, `size`, `elevation`, `motion`, `preference` and `setPreference('system' | 'night' | 'day')`. `makeStyles` builds one StyleSheet per theme.

**Type.** Spread a style: `{ ...type.statM, color }`. Each style names one font file through `fontFamily` (`'Eczar-Bold'`, `'ArchivoCondensed-SemiBold'`); do not add `fontWeight`. The files are in `apps/mobile/assets/fonts`, named after the `fontFiles` keys.

**Icons.** `<Icon name="crown" />` from `apps/mobile/src/ui/Icon.tsx` (`size` 24, `color` the theme's `textPrimary`, `strokeWidth` 1.75).

**Mana symbols.** Draw `manaSymbols.W` with react-native-svg inside `<Svg viewBox={manaViewBox}>`; each node is `[element, attributes]` like the icons.

## Icons and mana as data

`icons[name]` is a list of `['path' | 'circle' | 'rect', attributes]`, on a 24 grid, 1.75 stroke, square caps, mitre joins (`iconGrid`, `iconStroke`). The root sets `fill="none"` and `stroke="currentColor"`; filled dots and the Google mark carry their own `fill` and `stroke: 'none'`.

## Legacy

`legacyColors`, `legacyGradients`, `legacyTierColors`, `legacySpacing`, `legacyRadii`, `legacyFontSizes` (and the `Tier` type) are the v1 tokens. Screens not yet moved import them under their old names (`import { legacyColors as colors } from '@podpal/tokens'`). Move a screen by switching it to `useTheme()`; when `grep -r legacy apps packages` finds only `src/legacy.ts`, delete that file and its export.

The live game does not read this package: web pins its look under `.live-game` in `apps/web/src/index.css`, native reads `apps/mobile/src/features/tracker/liveGameTheme.ts`.
