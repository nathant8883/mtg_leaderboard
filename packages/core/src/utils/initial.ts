/** Shown when a name has nothing to take an initial from */
export const NO_INITIAL = '?';

const ZWJ = 0x200d;

function inRange(cp: number, from: number, to: number): boolean {
  return cp >= from && cp <= to;
}

/** Spaces, punctuation and symbols a name can open with: "(Jess)", "@owen", "#1 Dad", "「太郎」" */
function isLeadIn(cp: number): boolean {
  return (
    cp <= 0x20 ||
    inRange(cp, 0x21, 0x2f) ||
    inRange(cp, 0x3a, 0x40) ||
    inRange(cp, 0x5b, 0x60) ||
    inRange(cp, 0x7b, 0xa9) ||
    inRange(cp, 0xab, 0xb4) ||
    inRange(cp, 0xb6, 0xb9) ||
    inRange(cp, 0xbb, 0xbf) ||
    cp === 0xd7 ||
    cp === 0xf7 ||
    inRange(cp, 0x2000, 0x206f) ||
    inRange(cp, 0x3000, 0x3003) ||
    inRange(cp, 0x3008, 0x3020) ||
    inRange(cp, 0xff01, 0xff0f) ||
    inRange(cp, 0xff1a, 0xff20) ||
    inRange(cp, 0xff3b, 0xff40) ||
    inRange(cp, 0xff5b, 0xff65) ||
    cp === 0xfeff
  );
}

/** Marks that ride on the character before them: accents, variation selectors, skin tones, keycaps, flag tags */
function isExtender(cp: number): boolean {
  return (
    inRange(cp, 0x0300, 0x036f) ||
    inRange(cp, 0x1ab0, 0x1aff) ||
    inRange(cp, 0x1dc0, 0x1dff) ||
    inRange(cp, 0x20d0, 0x20ff) ||
    inRange(cp, 0xfe00, 0xfe0f) ||
    inRange(cp, 0xfe20, 0xfe2f) ||
    inRange(cp, 0x1f3fb, 0x1f3ff) ||
    inRange(cp, 0xe0020, 0xe007f)
  );
}

function isRegionalIndicator(cp: number): boolean {
  return inRange(cp, 0x1f1e6, 0x1f1ff);
}

/** The whole character starting at `start`: an emoji with everything joined to it stays in one piece */
function clusterAt(points: string[], start: number): string {
  const cp = (i: number) => points[i]?.codePointAt(0) ?? -1;
  let end = start + 1;
  if (isRegionalIndicator(cp(start)) && isRegionalIndicator(cp(end))) end++;
  for (;;) {
    if (isExtender(cp(end))) end++;
    else if (cp(end) === ZWJ && end + 1 < points.length) end += 2;
    else break;
  }
  return points.slice(start, end).join('');
}

/**
 * The one character shown in an avatar ring when there is no photo: the first
 * letter of the name, upper case.
 *
 * - Leading spaces, brackets, quotes and other punctuation are skipped
 *   ("  jess" is J, "(Owen)" is O, "#1 Dad" is 1).
 * - Letters without case stay as written ("太郎" is 太, "محمد" is م).
 * - An emoji is kept whole, with its skin tone, flag pair or joined family.
 * - A name with nothing but punctuation gives its first character; an empty
 *   or missing name gives "?".
 */
export function initial(name: string | null | undefined): string {
  const points = Array.from((name ?? '').normalize('NFC').trim());
  if (points.length === 0) return NO_INITIAL;

  let start = points.findIndex((point) => !isLeadIn(point.codePointAt(0) ?? 0));
  if (start === -1) start = 0;

  const cluster = clusterAt(points, start);
  // Georgian has capitals in Unicode that nobody writes names with and few fonts carry
  if (inRange(cluster.codePointAt(0) ?? 0, 0x10d0, 0x10ff)) return cluster;
  const upper = cluster.toUpperCase();
  // "ß" upper-cases to "SS": keep the single character rather than grow to two
  return Array.from(upper).length === Array.from(cluster).length ? upper : cluster;
}
