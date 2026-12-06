/** Builds src/mana.ts from the mana symbol SVGs in assets/mana. */
import { nodeSource, svgNodes, viewBox } from './svg';

export const MANA_LETTERS = ['W', 'U', 'B', 'R', 'G', 'C'] as const;

export const manaFileName = (letter: string) => `mana-${letter}.svg`;

/** `svgs` maps each mana letter to the markup of its file. */
export function manaModule(svgs: Record<string, string>): string {
  const boxes = new Set(MANA_LETTERS.map((letter) => viewBox(svgs[letter])));
  if (boxes.size !== 1) throw new Error(`Mana symbols must share one viewBox, found ${[...boxes].join(' and ')}`);

  const symbols = MANA_LETTERS.map((letter) => {
    const nodes = svgNodes(svgs[letter]);
    return `  ${letter}: [\n${nodes.map((node) => `    ${nodeSource(node)},`).join('\n')}\n  ],`;
  });
  const files = MANA_LETTERS.map((letter) => `  ${letter}: 'assets/mana/${manaFileName(letter)}',`);

  return `/**
 * Mana symbols (Scryfall's, from docs/design/v2/art) for colour identity.
 * Generated from assets/mana/*.svg by \`npm run generate -w @podpal/tokens\`: do not edit.
 */
import type { IconNode } from './icons';

export type ManaLetter = ${MANA_LETTERS.map((letter) => `'${letter}'`).join(' | ')};

export const manaViewBox = '${[...boxes][0]}';

/** Each symbol as [element, attributes] nodes, drawn like the icons but with their own fills. */
export const manaSymbols: Record<ManaLetter, IconNode[]> = {
${symbols.join('\n')}
};

/** The source files, relative to the package root: import '@podpal/tokens/assets/mana/mana-W.svg'. */
export const manaFiles: Record<ManaLetter, string> = {
${files.join('\n')}
};
`;
}
