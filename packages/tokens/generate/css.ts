/**
 * Renders the tokens as CSS: tokens.css (custom properties, night and day) and
 * tailwind.css (the Tailwind v4 theme map and the text-style utilities).
 * Pure functions; generate/write.ts puts the results on disk.
 */
import {
  condensedWidth,
  dayColors,
  fontStacks,
  motion,
  nightColors,
  radius,
  reducedMotion,
  scrims,
  size,
  space,
  type,
  webElevation,
  type ThemeColors,
  type ThemeName,
} from '../src/index';

const BANNER = 'Generated from packages/tokens/src by `npm run generate -w @podpal/tokens`: do not edit.';

/** bgCanvas -> bg-canvas, manaW -> mana-w, displayXl -> display-xl */
export const kebab = (name: string) => name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

/** Lower-case hex; rgba() with one space after each comma. */
export function cssColor(value: string): string {
  if (value.startsWith('#')) return value.toLowerCase();
  return value.replace(/\s+/g, '').replace(/,/g, ', ');
}

const GENERIC_FAMILIES = new Set(['serif', 'sans-serif', 'monospace']);
const fontStack = (families: readonly string[]) => families.map((f) => (GENERIC_FAMILIES.has(f) ? f : `"${f}"`)).join(', ');

const WEIGHTS = { Regular: 400, Medium: 500, SemiBold: 600, Bold: 700, ExtraBold: 800 } as const;

type TextStyle = { fontFamily: string; fontSize: number; lineHeight: number; letterSpacing?: number; fontVariant?: readonly string[] };

/** A native text style as the parts of a CSS `font` shorthand. */
export function webFont(style: TextStyle) {
  const [family, cut] = style.fontFamily.split('-') as [string, keyof typeof WEIGHTS];
  const weight = WEIGHTS[cut];
  if (!weight) throw new Error(`No CSS weight for ${style.fontFamily}`);
  return {
    stack: family === 'Eczar' ? 'display' : 'ui',
    weight,
    condensed: family === 'ArchivoCondensed',
    shorthand: `${weight} ${style.fontSize}px/${style.lineHeight}px var(--font-${family === 'Eczar' ? 'display' : 'ui'})`,
  };
}

const decl = (name: string, value: string | number) => `  --${name}: ${value};`;
const px = (n: number) => `${n}px`;
const percent = (ratio: number) => `${Number((ratio * 100).toFixed(4))}%`;

function themeBlock(selector: string, name: ThemeName, colors: ThemeColors): string {
  const lines = [
    ...Object.entries(colors).map(([key, value]) => decl(`color-${kebab(key)}`, cssColor(value))),
    '',
    ...Object.entries(webElevation[name]).map(([level, shadow]) => decl(`elevation-${level}`, shadow)),
    '',
    ...Object.entries(scrims[name]).map(([key, gradient]) => decl(`scrim-${kebab(key)}`, gradient)),
  ];
  return `${selector} {\n${lines.join('\n')}\n}`;
}

function staticBlock(): string {
  const entries: [string, unknown][] = Object.entries(motion);
  const durations = entries.filter((entry): entry is [string, number] => typeof entry[1] === 'number');
  const easings = entries.filter((entry): entry is [string, number[]] => Array.isArray(entry[1]));
  const lines = [
    decl('font-display', fontStack(fontStacks.display)),
    decl('font-ui', fontStack(fontStacks.ui)),
    decl('font-stretch-condensed', `${condensedWidth}%`),
    '',
    ...Object.entries(type).map(([key, style]) => decl(`type-${kebab(key)}`, webFont(style).shorthand)),
    '',
    ...Object.entries(space).map(([key, value]) => decl(key === 'gutter' ? 'gutter' : `space-${key}`, px(value))),
    '',
    ...Object.entries(radius).map(([key, value]) => (key === 'cardRatio' ? decl('radius-card', percent(value)) : decl(`radius-${kebab(key)}`, px(value)))),
    '',
    ...Object.entries(size).map(([key, value]) => decl(`size-${kebab(key)}`, px(value))),
    '',
    ...durations.map(([key, ms]) => decl(`motion-${kebab(key)}`, `${ms}ms`)),
    ...easings.map(([key, curve]) => decl(kebab(key), `cubic-bezier(${curve.join(', ')})`)),
  ];
  return `:root {\n${lines.join('\n')}\n}`;
}

export function tokensCss(): string {
  return [
    `/* PodPal v2 design tokens as CSS custom properties.\n   ${BANNER}\n   Names map 1:1 to the native theme: --color-bg-canvas -> colors.bgCanvas */`,
    themeBlock(':root,\n[data-theme="night"]', 'night', nightColors),
    themeBlock('[data-theme="day"]', 'day', dayColors),
    staticBlock(),
    `@media (prefers-reduced-motion: reduce) {\n  :root { ${reducedMotion.map((key) => `--motion-${kebab(key)}: 0ms;`).join(' ')} }\n}`,
  ].join('\n\n') + '\n';
}

/** Radii that become rounded-* utilities. `full` already exists in Tailwind; `card` is a ratio. */
const TAILWIND_RADII = ['xs', 'sm', 'md', 'sheet'] as const;

export function tailwindCss(): string {
  const self = (name: string) => decl(name, `var(--${name})`);
  const theme = [
    ...Object.keys(nightColors).map((key) => self(`color-${kebab(key)}`)),
    '',
    self('font-display'),
    self('font-ui'),
    '',
    ...TAILWIND_RADII.map((key) => self(`radius-${key}`)),
    '',
    decl('spacing-gutter', 'var(--gutter)'),
    ...Object.keys(size).map((key) => decl(`spacing-${kebab(key)}`, `var(--size-${kebab(key)})`)),
    '',
    self('ease-standard'),
    self('ease-exit'),
  ];

  const utilities = Object.entries(type).map(([key, style]: [string, TextStyle]) => {
    const name = `type-${kebab(key)}`;
    const lines = [`  font: var(--${name});`];
    if (webFont(style).condensed) lines.push('  font-stretch: var(--font-stretch-condensed);');
    if (style.letterSpacing) lines.push(`  letter-spacing: ${style.letterSpacing}px;`);
    if (style.fontVariant) lines.push(`  font-variant-numeric: ${style.fontVariant.join(' ')};`);
    return `@utility ${name} {\n${lines.join('\n')}\n}`;
  });
  const elevations = Object.keys(webElevation.night).map((level) => `@utility elevation-${level} {\n  box-shadow: var(--elevation-${level});\n}`);
  const scrimUtilities = Object.keys(scrims.night).map((key) => `@utility scrim-${kebab(key)} {\n  background-image: var(--scrim-${kebab(key)});\n}`);

  return [
    `/* Maps tokens.css into the Tailwind v4 theme, so utilities are named after the tokens:\n   bg-bg-surface, text-text-primary, border-line-subtle, font-display, rounded-sheet, px-gutter, size-avatar-m.\n   Import after "tailwindcss" and tokens.css.\n   ${BANNER} */`,
    `@theme inline reference {\n${theme.join('\n')}\n}`,
    '/* One class per text style. */',
    ...utilities,
    '/* Elevation and the scrim over art. */',
    ...elevations,
    ...scrimUtilities,
  ].join('\n\n') + '\n';
}
