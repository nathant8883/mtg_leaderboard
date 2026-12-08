import { existsSync } from 'node:fs';
import { join } from 'node:path';

import type { ConfigContext, ExpoConfig } from 'expo/config';
import { withGradleProperties } from 'expo/config-plugins';

const GOOGLE_SIGN_IN = '@react-native-google-signin/google-signin';

/**
 * app.json plus what depends on files and keys that arrive later:
 * - google-services.json (Firebase: Android push, and Google sign-in's Android setup) once it sits beside this file;
 * - Google sign-in's iOS URL scheme from GOOGLE_IOS_URL_SCHEME (the iOS client ID reversed, com.googleusercontent.apps.…).
 * And Gradle memory: with Firebase in, R8 runs out of the template's 512 MB of metaspace in a release build.
 */
export default ({ config }: ConfigContext): ExpoConfig => {
  const firebase = existsSync(join(__dirname, 'google-services.json'));
  const iosUrlScheme = process.env.GOOGLE_IOS_URL_SCHEME;
  const app: ExpoConfig = {
    ...config,
    name: config.name ?? 'PodPal',
    slug: config.slug ?? 'podpal',
    android: { ...config.android, ...(firebase ? { googleServicesFile: './google-services.json' } : {}) },
    plugins: (config.plugins ?? []).map((plugin) => (plugin === GOOGLE_SIGN_IN && iosUrlScheme ? [GOOGLE_SIGN_IN, { iosUrlScheme }] : plugin)),
  };
  return withGradleProperties(app, (gradle) => {
    const jvmargs = { type: 'property' as const, key: 'org.gradle.jvmargs', value: '-Xmx4096m -XX:MaxMetaspaceSize=1024m' };
    gradle.modResults = [...gradle.modResults.filter((item) => !(item.type === 'property' && item.key === jvmargs.key)), jvmargs];
    return gradle;
  });
};
