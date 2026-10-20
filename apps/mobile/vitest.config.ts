import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const require = createRequire(import.meta.url);
const expoCryptoBuild = path.join(path.dirname(require.resolve('expo-crypto/package.json')), 'build');

// Unit tests for the pure TS modules (no React Native runtime): run with `npm test`
export default defineConfig({
  // esbuild can't resolve tsconfig's `extends: "expo/tsconfig.base"`; tests need none of it
  esbuild: { tsconfigRaw: '{}' },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      // expo-crypto's own JS digest implementation (its package exports hide build/)
      'expo-crypto-web': path.join(expoCryptoBuild, 'ExpoCrypto.web.js'),
      'expo-crypto-types': path.join(expoCryptoBuild, 'Crypto.types.js'),
      // expo-crypto's web build imports CodedError from 'expo'; nothing else is needed
      expo: fileURLToPath(new URL('./test/stubs/expo.ts', import.meta.url)),
    },
  },
  test: {
    include: ['test/**/*.test.ts'],
    environment: 'node',
  },
});
