import type { CreateMatchRequest } from '@podpal/core';
import { describe, expect, it } from 'vitest';

import { createQueueHttp, isDraftDeckId, onMatchCreated, type ClientResult } from '@/features/tracker/queue/queueHttp';

const ok = <T>(data: T, status = 200): Promise<ClientResult<T>> =>
  Promise.resolve({ data, response: { status, statusText: 'OK' } });
const notFound = (): Promise<ClientResult<never>> => Promise.resolve({ response: { status: 404, statusText: 'Not Found' } });

const MATCH: CreateMatchRequest = {
  player_deck_pairs: [
    { player_id: 'p1', deck_id: 'draft-p1' },
    { player_id: 'p2', deck_id: 'draft-p2' },
  ],
  winner_player_id: 'p1',
  winner_deck_id: 'draft-p1',
  match_date: '2026-10-20',
};

describe('queue http for event matches', () => {
  it("never looks up draft decks (they aren't in the deck collection)", async () => {
    const looked: string[] = [];
    const http = createQueueHttp({
      createMatch: () => ok({ id: 'm1' }),
      getPlayer: () => ok({}),
      getDeck: (id) => {
        looked.push(id);
        return notFound();
      },
    });
    expect(isDraftDeckId('draft-p1')).toBe(true);
    expect(isDraftDeckId('64f0c0ffee')).toBe(false);
    expect(await http.deckExists('draft-p1')).toBe(true);
    expect(await http.deckExists('64f0c0ffee')).toBe(false);
    expect(looked).toEqual(['64f0c0ffee']);
  });

  it('reports created matches to listeners, replaying ones from before subscribing', async () => {
    let next = 0;
    const http = createQueueHttp({
      createMatch: () => ok({ id: `srv-${++next}` }, 201),
      getPlayer: () => ok({}),
      getDeck: () => ok({}),
    });
    await http.createMatch(MATCH);

    const seen: string[] = [];
    const unsubscribe = onMatchCreated((created) => seen.push(`${created.id}:${created.match.winner_player_id}`));
    expect(seen).toContain('srv-1:p1');

    await http.createMatch({ ...MATCH, winner_player_id: 'p2', winner_deck_id: 'draft-p2' });
    expect(seen).toContain('srv-2:p2');

    unsubscribe();
    await http.createMatch(MATCH);
    expect(seen).not.toContain('srv-3:p1');
  });
});
