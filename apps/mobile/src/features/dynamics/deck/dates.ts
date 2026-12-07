import { parseDecklistDate } from '@podpal/core';

/** "Dec 5, 2026" for a date from the decklist routes; empty when there is none. */
export function formatListDate(value?: string | null): string {
  const date = parseDecklistDate(value);
  return date ? date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '';
}
