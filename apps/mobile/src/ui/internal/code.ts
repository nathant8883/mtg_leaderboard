/**
 * What a row of code boxes holds after the hidden field under them changes: capitals and digits
 * only, at most `length`. The field's caret stays at the end, so typing adds to what was there
 * and backspace takes the last character off. A whole code pasted over a code already there
 * replaces it, wherever it came in.
 */
export function codeInputChange(previous: string, typed: string, length: number): string {
  const clean = typed.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (clean.length <= length) return clean;
  const added = clean.startsWith(previous) ? clean.slice(previous.length) : clean;
  return (added.length >= length ? added : clean).slice(0, length);
}

/** The box the next character goes in: the one after the last filled, or the last when all are. */
export function codeCursor(value: string, length: number): number {
  return Math.max(0, Math.min(value.length, length - 1));
}
