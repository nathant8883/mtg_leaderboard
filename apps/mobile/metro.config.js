// Metro for PodPal. Android and iOS get Expo's defaults untouched; everything here is for the
// browser preview of the app (docs/plans/2026-12-06-design-v2-app-notes/native-preview.md).
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

// expo-sqlite and Skia load WebAssembly in a browser
config.resolver.assetExts.push('wasm');

// Modules the browser gets in place of ones that only work on a device
const WEB_ONLY = {
  // Waits for SQLite and Skia to load before the app is drawn
  'expo-router/entry-classic': path.join(__dirname, 'src/lib/entry.web.ts'),
  // No web side at all: tokens go to localStorage
  'expo-secure-store': path.join(__dirname, 'src/lib/auth/secureStore.web.ts'),
};

config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (platform === 'web' && Object.hasOwn(WEB_ONLY, moduleName)) {
    return { type: 'sourceFile', filePath: WEB_ONLY[moduleName] };
  }
  return context.resolveRequest(context, moduleName, platform);
};

// expo-sqlite's synchronous calls need SharedArrayBuffer, which a browser only gives to a
// cross-origin isolated page. `credentialless` keeps images from other origins (Scryfall art,
// Google photos) loading. A static server for an export has to send the same two headers.
config.server.enhanceMiddleware = (middleware) => (req, res, next) => {
  res.setHeader('Cross-Origin-Embedder-Policy', 'credentialless');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  return middleware(req, res, next);
};

module.exports = config;
