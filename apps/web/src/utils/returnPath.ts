/**
 * Where a signed-out visit was headed, so signing in (Google's round trip included) lands there
 * instead of home. Kept in sessionStorage: it lives as long as the tab.
 */
const KEY = 'podpal.returnTo';

export function rememberReturnPath(path: string): void {
  try {
    if (path && path !== '/') sessionStorage.setItem(KEY, path);
  } catch {
    // Storage refused (private mode): signing in goes home as before
  }
}

/** The address to go to after signing in, or null for home. */
export function returnPath(): string | null {
  try {
    return sessionStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function forgetReturnPath(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // Nothing kept
  }
}
