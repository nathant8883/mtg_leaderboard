/**
 * Token storage and refresh. Tokens live in the OS keychain/keystore via
 * SecureStore; the access token is also cached in memory for every request.
 */
import { accessTokenExpired } from '@podpal/core';
import * as SecureStore from 'expo-secure-store';

import { API_URL } from '@/lib/config';

const ACCESS_KEY = 'podpal.access_token';
const REFRESH_KEY = 'podpal.refresh_token';

export interface TokenPair {
  access_token: string;
  refresh_token: string;
}

let accessToken: string | null = null;
let refreshInFlight: Promise<string | null> | null = null;
const signedOutListeners = new Set<() => void>();

export async function loadSession(): Promise<boolean> {
  accessToken = await SecureStore.getItemAsync(ACCESS_KEY);
  return (await SecureStore.getItemAsync(REFRESH_KEY)) !== null;
}

/** The token for a request, renewed first when it has expired (offline, the old one goes) */
export async function getAccessToken(): Promise<string | null> {
  if (accessToken && accessTokenExpired(accessToken)) {
    try {
      return await refreshAccessToken();
    } catch {
      // No connection: the request goes with what we have
    }
  }
  return accessToken;
}

export async function saveTokens(tokens: TokenPair): Promise<void> {
  accessToken = tokens.access_token;
  await SecureStore.setItemAsync(ACCESS_KEY, tokens.access_token);
  await SecureStore.setItemAsync(REFRESH_KEY, tokens.refresh_token);
}

export async function clearTokens(): Promise<void> {
  accessToken = null;
  await SecureStore.deleteItemAsync(ACCESS_KEY);
  await SecureStore.deleteItemAsync(REFRESH_KEY);
}

export async function getRefreshToken(): Promise<string | null> {
  return SecureStore.getItemAsync(REFRESH_KEY);
}

/** Notified when the server rejects the refresh token (session revoked or expired) */
export function onSignedOut(listener: () => void): () => void {
  signedOutListeners.add(listener);
  return () => signedOutListeners.delete(listener);
}

/**
 * Exchange the refresh token for a new pair. Concurrent callers share one
 * request because the refresh token rotates on use. Resolves null when the
 * session is gone; rejects on network errors so offline use keeps the session.
 */
export function refreshAccessToken(): Promise<string | null> {
  if (refreshInFlight) return refreshInFlight;

  refreshInFlight = (async () => {
    try {
      const refreshToken = await getRefreshToken();
      if (!refreshToken) return null;

      // Plain fetch: the API client's own 401 handling would recurse into here
      const response = await fetch(`${API_URL}/api/v1/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: refreshToken }),
      });
      if (response.status === 401) {
        await clearTokens();
        signedOutListeners.forEach((listener) => listener());
        return null;
      }
      if (!response.ok) {
        throw new Error(`Refresh failed: ${response.status}`);
      }
      const tokens: TokenPair = await response.json();
      await saveTokens(tokens);
      return tokens.access_token;
    } finally {
      refreshInFlight = null;
    }
  })();
  return refreshInFlight;
}
