import { createHash } from 'node:crypto';
import { canonicalMatchString, generateMatchHash, type CreateMatchRequest } from '@podpal/core';
import { describe, expect, it } from 'vitest';
// expo-crypto's own JS: the web implementation of digestStringAsync and its enums
import ExpoCryptoWeb from 'expo-crypto-web';
import { CryptoDigestAlgorithm, CryptoEncoding } from 'expo-crypto-types';

import { HEX, SHA256, createDigestHasher } from '@/features/tracker/queue/digestHasher';

// Same fixture and pinned hash as packages/core/test/matchHash.test.ts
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
const PINNED = '08b250d87111f8f661f615a32a493cea62f4f62a31f868798e173d84024ecb61';

/** What the native modules do: UTF-8 bytes -> SHA-256 -> lowercase hex */
const nativeLikeDigest = async (algorithm: string, data: string, options: { encoding: string }) => {
  expect(algorithm).toBe('SHA-256');
  expect(options.encoding).toBe('hex');
  return createHash('sha256').update(data, 'utf8').digest('hex');
};

describe('expo-crypto hasher', () => {
  it('passes the enum values expo-crypto expects', () => {
    expect(CryptoDigestAlgorithm.SHA256).toBe(SHA256);
    expect(CryptoEncoding.HEX).toBe(HEX);
  });

  it("matches core's pinned hash through expo-crypto's digestStringAsync implementation", async () => {
    const hasher = createDigestHasher(
      ExpoCryptoWeb.digestStringAsync,
      CryptoDigestAlgorithm.SHA256,
      CryptoEncoding.HEX,
    );
    expect(await generateMatchHash(FIXED, hasher)).toBe(PINNED);
  });

  it('matches the native digest behaviour, including non-ASCII ids', async () => {
    const native = createDigestHasher(nativeLikeDigest, SHA256, HEX);
    const web = createDigestHasher(ExpoCryptoWeb.digestStringAsync, CryptoDigestAlgorithm.SHA256, CryptoEncoding.HEX);
    expect(await generateMatchHash(FIXED, native)).toBe(PINNED);

    const unicode = { ...FIXED, winner_player_id: 'jöse-🃏' };
    const expected = createHash('sha256').update(canonicalMatchString(unicode), 'utf8').digest('hex');
    expect(await generateMatchHash(unicode, native)).toBe(expected);
    expect(await generateMatchHash(unicode, web)).toBe(expected);
  });

  it('normalises an upper-case digest to lower case', async () => {
    const upper = createDigestHasher(async (a, d, o) => (await nativeLikeDigest(a, d, o)).toUpperCase(), SHA256, HEX);
    expect(await upper.sha256Hex(canonicalMatchString(FIXED))).toBe(PINNED);
  });
});
