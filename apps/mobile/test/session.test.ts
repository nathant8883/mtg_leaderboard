import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const store = new Map<string, string>();
vi.mock('expo-secure-store', () => ({
  getItemAsync: async (key: string) => store.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => void store.set(key, value),
  deleteItemAsync: async (key: string) => void store.delete(key),
}));
vi.mock('@/lib/config', () => ({ API_URL: 'https://api.test' }));

const { getAccessToken, loadSession } = await import('@/lib/auth/session');

function jwt(expiresInSeconds: number): string {
  const payload = btoa(JSON.stringify({ sub: 'p1', exp: Math.floor(Date.now() / 1000) + expiresInSeconds }));
  return `header.${payload.replace(/=+$/, '')}.signature`;
}

describe('getAccessToken', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    store.clear();
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('sends a live token as it is', async () => {
    const live = jwt(3600);
    store.set('podpal.access_token', live).set('podpal.refresh_token', 'r1');
    await loadSession();
    expect(await getAccessToken()).toBe(live);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('renews an expired token before the request goes out', async () => {
    const fresh = jwt(3600);
    store.set('podpal.access_token', jwt(-60)).set('podpal.refresh_token', 'r1');
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ access_token: fresh, refresh_token: 'r2' })));
    await loadSession();
    expect(await getAccessToken()).toBe(fresh);
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(store.get('podpal.refresh_token')).toBe('r2');
  });

  it('keeps the old token when the renewal cannot reach the server', async () => {
    const stale = jwt(-60);
    store.set('podpal.access_token', stale).set('podpal.refresh_token', 'r1');
    fetchMock.mockRejectedValue(new TypeError('Network request failed'));
    await loadSession();
    expect(await getAccessToken()).toBe(stale);
    expect(store.get('podpal.refresh_token')).toBe('r1');
  });

  it('is signed out when the server ends the session', async () => {
    store.set('podpal.access_token', jwt(-60)).set('podpal.refresh_token', 'r1');
    fetchMock.mockResolvedValue(new Response('', { status: 401 }));
    await loadSession();
    expect(await getAccessToken()).toBeNull();
  });
});
