import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { BACKEND_TOKENS, backendTokens } from '../generate/backend';
import { cssColor, kebab, tailwindCss, tokensCss, webFont } from '../generate/css';
import { MANA_LETTERS, manaFileName, manaModule } from '../generate/mana';
import { svgNodes } from '../generate/svg';
import { dayColors, nightColors, type } from '../src';

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const STALE = 'is out of date: run `npm run generate -w @podpal/tokens` and commit the result';

describe('checked-in generated files', () => {
  it('tokens.css matches the tokens', () => {
    expect(read('tokens.css'), `tokens.css ${STALE}`).toBe(tokensCss());
  });

  it('tailwind.css matches the tokens', () => {
    expect(read('tailwind.css'), `tailwind.css ${STALE}`).toBe(tailwindCss());
  });

  it("the backend's tokens.json matches the tokens", () => {
    expect(read(BACKEND_TOKENS), `${BACKEND_TOKENS} ${STALE}`).toBe(backendTokens());
  });

  it('src/mana.ts matches assets/mana', () => {
    const svgs = Object.fromEntries(MANA_LETTERS.map((letter) => [letter, read(`assets/mana/${manaFileName(letter)}`)]));
    expect(read('src/mana.ts'), `src/mana.ts ${STALE}`).toBe(manaModule(svgs));
  });
});

describe('tokens.css', () => {
  const css = tokensCss();
  const block = (selector: string) => {
    const start = css.indexOf(`${selector} {`);
    return css.slice(start, css.indexOf('\n}', start));
  };

  it('carries every colour for night and day', () => {
    const night = block(':root,\n[data-theme="night"]');
    const day = block('[data-theme="day"]');
    for (const [key, value] of Object.entries(nightColors)) expect(night).toContain(`--color-${kebab(key)}: ${cssColor(value)};`);
    for (const [key, value] of Object.entries(dayColors)) expect(day).toContain(`--color-${kebab(key)}: ${cssColor(value)};`);
  });

  it('carries elevation, scrim, fonts, type, spacing, radii, sizes and motion', () => {
    for (const name of [
      '--elevation-0', '--elevation-3', '--scrim-art', '--font-display', '--font-ui', '--type-display-xl', '--type-caption',
      '--type-stat-s', '--space-1', '--space-12', '--gutter', '--radius-xs', '--radius-card', '--radius-full', '--size-touch',
      '--size-avatar-l', '--motion-tap', '--motion-slow', '--ease-standard', '--ease-exit',
    ]) {
      expect(css).toContain(`${name}:`);
    }
  });

  it('zeroes the long durations under reduced motion', () => {
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\n {2}:root \{ --motion-quick: 0ms; --motion-base: 0ms; --motion-slow: 0ms; \}\n\}/);
  });

  it('does not import fonts', () => {
    expect(css).not.toContain('@import');
  });
});

describe('tailwind.css', () => {
  const css = tailwindCss();

  it('maps every colour into the theme under its token name', () => {
    for (const key of Object.keys(nightColors)) expect(css).toContain(`--color-${kebab(key)}: var(--color-${kebab(key)});`);
  });

  it('has one utility per text style', () => {
    for (const key of Object.keys(type)) expect(css).toContain(`@utility type-${kebab(key)} {`);
  });
});

describe('helpers', () => {
  it('kebab-cases token names', () => {
    expect(kebab('bgCanvas')).toBe('bg-canvas');
    expect(kebab('manaW')).toBe('mana-w');
    expect(kebab('actionPrimaryBg')).toBe('action-primary-bg');
  });

  it('normalises colours', () => {
    expect(cssColor('#EF8A73')).toBe('#ef8a73');
    expect(cssColor('rgba(8, 9, 10,0.72)')).toBe('rgba(8, 9, 10, 0.72)');
  });

  it('turns a native text style into a CSS font shorthand', () => {
    expect(webFont(type.displayS).shorthand).toBe('600 19px/24px var(--font-display)');
    expect(webFont(type.label).shorthand).toBe('500 13px/16px var(--font-ui)');
    expect(webFont(type.statS)).toMatchObject({ condensed: true, shorthand: '600 15px/18px var(--font-ui)' });
  });

  it('reads SVG markup into nodes, handing group attributes down', () => {
    expect(svgNodes(`<svg viewBox='0 0 10 10'><g fill="none" fill-rule="evenodd"><circle fill="#fff" cx="5" cy="5" r=".5"/><path id="x" d="M0 0h1"/></g></svg>`)).toEqual([
      ['circle', { fill: '#fff', fillRule: 'evenodd', cx: 5, cy: 5, r: 0.5 }],
      ['path', { fill: 'none', fillRule: 'evenodd', d: 'M0 0h1' }],
    ]);
    expect(() => svgNodes('<text>1</text>')).toThrow('Unsupported SVG element <text>');
  });
});
