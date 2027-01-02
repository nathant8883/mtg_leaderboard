/**
 * A QR code as an SVG path, for the join link. Byte mode at error correction L, in the smallest
 * version that fits: the fewest modules, so each is as big as it can be from across a table.
 * ISO/IEC 18004; versions 1 to 10 (up to 271 bytes), far more than a link needs.
 */

/** By version, from 1: codewords in all, blocks, and error-correction codewords in each block. */
const VERSIONS = [
  [26, 1, 7],
  [44, 1, 10],
  [70, 1, 15],
  [100, 1, 20],
  [134, 1, 26],
  [172, 2, 18],
  [196, 2, 20],
  [242, 2, 24],
  [292, 2, 30],
  [346, 4, 18],
] as const;
const ALIGNMENT = [[], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]] as const;

/** Clear modules on every side: scanners need them. */
export const QR_MARGIN = 4;

const MASKS: readonly ((x: number, y: number) => boolean)[] = [
  (x, y) => (x + y) % 2 === 0,
  (_x, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

function utf8(text: string): number[] {
  return (encodeURIComponent(text).match(/%..|./g) ?? []).map((part) => (part.length === 3 ? parseInt(part.slice(1), 16) : part.charCodeAt(0)));
}

/** Multiplies in GF(2^8) with the polynomial 0x11d. */
function times(a: number, b: number): number {
  let out = 0;
  for (let i = 7; i >= 0; i--) out = (out << 1) ^ ((out >>> 7) * 0x11d) ^ (((b >>> i) & 1) * a);
  return out;
}

function divisor(degree: number): number[] {
  const out = [...Array<number>(degree - 1).fill(0), 1];
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < degree; j++) out[j] = times(out[j]!, root) ^ (out[j + 1] ?? 0);
    root = times(root, 2);
  }
  return out;
}

function remainder(data: readonly number[], by: readonly number[]): number[] {
  const out = by.map(() => 0);
  for (const byte of data) {
    const factor = byte ^ out.shift()!;
    out.push(0);
    by.forEach((c, i) => (out[i]! ^= times(c, factor)));
  }
  return out;
}

/** Every codeword in the order it is drawn: the data with its error correction, blocks interleaved. */
function codewords(bytes: readonly number[], version: number): number[] {
  const [total, blocks, ecc] = VERSIONS[version - 1]!;
  const room = total - blocks * ecc;
  const bits: number[] = [];
  const push = (value: number, length: number) => {
    for (let i = length - 1; i >= 0; i--) bits.push((value >>> i) & 1);
  };
  push(4, 4); // byte mode
  push(bytes.length, version < 10 ? 8 : 16);
  for (const byte of bytes) push(byte, 8);
  push(0, Math.min(4, room * 8 - bits.length));
  while (bits.length % 8) bits.push(0);
  const data: number[] = [];
  for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  for (let pad = 0xec; data.length < room; pad ^= 0xec ^ 0x11) data.push(pad);

  const by = divisor(ecc);
  const short = Math.floor(room / blocks);
  const longer = room % blocks; // the last this many blocks hold one codeword more
  const parts: { data: number[]; ecc: number[] }[] = [];
  for (let i = 0, at = 0; i < blocks; i++) {
    const length = short + (i >= blocks - longer ? 1 : 0);
    const part = data.slice(at, at + length);
    at += length;
    parts.push({ data: part, ecc: remainder(part, by) });
  }
  const out: number[] = [];
  for (let i = 0; i <= short; i++) for (const part of parts) if (i < part.data.length) out.push(part.data[i]!);
  for (let i = 0; i < ecc; i++) for (const part of parts) out.push(part.ecc[i]!);
  return out;
}

/** How hard a pattern is to read (ISO 18004, 7.8.3): the mask with the least is used. */
function penalty(dark: readonly boolean[][]): number {
  const size = dark.length;
  let score = 0;
  const FINDER = [true, false, true, true, true, false, true];
  const line = (at: (i: number) => boolean) => {
    let run = 0;
    for (let i = 0; i < size; i++) {
      run = i > 0 && at(i) === at(i - 1) ? run + 1 : 1;
      if (run === 5) score += 3;
      else if (run > 5) score += 1;
    }
    for (let i = 0; i + 7 <= size; i++) {
      if (!FINDER.every((want, k) => at(i + k) === want)) continue;
      const clear = (from: number, to: number) => {
        for (let k = from; k < to; k++) if (k >= 0 && k < size && at(k)) return false;
        return true;
      };
      if (clear(i - 4, i)) score += 40;
      if (clear(i + 7, i + 11)) score += 40;
    }
  };
  let count = 0;
  for (let i = 0; i < size; i++) {
    line((k) => dark[i]![k]!);
    line((k) => dark[k]![i]!);
    for (let k = 0; k < size; k++) {
      const on = dark[i]![k]!;
      if (on) count += 1;
      if (i && k && on === dark[i - 1]![k] && on === dark[i]![k - 1] && on === dark[i - 1]![k - 1]) score += 3;
    }
  }
  return score + Math.floor(Math.abs((count * 100) / (size * size) - 50) / 5) * 10;
}

/** The code's modules, row by row, true for dark. Without the margin. */
export function qrModules(text: string): boolean[][] {
  const bytes = utf8(text);
  const found = VERSIONS.findIndex(([total, blocks, ecc], i) => bytes.length + (i < 9 ? 2 : 3) <= total - blocks * ecc);
  if (found < 0) throw new RangeError('Too long for a QR code');
  const version = found + 1;
  const size = 17 + version * 4;

  const dark = Array.from({ length: size }, () => Array<boolean>(size).fill(false));
  const fixed = Array.from({ length: size }, () => Array<boolean>(size).fill(false));
  const put = (x: number, y: number, on: boolean) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    dark[y]![x] = on;
    fixed[y]![x] = true;
  };

  // Timing, the three corners, alignment
  for (let i = 0; i < size; i++) {
    put(6, i, i % 2 === 0);
    put(i, 6, i % 2 === 0);
  }
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]] as const) {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const ring = Math.max(Math.abs(dx), Math.abs(dy));
        put(cx + dx, cy + dy, ring !== 2 && ring !== 4);
      }
    }
  }
  const centres = ALIGNMENT[version - 1]!;
  const last = centres.length - 1;
  centres.forEach((cx, i) =>
    centres.forEach((cy, j) => {
      if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) return;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) put(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }),
  );

  const format = (mask: number) => {
    const data = (1 << 3) | mask; // L
    let rem = data;
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    const bits = ((data << 10) | rem) ^ 0x5412;
    const bit = (i: number) => ((bits >>> i) & 1) === 1;
    for (let i = 0; i <= 5; i++) put(8, i, bit(i));
    put(8, 7, bit(6));
    put(8, 8, bit(7));
    put(7, 8, bit(8));
    for (let i = 9; i < 15; i++) put(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) put(size - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) put(8, size - 15 + i, bit(i));
    put(8, size - 8, true);
  };
  format(0);
  if (version >= 7) {
    let rem = version;
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
    const bits = (version << 12) | rem;
    for (let i = 0; i < 18; i++) {
      const on = ((bits >>> i) & 1) === 1;
      const a = size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      put(a, b, on);
      put(b, a, on);
    }
  }

  // The data, in pairs of columns from the right, up and down by turns
  const words = codewords(bytes, version);
  let at = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < size; step++) {
      for (const x of [right, right - 1]) {
        const y = ((right + 1) & 2) === 0 ? size - 1 - step : step;
        if (fixed[y]![x] || at >= words.length * 8) continue;
        dark[y]![x] = ((words[at >>> 3]! >>> (7 - (at & 7))) & 1) === 1;
        at += 1;
      }
    }
  }

  const masked = (mask: number) => {
    format(mask);
    return dark.map((row, y) => row.map((on, x) => (fixed[y]![x] ? on : on !== MASKS[mask]!(x, y))));
  };
  let best = masked(0);
  let least = penalty(best);
  for (let mask = 1; mask < 8; mask++) {
    const tried = masked(mask);
    const score = penalty(tried);
    if (score < least) {
      best = tried;
      least = score;
    }
  }
  return best;
}

export interface QrPath {
  /** The side of the viewBox, the margin in it: `0 0 side side`. */
  side: number;
  /** The dark modules, to fill. */
  d: string;
}

/** The code as one path, a module to a unit, its margin around it. */
export function qrPath(text: string): QrPath {
  const modules = qrModules(text);
  let d = '';
  modules.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (!row[x]) continue;
      let end = x;
      while (row[end + 1]) end += 1;
      const width = end - x + 1;
      d += `M${x + QR_MARGIN} ${y + QR_MARGIN}h${width}v1h-${width}z`;
      x = end;
    }
  });
  return { side: modules.length + QR_MARGIN * 2, d };
}
