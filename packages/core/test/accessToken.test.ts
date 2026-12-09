import { describe, expect, it } from 'vitest';

import { accessTokenExpired } from '../src';

const NOW = Date.UTC(2026, 11, 9, 12);

function jwt(payload: object): string {
  const encode = (part: object) =>
    btoa(JSON.stringify(part)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode(payload)}.signature`;
}

describe('accessTokenExpired', () => {
  it('is false while the token has more than a minute left', () => {
    expect(accessTokenExpired(jwt({ sub: 'p1', exp: NOW / 1000 + 120 }), NOW)).toBe(false);
  });

  it('is true once the token has expired', () => {
    expect(accessTokenExpired(jwt({ sub: 'p1', exp: NOW / 1000 - 5 }), NOW)).toBe(true);
  });

  it('is true in the last minute, so a request never arrives just after it expires', () => {
    expect(accessTokenExpired(jwt({ sub: 'p1', exp: NOW / 1000 + 30 }), NOW)).toBe(true);
  });

  it('reads base64url payloads', () => {
    // A subject whose base64 needs the url-safe alphabet
    expect(accessTokenExpired(jwt({ sub: '>>>???', exp: NOW / 1000 - 5 }), NOW)).toBe(true);
  });

  it('leaves tokens it cannot read to the server', () => {
    expect(accessTokenExpired('not-a-jwt', NOW)).toBe(false);
    expect(accessTokenExpired(jwt({ sub: 'p1' }), NOW)).toBe(false);
  });
});
