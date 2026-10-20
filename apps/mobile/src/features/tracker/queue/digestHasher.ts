/**
 * Core's Hasher (SHA-256 of the string's UTF-8 bytes, lowercase hex) on top of
 * expo-crypto's digestStringAsync. Native iOS encodes with `.utf8` and formats
 * bytes as `%02x`; Android uses `toByteArray()` (UTF-8) and zero-padded hex.
 */
import type { Hasher } from '@podpal/core';

/** expo-crypto's CryptoDigestAlgorithm.SHA256 and CryptoEncoding.HEX values */
export const SHA256 = 'SHA-256';
export const HEX = 'hex';

export type DigestStringAsync<A extends string = string, E extends string = string> = (
  algorithm: A,
  data: string,
  options: { encoding: E },
) => Promise<string>;

export function createDigestHasher<A extends string, E extends string>(
  digestStringAsync: DigestStringAsync<A, E>,
  algorithm: A,
  encoding: E,
): Hasher {
  return {
    async sha256Hex(input) {
      return (await digestStringAsync(algorithm, input, { encoding })).toLowerCase();
    },
  };
}
