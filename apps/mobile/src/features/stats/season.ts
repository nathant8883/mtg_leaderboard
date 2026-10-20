/**
 * Shared season selection, the mobile counterpart of web's SeasonContext.
 *
 * The selection lives in memory (a tiny external store), so every screen sees
 * the same season and each app launch starts on the current season, like
 * web's sessionStorage. The season list itself comes from React Query, so it
 * refetches on pod switch along with everything else.
 */
import type { SeasonListEntry } from '@podpal/api-client';
import { seasonsListAllSeasonsOptions } from '@podpal/api-client/query';
import { useQuery } from '@tanstack/react-query';
import { useCallback, useSyncExternalStore } from 'react';

/** What stats are scoped to: 'current', 'all', or a season number (0 = Founder's Season) */
export type SeasonSelection = 'current' | 'all' | number;

let selection: SeasonSelection = 'current';
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSelection() {
  return selection;
}

function setSelection(value: SeasonSelection) {
  if (value === selection) return;
  selection = value;
  listeners.forEach((listener) => listener());
}

export interface SeasonState {
  /** Seasons that have started, newest first */
  seasons: SeasonListEntry[];
  currentSeason: SeasonListEntry | null;
  selected: SeasonSelection;
  setSelected: (value: SeasonSelection) => void;
  /** The season for the selection (null for all time or preseason) */
  selectedSeason: SeasonListEntry | null;
  /** The `?season=` value every season-aware endpoint takes */
  seasonParam: string;
  isLoading: boolean;
}

export function useSeason(): SeasonState {
  const stored = useSyncExternalStore(subscribe, getSelection, getSelection);
  const list = useQuery(seasonsListAllSeasonsOptions());
  const seasons = list.data?.seasons ?? [];
  const currentSeason = list.data?.current ?? null;

  // A stored season number that this pod doesn't have falls back to current
  const selected: SeasonSelection =
    typeof stored === 'number' && list.isSuccess && !seasons.some((s) => s.number === stored) ? 'current' : stored;

  const currentNumber = currentSeason?.number;
  const setSelected = useCallback(
    (value: SeasonSelection) => {
      // Picking the current season by number is the same as "current"
      setSelection(typeof value === 'number' && value === currentNumber ? 'current' : value);
    },
    [currentNumber],
  );

  const selectedSeason =
    selected === 'all'
      ? null
      : selected === 'current'
        ? currentSeason
        : (seasons.find((s) => s.number === selected) ?? null);

  return {
    seasons,
    currentSeason,
    selected,
    setSelected,
    selectedSeason,
    seasonParam: String(selected),
    isLoading: list.isPending,
  };
}
