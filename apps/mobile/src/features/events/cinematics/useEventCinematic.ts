/**
 * Plays the right cinematic when the dashboard shows an event that moved on
 * since this device last saw it, and remembers what it saw.
 */
import type { EventResponse } from '@podpal/api-client';
import Storage from 'expo-sqlite/kv-store';
import { useCallback, useEffect, useState } from 'react';

import { pickCinematic, seenState, type CinematicKind, type SeenEventState } from '@/features/events/cinematicLogic';

const keyFor = (eventId: string) => `events.seen.${eventId}`;

async function loadSeen(eventId: string): Promise<SeenEventState | null> {
  try {
    const raw = await Storage.getItemAsync(keyFor(eventId));
    return raw ? (JSON.parse(raw) as SeenEventState) : null;
  } catch {
    return null;
  }
}

function saveSeen(event: EventResponse): void {
  Storage.setItemAsync(keyFor(event.id), JSON.stringify(seenState(event))).catch(() => {});
}

export function useEventCinematic(event: EventResponse | undefined) {
  const [playing, setPlaying] = useState<CinematicKind | null>(null);
  const status = event?.status;
  const round = event?.current_round;

  useEffect(() => {
    if (!event) return;
    let cancelled = false;
    void loadSeen(event.id).then((seen) => {
      if (cancelled) return;
      const kind = pickCinematic(seen, event);
      saveSeen(event);
      if (kind) setPlaying((current) => current ?? kind);
    });
    return () => {
      cancelled = true;
    };
    // Only status and round changes matter, not every poll of the same state
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [event?.id, status, round]);

  /** Play one now (the organizer's shuffle on Start); marks the new state seen so it isn't replayed */
  const play = useCallback((kind: CinematicKind, next: EventResponse) => {
    saveSeen(next);
    setPlaying(kind);
  }, []);

  const stop = useCallback(() => setPlaying(null), []);

  return { playing, play, stop };
}
