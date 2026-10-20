/**
 * Push the live game to the event (PUT game-state) for the TV view, as web
 * does: debounced, except eliminations, which go out at once. Best effort:
 * failures are dropped and the next change sends the full state again.
 */
import { eventsUpdateGameState } from '@podpal/api-client';
import type { ActiveGameState, PlayerSlot } from '@podpal/core';
import { useCallback, useEffect, useRef } from 'react';

import { buildLiveGameState, eliminationCount, pushDelay } from '@/features/events/match/liveState';

export function useLiveGamePush(
  target: { eventId: string; round: number; podIndex: number } | null,
  players: PlayerSlot[] | undefined,
  gameState: ActiveGameState | undefined,
) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const eliminations = useRef(0);
  const eventId = target?.eventId;
  const round = target?.round;
  const podIndex = target?.podIndex;

  const cancel = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  }, []);

  useEffect(() => {
    if (!eventId || round === undefined || podIndex === undefined || !players || !gameState) return;
    const delay = pushDelay(eliminations.current, gameState);
    eliminations.current = eliminationCount(gameState);
    const body = buildLiveGameState(players, gameState);
    cancel();
    timer.current = setTimeout(() => {
      timer.current = null;
      eventsUpdateGameState({ path: { event_id: eventId, round_num: round, pod_index: podIndex }, body }).catch(() => {});
    }, delay);
  }, [eventId, round, podIndex, players, gameState, cancel]);

  useEffect(() => cancel, [cancel]);

  /** Drop a queued push (before completing, so a late one can't revive the table's live state) */
  return cancel;
}
