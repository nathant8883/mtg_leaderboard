// Metro for PodPal. Android and iOS get Expo's defaults untouched; everything here is for the
// browser preview of the app (docs/plans/2026-12-06-design-v2-app-notes/native-preview.md).
const http = require('http');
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
// Google photos) loading. The expo-sqlite docs add the two headers in config.server.enhanceMiddleware,
// but Expo's dev server answers "/" itself, ahead of Metro's middleware, so the app's first page
// would go without them. They go on at the HTTP server it creates instead. A static server for an
// export has to send the same two.
// The debugger and dev tools pages Expo serves for a phone are left as they were. A phone itself
// ignores both headers.
const DEVICE_TOOLS = /^\/(debugger-frontend|_expo)\//;
const createServer = http.createServer;
http.createServer = (...args) =>
  createServer(...args).prependListener('request', (request, response) => {
    if (DEVICE_TOOLS.test(request.url)) return;
    response.setHeader('Cross-Origin-Embedder-Policy', 'credentialless');
    response.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  });

module.exports = config;
