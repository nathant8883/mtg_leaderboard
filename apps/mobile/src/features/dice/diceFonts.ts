/**
 * The dice's fonts: static cuts of the website's own Archivo and Eczar (assets/fonts/dice), so a
 * die's number is the glyph the website draws. Loaded by Skia at run time, once for the whole app,
 * as JS assets: they reach phones with an update, no new build.
 */
import { Skia, type SkTypeface } from '@shopify/react-native-skia';
import { useEffect, useState } from 'react';
import { Image } from 'react-native';

import { lookupIn } from './fontLookup';
import type { DiceFontLookup } from './skiaPen';

const SOURCES: Record<string, number> = {
  'Archivo-300': require('@/assets/fonts/dice/Archivo-300.ttf'),
  'Archivo-700': require('@/assets/fonts/dice/Archivo-700.ttf'),
  'Archivo-800': require('@/assets/fonts/dice/Archivo-800.ttf'),
  'Archivo-900': require('@/assets/fonts/dice/Archivo-900.ttf'),
  'Eczar-700': require('@/assets/fonts/dice/Eczar-700.ttf'),
};

let ready: DiceFontLookup | null = null;
let loading: Promise<DiceFontLookup> | null = null;

async function loadFace(source: number): Promise<SkTypeface | null> {
  const uri = Image.resolveAssetSource(source)?.uri;
  if (!uri) return null;
  const data = await Skia.Data.fromURI(uri);
  return Skia.Typeface.MakeFreeTypeFaceFromData(data);
}

export function loadDiceFonts(): Promise<DiceFontLookup> {
  loading ??= Promise.all(Object.entries(SOURCES).map(async ([key, source]) => [key, await loadFace(source).catch(() => null)] as const)).then(
    (entries) => {
      ready = lookupIn(Object.fromEntries(entries));
      return ready;
    },
  );
  return loading;
}

/** The dice's fonts once they're in; null until then */
export function useDiceFonts(): DiceFontLookup | null {
  const [fonts, setFonts] = useState<DiceFontLookup | null>(ready);
  useEffect(() => {
    if (fonts) return;
    let live = true;
    void loadDiceFonts().then((lookup) => {
      if (live) setFonts(() => lookup);
    });
    return () => {
      live = false;
    };
  }, [fonts]);
  return fonts;
}
