import React, { createContext, useContext, useState, useEffect } from 'react';
import type { ReactNode } from 'react';
import { authService, GUEST_MODE_KEY } from '../services/auth';
import type { TokenPair } from '../services/auth';
import { setCacheOwner } from '../services/queryCache';

interface Player {
  id: string;
  name: string;
  email?: string;
  avatar?: string;
  picture?: string;
  custom_avatar?: string;
  kill_messages?: string[];
  /** The die they roll for first player; none is Standard */
  dice?: string | null;
  /** In a pod on Pod Pal Plus (or a superuser): the loud dice are theirs to pick */
  has_plus?: boolean;
  deck_ids: string[];
  pod_ids?: string[];
  current_pod_id?: string;
  is_superuser: boolean;
  is_guest?: boolean;
  /** The Discord account linked to this player, if any. */
  discord_username?: string | null;
  created_at: string;
}

interface AuthContextType {
  currentPlayer: Player | null;
  loading: boolean;
  isGuest: boolean;
  login: (tokens: TokenPair) => Promise<void>;
  loginAsGuest: () => void;
  logout: () => void;
  refreshPlayer: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

type AuthCheckResult = {
  player: Player | null;
  isAuthFailure: boolean; // true if 401, false if network error
};

/** How the app opens, read once: a saved player opens at once, signed in. */
interface Start {
  player: Player | null;
  isGuest: boolean;
  /** Waiting on /auth/me before anything shows: tokens but no saved player */
  checking: boolean;
}

function readStart(): Start {
  if (localStorage.getItem(GUEST_MODE_KEY) === 'true') return { player: null, isGuest: true, checking: false };
  const token = authService.getToken();
  const saved = authService.getStartingPlayer<Player>();
  if (token && saved) return { player: saved, isGuest: false, checking: false };
  if (!navigator.onLine) {
    // Offline at startup with nobody saved - automatically enable guest mode
    console.log('App started offline - enabling guest mode automatically');
    localStorage.setItem(GUEST_MODE_KEY, 'true');
    return { player: null, isGuest: true, checking: false };
  }
  return { player: null, isGuest: false, checking: Boolean(token) };
}

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [start] = useState(readStart);
  const [currentPlayer, setCurrentPlayer] = useState<Player | null>(start.player);
  const [loading, setLoading] = useState(start.checking);
  const [isGuest, setIsGuest] = useState(start.isGuest);

  const fetchCurrentPlayer = async (token: string, retryCount = 0): Promise<AuthCheckResult> => {
    try {
      const response = await fetch('/api/auth/me', {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        // Access tokens are short-lived; try the refresh token once before giving up
        if (response.status === 401 && retryCount === 0) {
          const refreshed = await authService.refreshAccessToken();
          if (refreshed) {
            return fetchCurrentPlayer(refreshed, retryCount + 1);
          }
        }
        // 401 means the session is actually invalid/expired
        if (response.status === 401) {
          console.log('Token is invalid or expired (401)');
          return { player: null, isAuthFailure: true };
        }
        // Other errors (500, 503, etc.) are server issues, not auth failures
        throw new Error(`Server error: ${response.status}`);
      }

      const player = await response.json();
      return { player, isAuthFailure: false };
    } catch (error) {
      console.error('Error fetching current player:', error);

      // Retry logic with exponential backoff (max 2 retries)
      if (retryCount < 2) {
        const delay = Math.pow(2, retryCount) * 1000; // 1s, 2s
        console.log(`Retrying auth check in ${delay}ms (attempt ${retryCount + 1}/2)...`);
        await new Promise(resolve => setTimeout(resolve, delay));
        return fetchCurrentPlayer(token, retryCount + 1);
      }

      // After retries exhausted, treat as network error (not auth failure)
      return { player: null, isAuthFailure: false };
    }
  };

  /** The server's answer for the signed-in player: shown, and saved for the next start. */
  const showPlayer = (player: Player) => {
    // Another player's saved data goes before theirs can show
    setCacheOwner(player.id);
    authService.savePlayer(player);
    setCurrentPlayer(player);
  };

  /** The session is gone (401): tokens, the saved player and the saved data go; guest mode, as at startup. */
  const sessionEnded = () => {
    console.log('Token expired or invalid - clearing and switching to guest mode');
    authService.clearTokens();
    setCacheOwner(null);
    localStorage.setItem(GUEST_MODE_KEY, 'true');
    setCurrentPlayer(null);
    setIsGuest(true);
  };

  const login = async (tokens: TokenPair) => {
    authService.setTokens(tokens);
    localStorage.removeItem(GUEST_MODE_KEY); // Clear guest mode on login
    setIsGuest(false);
    const { player } = await fetchCurrentPlayer(tokens.access_token);
    if (player) {
      showPlayer(player);
    } else {
      setCacheOwner(null);
      setCurrentPlayer(null);
    }
  };

  const loginAsGuest = () => {
    localStorage.setItem(GUEST_MODE_KEY, 'true');
    authService.clearTokens(); // Clear any existing tokens
    setCacheOwner(null);
    setIsGuest(true);
    setCurrentPlayer(null);
  };

  const logout = () => {
    authService.clearTokens();
    localStorage.removeItem(GUEST_MODE_KEY);
    setCacheOwner(null);
    setCurrentPlayer(null);
    setIsGuest(false);
  };

  const refreshPlayer = async () => {
    const token = authService.getToken();
    if (token && !isGuest) {
      const { player, isAuthFailure } = await fetchCurrentPlayer(token);
      if (player) showPlayer(player);
      else if (isAuthFailure) sessionEnded();
      // A network error keeps the player shown
    }
  };

  // Check the session on mount: behind the saved player, or before anything shows without one
  useEffect(() => {
    if (start.isGuest) return;
    const token = authService.getToken();
    if (!token) return;
    let stale = false;

    const check = async () => {
      const { player, isAuthFailure } = await fetchCurrentPlayer(token);
      if (stale) return;
      if (player) {
        showPlayer(player);
      } else if (isAuthFailure) {
        sessionEnded();
      } else if (!start.player) {
        // Network error with nobody saved - keep token but switch to guest mode temporarily
        console.log('Network error during auth check - keeping token and enabling guest mode temporarily');
        localStorage.setItem(GUEST_MODE_KEY, 'true');
        setIsGuest(true);
      }
      // A network error behind a saved player keeps them signed in on what the device has
      setLoading(false);
    };

    check();
    return () => {
      stale = true;
    };
    // Once, at startup
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <AuthContext.Provider value={{ currentPlayer, loading, isGuest, login, loginAsGuest, logout, refreshPlayer }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
