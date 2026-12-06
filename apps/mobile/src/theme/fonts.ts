/**
 * The static font cuts, keyed by the fontFamily the tokens use (`type.title.fontFamily`).
 * Android and iOS builds embed the same files through the expo-font plugin in app.json;
 * useFonts(fontAssets) loads them where nothing is embedded (the web export, Expo Go).
 * test/fonts.test.ts keeps this map, app.json and the files in step with the tokens.
 */
import type { fontFiles } from '@podpal/tokens';

export const fontAssets: Record<keyof typeof fontFiles, number> = {
  'Eczar-SemiBold': require('@/assets/fonts/Eczar-SemiBold.ttf'),
  'Eczar-Bold': require('@/assets/fonts/Eczar-Bold.ttf'),
  'Eczar-ExtraBold': require('@/assets/fonts/Eczar-ExtraBold.ttf'),
  'Archivo-Regular': require('@/assets/fonts/Archivo-Regular.ttf'),
  'Archivo-Medium': require('@/assets/fonts/Archivo-Medium.ttf'),
  'Archivo-SemiBold': require('@/assets/fonts/Archivo-SemiBold.ttf'),
  'ArchivoCondensed-SemiBold': require('@/assets/fonts/ArchivoCondensed-SemiBold.ttf'),
  'ArchivoCondensed-Bold': require('@/assets/fonts/ArchivoCondensed-Bold.ttf'),
};
