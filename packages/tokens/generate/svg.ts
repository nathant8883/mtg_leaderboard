/**
 * Turns simple SVG markup (path, circle and rect, optionally inside <g>) into the
 * [tag, attributes] nodes that both react-dom and react-native-svg can draw.
 */
import type { IconNode } from '../src/icons';

const DRAWN = new Set(['path', 'circle', 'rect']);
const WRAPPERS = new Set(['svg', 'g']);
/** Presentation attributes a <g> hands down to its children. */
const INHERITED = new Set(['fill', 'fill-rule', 'stroke']);
const DROPPED = new Set(['id', 'xmlns']);

const camel = (name: string) => name.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());

function attributes(source: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [, name, double, single] of source.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
    out[name] = double ?? single;
  }
  return out;
}

function value(name: string, raw: string): string | number {
  if (name === 'd') return raw;
  return /^-?(\d+\.?\d*|\.\d+)$/.test(raw) ? Number(raw) : raw;
}

export function svgNodes(markup: string): IconNode[] {
  const nodes: IconNode[] = [];
  const groups: Record<string, string>[] = [];
  for (const [, closing, tag, source, selfClosing] of markup.matchAll(/<(\/?)([a-zA-Z][\w-]*)([^>]*?)(\/?)>/g)) {
    if (closing) {
      if (tag === 'g') groups.pop();
      continue;
    }
    const own = attributes(source);
    if (WRAPPERS.has(tag)) {
      if (tag === 'g' && !selfClosing) {
        groups.push(Object.fromEntries(Object.entries(own).filter(([name]) => INHERITED.has(name))));
      }
      continue;
    }
    if (!DRAWN.has(tag)) throw new Error(`Unsupported SVG element <${tag}>`);
    const merged: Record<string, string> = Object.assign({}, ...groups, own);
    const attrs: Record<string, string | number> = {};
    for (const [name, raw] of Object.entries(merged)) {
      if (DROPPED.has(name)) continue;
      attrs[camel(name)] = value(name, raw);
    }
    nodes.push([tag as IconNode[0], attrs]);
  }
  return nodes;
}

export function viewBox(markup: string): string {
  const match = markup.match(/<svg[^>]*\sviewBox\s*=\s*["']([^"']+)["']/);
  if (!match) throw new Error('SVG has no viewBox');
  return match[1];
}

/** One node as a line of TypeScript source. */
export function nodeSource([tag, attrs]: IconNode): string {
  const fields = Object.entries(attrs).map(([name, v]) => `${name}: ${typeof v === 'number' ? v : `'${v.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`}`);
  return `['${tag}', { ${fields.join(', ')} }]`;
}
