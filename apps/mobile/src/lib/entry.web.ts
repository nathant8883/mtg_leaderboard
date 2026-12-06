/**
 * Browser preview only: the app's entry on the web (metro.config.js swaps it in for
 * expo-router/entry-classic). A device has SQLite and Skia ready before any app code runs; a
 * browser loads both as WebAssembly, so the app is drawn once they are in. Android and iOS never
 * load this file.
 */
// Must stay the first import: Fast Refresh on the web depends on it
import '@expo/metro-runtime';
import { LoadSkiaWeb } from '@shopify/react-native-skia/lib/module/web';
import { App } from 'expo-router/build/qualified-entry';
import { renderRootComponent } from 'expo-router/build/renderRootComponent';
import Storage from 'expo-sqlite/kv-store';

// Metro hands a browser the file's URL
// eslint-disable-next-line @typescript-eslint/no-require-imports
const canvasKitUrl: string = require('canvaskit-wasm/bin/full/canvaskit.wasm');
const chartFontUrl: string = require('@/assets/fonts/Archivo-Regular.ttf');

async function loadSkia(): Promise<void> {
  await LoadSkiaWeb({ locateFile: () => canvasKitUrl });
  // Skia reads CanvasKit when its module is first evaluated, so nothing may import it before this line
  const { Skia } = await import('@shopify/react-native-skia');
  const { JsiSkFontMgr } = await import('@shopify/react-native-skia/lib/module/skia/web/JsiSkFontMgr');
  // A browser has no system fonts to hand Skia, and matchFont throws there. Charts get Archivo.
  const typeface = Skia.Typeface.MakeFreeTypeFaceFromData(await Skia.Data.fromURI(chartFontUrl));
  if (typeface) JsiSkFontMgr.prototype.matchFamilyStyle = () => typeface;
}

const ready = [
  // The first answer from the SQLite worker means synchronous calls (the offline queue opens its database at import) work
  Storage.getLengthAsync(),
  loadSkia(),
];

// Drawn either way: a part that fails to load breaks the screens that use it, not the whole app
void Promise.allSettled(ready).then((results) => {
  for (const result of results) if (result.status === 'rejected') console.error(result.reason);
  renderRootComponent(App);
});
