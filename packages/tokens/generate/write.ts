/** `npm run generate`: writes src/mana.ts, tokens.css, tailwind.css and the backend's tokens.json. */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { BACKEND_TOKENS, backendTokens } from './backend';
import { MANA_LETTERS, manaFileName, manaModule } from './mana';

const root = new URL('../', import.meta.url);
const at = (path: string) => fileURLToPath(new URL(path, root));

const svgs = Object.fromEntries(MANA_LETTERS.map((letter) => [letter, readFileSync(at(`assets/mana/${manaFileName(letter)}`), 'utf8')]));
writeFileSync(at('src/mana.ts'), manaModule(svgs));

// css.ts reads the tokens index, which re-exports src/mana.ts: load it once that file exists
const { tailwindCss, tokensCss } = await import('./css');
writeFileSync(at('tokens.css'), tokensCss());
writeFileSync(at('tailwind.css'), tailwindCss());
writeFileSync(at(BACKEND_TOKENS), backendTokens());
