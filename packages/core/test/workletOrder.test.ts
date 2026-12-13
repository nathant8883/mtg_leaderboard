import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * On the phones a worklet takes the functions and values it uses when it is defined, so in a file of
 * worklets each one must come after everything it uses from that file. One defined below its user is
 * undefined on the UI thread, and the app crashes as the worklet runs (the 3.0.23 launch intro did).
 */
const FILES = ['src/motion/wizardIntro.ts', 'src/motion/easing.ts'];

function topLevel(source: string) {
  const lines = source.split('\n');
  const declared = new Map<string, number>();
  const bodies: { name: string; line: number; body: string }[] = [];
  lines.forEach((text, line) => {
    const m = /^(?:export )?(?:function ([A-Za-z_$][\w$]*)|const ([A-Za-z_$][\w$]*)\b)/.exec(text);
    if (!m) return;
    const name = (m[1] ?? m[2]) as string;
    declared.set(name, line);
    // A top-level declaration's body runs to the next line that closes at column 0
    let end = line;
    while (end < lines.length - 1 && !/^(\}|\};|\} as const;)$/.test(lines[end]) && !(end === line && /;\s*$/.test(text))) end += 1;
    const body = lines.slice(line, end + 1).join('\n');
    if (body.includes("'worklet'")) bodies.push({ name, line, body });
  });
  return { declared, bodies };
}

describe('worklets in core', () => {
  for (const file of FILES) {
    it(`${file}: every worklet comes after everything of the file's it uses`, () => {
      const { declared, bodies } = topLevel(readFileSync(join(__dirname, '..', file), 'utf8'));
      expect(bodies.length).toBeGreaterThan(0);
      const late: string[] = [];
      for (const { name, line, body } of bodies) {
        for (const [used, at] of declared) {
          if (used === name || at < line) continue;
          if (new RegExp(`\\b${used.replace('$', '\\$')}\\b`).test(body)) late.push(`${name} uses ${used}, defined below it`);
        }
      }
      expect(late).toEqual([]);
    });
  }
});
