import { fontFiles } from '@podpal/tokens';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const at = (path: string) => fileURLToPath(new URL(`../${path}`, import.meta.url));
const families = Object.keys(fontFiles) as (keyof typeof fontFiles)[];

/** The name table of a TrueType file: nameID -> every string stored under it. */
function nameTable(file: Buffer): Map<number, Set<string>> {
  const tables = file.readUInt16BE(4);
  let start = -1;
  for (let i = 0; i < tables; i++) {
    const record = 12 + i * 16;
    if (file.toString('latin1', record, record + 4) === 'name') start = file.readUInt32BE(record + 8);
  }
  if (start < 0) throw new Error('no name table');
  const count = file.readUInt16BE(start + 2);
  const strings = start + file.readUInt16BE(start + 4);
  const names = new Map<number, Set<string>>();
  for (let i = 0; i < count; i++) {
    const record = start + 6 + i * 12;
    const platform = file.readUInt16BE(record);
    const id = file.readUInt16BE(record + 6);
    const bytes = file.subarray(strings + file.readUInt16BE(record + 10), strings + file.readUInt16BE(record + 10) + file.readUInt16BE(record + 8));
    // Windows and Unicode platforms store UTF-16BE, Macintosh one byte per character
    const text = platform === 1 ? bytes.toString('latin1') : Buffer.from(bytes).swap16().toString('utf16le');
    names.set(id, (names.get(id) ?? new Set()).add(text));
  }
  return names;
}

describe('font files', () => {
  it.each(families)('%s ships, named after itself inside', (family) => {
    expect(fontFiles[family]).toBe(`${family}.ttf`);
    const path = at(`assets/fonts/${fontFiles[family]}`);
    expect(existsSync(path)).toBe(true);
    const names = nameTable(readFileSync(path));
    // family, full and PostScript name: iOS resolves fontFamily against these, Android against the file name
    for (const id of [1, 4, 6]) expect([...(names.get(id) ?? [])]).toEqual([family]);
    // no typographic family to regroup the cuts under one name
    expect(names.has(16)).toBe(false);
    expect(names.has(17)).toBe(false);
  });

  it('are all embedded by the expo-font plugin', () => {
    const { expo } = JSON.parse(readFileSync(at('app.json'), 'utf8'));
    const plugin = expo.plugins.find((entry: unknown) => Array.isArray(entry) && entry[0] === 'expo-font');
    expect(plugin?.[1].fonts.slice().sort()).toEqual(families.map((family) => `./assets/fonts/${fontFiles[family]}`).sort());
  });

  it('are all loaded at runtime under their family name', () => {
    const source = readFileSync(at('src/theme/fonts.ts'), 'utf8');
    const loaded = [...source.matchAll(/'([\w-]+)': require\('@\/assets\/fonts\/([\w-]+\.ttf)'\)/g)].map(([, family, file]) => [family, file]);
    expect(loaded.sort()).toEqual(families.map((family) => [family, fontFiles[family]]).sort());
  });

  it('come with their licences', () => {
    for (const licence of ['OFL-Eczar.txt', 'OFL-Archivo.txt']) expect(readFileSync(at(`assets/fonts/${licence}`), 'utf8')).toContain('SIL Open Font License');
  });
});
