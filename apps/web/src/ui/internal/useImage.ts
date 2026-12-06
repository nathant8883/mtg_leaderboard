import { useState } from 'react';

/**
 * Whether there is a picture to show: false with no address, and false once the address has
 * failed to load, so the caller can draw what stands in for it.
 */
export function useImage(src: string | null | undefined): { shown: boolean; onError: () => void } {
  const [failed, setFailed] = useState<string | null>(null);
  return {
    shown: Boolean(src) && failed !== src,
    onError: () => setFailed(src ?? null),
  };
}
