/**
 * Auth service: token storage, code exchange, refresh rotation, logout
 */

const TOKEN_KEY = 'mtg_auth_token';
const REFRESH_TOKEN_KEY = 'mtg_refresh_token';
// The signed-in player as /auth/me last answered, so the app opens without waiting for it
const SAVED_PLAYER_KEY = 'mtg_saved_player';
// Playing without an account
export const GUEST_MODE_KEY = 'mtg_guest_mode';

export interface TokenPair {
  access_token: string;
  refresh_token?: string;
}

export interface LoginResponse extends TokenPair {
  player: { id: string; name: string };
}

let refreshInFlight: Promise<string | null> | null = null;

export const authService = {
  /**
   * Initiate Google OAuth login flow
   */
  initiateGoogleLogin: () => {
    window.location.href = '/api/auth/google/login';
  },

  /**
   * Exchange the single-use code from the OAuth redirect for a token pair
   */
  exchangeCode: async (code: string): Promise<LoginResponse> => {
    const response = await fetch('/api/auth/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code }),
    });
    if (!response.ok) {
      throw new Error(`Code exchange failed: ${response.status}`);
    }
    return response.json();
  },

  /**
   * Get a new access token using the stored refresh token.
   * Concurrent callers share one request. Returns null if the session is
   * gone (tokens are cleared); throws on network errors so callers can keep
   * the session for when the connection returns.
   */
  refreshAccessToken: (): Promise<string | null> => {
    if (refreshInFlight) return refreshInFlight;
    const refreshToken = localStorage.getItem(REFRESH_TOKEN_KEY);
    if (!refreshToken) return Promise.resolve(null);

    refreshInFlight = (async () => {
      try {
        const response = await fetch('/api/auth/refresh', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refresh_token: refreshToken }),
        });
        if (response.status === 401) {
          authService.clearTokens();
          return null;
        }
        if (!response.ok) {
          throw new Error(`Refresh failed: ${response.status}`);
        }
        const tokens: TokenPair = await response.json();
        authService.setTokens(tokens);
        return tokens.access_token;
      } finally {
        refreshInFlight = null;
      }
    })();
    return refreshInFlight;
  },

  /**
   * Logout the current user (revokes the refresh token server-side)
   */
  logout: async () => {
    try {
      const refreshToken = localStorage.getItem(REFRESH_TOKEN_KEY);
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: refreshToken }),
      });
    } catch (error) {
      console.error('Error during logout:', error);
    }
  },

  /**
   * Get the stored access token
   */
  getToken: (): string | null => {
    return localStorage.getItem(TOKEN_KEY);
  },

  /**
   * Store tokens. Logins from before refresh tokens only have an access token.
   */
  setTokens: (tokens: TokenPair): void => {
    localStorage.setItem(TOKEN_KEY, tokens.access_token);
    if (tokens.refresh_token) {
      localStorage.setItem(REFRESH_TOKEN_KEY, tokens.refresh_token);
    }
  },

  /**
   * Remove all tokens, and the saved player with them
   */
  clearTokens: (): void => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(REFRESH_TOKEN_KEY);
    localStorage.removeItem(SAVED_PLAYER_KEY);
  },

  /**
   * The player /auth/me last answered for the stored tokens, or null
   */
  getSavedPlayer: <T extends { id: string }>(): T | null => {
    try {
      const saved = JSON.parse(localStorage.getItem(SAVED_PLAYER_KEY) ?? 'null') as T | null;
      return saved && typeof saved.id === 'string' ? saved : null;
    } catch {
      return null;
    }
  },

  /**
   * The player the app opens as: the saved one, while there are tokens and guest mode is off
   */
  getStartingPlayer: <T extends { id: string }>(): T | null => {
    if (localStorage.getItem(GUEST_MODE_KEY) === 'true' || !localStorage.getItem(TOKEN_KEY)) return null;
    return authService.getSavedPlayer<T>();
  },

  savePlayer: (player: { id: string }): void => {
    try {
      localStorage.setItem(SAVED_PLAYER_KEY, JSON.stringify(player));
    } catch {
      // Storage full or unavailable: the app waits for /auth/me next time
    }
  },
};
