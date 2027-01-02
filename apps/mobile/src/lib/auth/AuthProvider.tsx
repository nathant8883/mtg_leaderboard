import {
  authAppleNativeLogin,
  authDeleteMe,
  authDevLogin,
  authGetMe,
  authGoogleNativeLogin,
  authLogout,
  type LoginResponse,
  type MeResponse,
} from '@podpal/api-client';
import { GoogleSignin, isSuccessResponse } from '@react-native-google-signin/google-signin';
import * as AppleAuthentication from 'expo-apple-authentication';
import Storage from 'expo-sqlite/kv-store';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { sendHeldDeletes, useHiddenByDelete } from '@/features/admin/pendingDeletes';
import { forgetPushTarget } from '@/features/nights/push';
import { queryClient } from '@/lib/api';
import { clearTokens, getRefreshToken, loadSession, onSignedOut, saveTokens } from '@/lib/auth/session';
import { GOOGLE_IOS_CLIENT_ID, GOOGLE_SIGN_IN_ENABLED, GOOGLE_WEB_CLIENT_ID, PLATFORM } from '@/lib/config';

// Last known profile, so the app opens signed in while offline
const PLAYER_CACHE_KEY = 'auth.player';

type AuthStatus = 'loading' | 'signedOut' | 'signedIn';

interface AuthContextValue {
  status: AuthStatus;
  player: MeResponse | null;
  signInWithApple: () => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signInDev: () => Promise<void>;
  signOut: () => Promise<void>;
  deleteAccount: () => Promise<void>;
  refreshPlayer: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [player, setPlayer] = useState<MeResponse | null>(null);

  const resetLocal = useCallback(async () => {
    await clearTokens();
    await Storage.removeItemAsync(PLAYER_CACHE_KEY);
    queryClient.clear();
    setPlayer(null);
    setStatus('signedOut');
  }, []);

  const loadPlayer = useCallback(async (): Promise<boolean> => {
    const { data, response } = await authGetMe();
    if (data) {
      setPlayer(data);
      await Storage.setItemAsync(PLAYER_CACHE_KEY, JSON.stringify(data));
      return true;
    }
    return response?.status !== 401;
  }, []);

  const completeLogin = useCallback(
    async (login: LoginResponse) => {
      await saveTokens({ access_token: login.access_token, refresh_token: login.refresh_token });
      if (await loadPlayer()) {
        setStatus('signedIn');
      }
    },
    [loadPlayer],
  );

  useEffect(() => {
    (async () => {
      if (!(await loadSession())) {
        setStatus('signedOut');
        return;
      }
      const cached = await Storage.getItemAsync(PLAYER_CACHE_KEY);
      if (cached) {
        // Open on the saved profile and the saved data; the server's answer comes in behind it
        setPlayer(JSON.parse(cached));
        setStatus('signedIn');
      }
      try {
        if (!(await loadPlayer())) {
          await resetLocal();
          return;
        }
      } catch {
        // Offline at launch: keep the cached profile and stored tokens
        if (!cached) {
          setStatus('signedOut');
          return;
        }
      }
      setStatus('signedIn');
    })();
    return onSignedOut(() => {
      void resetLocal();
    });
  }, [loadPlayer, resetLocal]);

  const signInWithApple = useCallback(async () => {
    const credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
    });
    if (!credential.identityToken) throw new Error('Apple did not return an identity token');
    const name = credential.fullName ? AppleAuthentication.formatFullName(credential.fullName) : undefined;
    const { data, error } = await authAppleNativeLogin({
      body: {
        identity_token: credential.identityToken,
        client: PLATFORM === 'android' ? 'android' : 'ios',
        name: name || undefined,
      },
    });
    if (!data) throw new Error(error ? JSON.stringify(error) : 'Sign in failed');
    await completeLogin(data);
  }, [completeLogin]);

  const signInWithGoogle = useCallback(async () => {
    GoogleSignin.configure({ webClientId: GOOGLE_WEB_CLIENT_ID, iosClientId: GOOGLE_IOS_CLIENT_ID || undefined });
    await GoogleSignin.hasPlayServices();
    const response = await GoogleSignin.signIn();
    if (!isSuccessResponse(response)) return;
    if (!response.data.idToken) throw new Error('Google did not return an ID token');
    const { data, error } = await authGoogleNativeLogin({
      body: { id_token: response.data.idToken, client: PLATFORM === 'android' ? 'android' : 'ios' },
    });
    if (!data) throw new Error(error ? JSON.stringify(error) : 'Sign in failed');
    await completeLogin(data);
  }, [completeLogin]);

  const signInDev = useCallback(async () => {
    const { data } = await authDevLogin();
    if (!data) throw new Error('Dev login failed');
    await completeLogin(data);
  }, [completeLogin]);

  const signOut = useCallback(async () => {
    // What waits for its Undo to go is still this player's to send
    await sendHeldDeletes();
    const refreshToken = await getRefreshToken();
    await forgetPushTarget();
    // So the next sign-in offers the account picker again
    if (GOOGLE_SIGN_IN_ENABLED) await GoogleSignin.signOut().catch(() => undefined);
    try {
      await authLogout({ body: { refresh_token: refreshToken } });
    } catch {
      // Offline: the server-side session expires on its own
    }
    await resetLocal();
  }, [resetLocal]);

  const deleteAccount = useCallback(async () => {
    const { response } = await authDeleteMe();
    if (!response?.ok) throw new Error(`Delete failed: ${response?.status}`);
    await resetLocal();
  }, [resetLocal]);

  const refreshPlayer = useCallback(async () => {
    await loadPlayer();
  }, [loadPlayer]);

  // Just out of the only pod, with Undo still up: nobody's pod is current meanwhile
  const podless = useHiddenByDelete()('current', player?.current_pod_id);
  const shown = useMemo(() => (player && podless ? { ...player, current_pod_id: null } : player), [player, podless]);

  const value = useMemo(
    () => ({ status, player: shown, signInWithApple, signInWithGoogle, signInDev, signOut, deleteAccount, refreshPlayer }),
    [status, shown, signInWithApple, signInWithGoogle, signInDev, signOut, deleteAccount, refreshPlayer],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}
