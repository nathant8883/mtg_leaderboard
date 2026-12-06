const HAS_ZONE = /[zZ]$|[+-]\d\d:?\d\d$/;

/**
 * A date from the decklist routes (`linked_at`, `last_checked_at`,
 * `created_at`, ...). They are UTC written without a zone marker, which
 * `new Date()` would read as local time. Null when there is no date or it
 * can't be read.
 */
export function parseDecklistDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  // Python writes microseconds; keep the three digits every engine reads
  let text = value.trim().replace(/(\.\d{3})\d+/, '$1');
  // A bare day is already read as UTC
  if (text.includes('T') && !HAS_ZONE.test(text)) text += 'Z';
  const date = new Date(text);
  return Number.isNaN(date.getTime()) ? null : date;
}
