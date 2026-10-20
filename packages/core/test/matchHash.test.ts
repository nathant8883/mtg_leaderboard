import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { canonicalMatchString, generateMatchHash, matchesAreEqual, type CreateMatchRequest } from '../src';
import { matchRequest, nodeHasher } from './fakes';

/**
 * Verbatim copy of the previous web implementation (apps/web/src/utils/matchHash.ts
 * before extraction), run against Node's Web Crypto. Hashes already stored in
 * users' IndexedDB queues were produced by this.
 */
async function legacyGenerateMatchHash(matchData: CreateMatchRequest): Promise<string> {
  const sortedPairs = [...matchData.player_deck_pairs].sort((a, b) =>
    a.player_id.localeCompare(b.player_id)
  );
  const canonical = JSON.stringify({
    pairs: sortedPairs,
    winner_player_id: matchData.winner_player_id,
    winner_deck_id: matchData.winner_deck_id,
    match_date: matchData.match_date,
  });
  const encoder = new TextEncoder();
  const data = encoder.encode(canonical);
  const hashBuffer = await globalThis.crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

const FIXED: CreateMatchRequest = {
  player_deck_pairs: [
    { player_id: '665f1c2b9e4a0d0012345679', deck_id: '665f1c2b9e4a0d00abcdef02' },
    { player_id: '665f1c2b9e4a0d0012345678', deck_id: '665f1c2b9e4a0d00abcdef01', borrowed_from_player_id: '665f1c2b9e4a0d0012345670' },
    { player_id: '665f1c2b9e4a0d001234567a', deck_id: '665f1c2b9e4a0d00abcdef03' },
  ],
  winner_player_id: '665f1c2b9e4a0d0012345678',
  winner_deck_id: '665f1c2b9e4a0d00abcdef01',
  match_date: '2026-10-20',
  duration_seconds: 2712,
  first_player_position: 2,
  elimination_orders: { '665f1c2b9e4a0d0012345678': 1 },
};

describe('generateMatchHash', () => {
  it('is byte-identical to the legacy web implementation', async () => {
    const legacy = await legacyGenerateMatchHash(FIXED);
    const fromNodeCrypto = createHash('sha256').update(canonicalMatchString(FIXED), 'utf8').digest('hex');
    const current = await generateMatchHash(FIXED, nodeHasher);

    expect(current).toBe(legacy);
    expect(current).toBe(fromNodeCrypto);
    // Pinned so a change to either implementation can't slip through together
    expect(current).toBe('08b250d87111f8f661f615a32a493cea62f4f62a31f868798e173d84024ecb61');
  });

  it('matches the legacy implementation for non-ASCII ids too', async () => {
    const unicode = matchRequest({ match_date: '2026-10-20', winner_player_id: 'jöse-🃏' });
    expect(await generateMatchHash(unicode, nodeHasher)).toBe(await legacyGenerateMatchHash(unicode));
  });

  it('pins the canonical string shape', () => {
    expect(canonicalMatchString(matchRequest())).toBe(
      '{"pairs":[{"player_id":"p1","deck_id":"d1"},{"player_id":"p2","deck_id":"d2"},{"player_id":"p3","deck_id":"d3"}],' +
        '"winner_player_id":"p1","winner_deck_id":"d1","match_date":"2026-10-20"}'
    );
  });

  it('ignores pair order, duration and elimination data', async () => {
    const a = matchRequest();
    const b = matchRequest({
      player_deck_pairs: [...a.player_deck_pairs].reverse(),
      duration_seconds: 99,
      elimination_orders: { p1: 1 },
    });
    expect(await matchesAreEqual(a, b, nodeHasher)).toBe(true);
    expect(await matchesAreEqual(a, matchRequest({ match_date: '2026-10-21' }), nodeHasher)).toBe(false);
  });
});
