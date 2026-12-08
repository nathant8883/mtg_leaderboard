/** How an `ArtHero` tells the `Screen` it sits in that the status bar is over art. */
import { createContext, use, useEffect } from 'react';

/** Given the hero's height, or null when it goes. Null outside a `Screen`. */
export const HeroBar = createContext<((height: number | null) => void) | null>(null);

export function useHeroBar(height: number): void {
  const report = use(HeroBar);
  useEffect(() => {
    report?.(height);
    return () => report?.(null);
  }, [report, height]);
}
