import { existsSync } from 'node:fs';
import { join } from 'node:path';

import type { ConfigContext, ExpoConfig } from 'expo/config';

const GOOGLE_SIGN_IN = '@react-native-google-signin/google-signin';

/**
 * app.json plus what depends on files and keys that arrive later:
 * - google-services.json (Firebase: Android push, and Google sign-in's Android setup) once it sits beside this file;
 * - Google sign-in's iOS URL scheme from GOOGLE_IOS_URL_SCHEME (the iOS client ID reversed, com.googleusercontent.apps.…).
 */
export default ({ config }: ConfigContext): ExpoConfig => {
  const firebase = existsSync(join(__dirname, 'google-services.json'));
  const iosUrlScheme = process.env.GOOGLE_IOS_URL_SCHEME;
  return {
    ...config,
    name: config.name ?? 'PodPal',
    slug: config.slug ?? 'podpal',
    android: { ...config.android, ...(firebase ? { googleServicesFile: './google-services.json' } : {}) },
    plugins: (config.plugins ?? []).map((plugin) => (plugin === GOOGLE_SIGN_IN && iosUrlScheme ? [GOOGLE_SIGN_IN, { iosUrlScheme }] : plugin)),
  };
};
