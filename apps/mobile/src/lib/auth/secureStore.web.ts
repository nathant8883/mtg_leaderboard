/**
 * Browser preview only: expo-secure-store has no web side, so metro.config.js gives the browser
 * this file in its place. Values sit in localStorage under the same keys, which is how the
 * screenshot tools sign in. Android and iOS never load it.
 */
export type SecureStoreOptions = Record<string, unknown>;

export async function isAvailableAsync(): Promise<boolean> {
  return true;
}

export function getItem(key: string): string | null {
  return localStorage.getItem(key);
}

export function setItem(key: string, value: string): void {
  localStorage.setItem(key, value);
}

export async function getItemAsync(key: string): Promise<string | null> {
  return getItem(key);
}

export async function setItemAsync(key: string, value: string): Promise<void> {
  setItem(key, value);
}

export async function deleteItemAsync(key: string): Promise<void> {
  localStorage.removeItem(key);
}

export function canUseBiometricAuthentication(): boolean {
  return false;
}
