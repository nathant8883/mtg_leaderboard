import Constants from 'expo-constants';
import { Platform } from 'react-native';

/** API origin. Set EXPO_PUBLIC_API_URL to point a dev build at staging. */
export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'https://podpal.app';

export const APP_VERSION = Constants.expoConfig?.version ?? '0.0.0';

export const PLATFORM: 'ios' | 'android' | 'web' =
  Platform.OS === 'ios' || Platform.OS === 'android' ? Platform.OS : 'web';

/** Shows the dev login button (only works against a backend in development mode) */
export const DEV_LOGIN_ENABLED = process.env.EXPO_PUBLIC_DEV_LOGIN === '1';

/** Google sign-in: the web client's ID (the audience the server checks), and on iOS the iOS client's */
export const GOOGLE_WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ?? '';
export const GOOGLE_IOS_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID ?? '';

/** Shows Continue with Google once its client IDs are set for this platform */
export const GOOGLE_SIGN_IN_ENABLED =
  PLATFORM === 'android' ? !!GOOGLE_WEB_CLIENT_ID : PLATFORM === 'ios' ? !!GOOGLE_WEB_CLIENT_ID && !!GOOGLE_IOS_CLIENT_ID : false;
