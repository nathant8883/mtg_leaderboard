import type { Hasher } from '@podpal/core';

/** SHA-256 via Web Crypto (UTF-8 bytes in, lowercase hex out) */
export const webCryptoHasher: Hasher = {
  async sha256Hex(input: string): Promise<string> {
    const data = new TextEncoder().encode(input);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  },
};
