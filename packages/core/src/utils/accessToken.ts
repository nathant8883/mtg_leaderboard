// Every platform the apps run on has it (browsers, Hermes, Node); core is built without their types
declare const atob: (data: string) => string;

/** Renew this long before expiry, so a request never reaches the server just after its token lapsed */
const RENEW_MARGIN_MS = 60_000;

/**
 * Whether an access token (a JWT) has expired or is about to. Endpoints that work signed out answer
 * an expired token as if nobody were signed in, with empty data and no 401, so the apps renew first.
 * A token this can't read is left to the server.
 */
export function accessTokenExpired(token: string, now: number = Date.now()): boolean {
  const payload = token.split('.')[1];
  if (!payload) return false;
  try {
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(payload.length / 4) * 4, '=');
    const { exp } = JSON.parse(atob(base64)) as { exp?: unknown };
    return typeof exp === 'number' && exp * 1000 - RENEW_MARGIN_MS <= now;
  } catch {
    return false;
  }
}
