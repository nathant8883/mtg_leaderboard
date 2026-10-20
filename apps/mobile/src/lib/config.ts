import Constants from 'expo-constants';
import { Platform } from 'react-native';

/** API origin. Set EXPO_PUBLIC_API_URL to point a dev build at staging. */
export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'https://podpal.app';

export const APP_VERSION = Constants.expoConfig?.version ?? '0.0.0';

export const PLATFORM: 'ios' | 'android' | 'web' =
  Platform.OS === 'ios' || Platform.OS === 'android' ? Platform.OS : 'web';

/** Shows the dev login button (only works against a backend in development mode) */
export const DEV_LOGIN_ENABLED = process.env.EXPO_PUBLIC_DEV_LOGIN === '1';
