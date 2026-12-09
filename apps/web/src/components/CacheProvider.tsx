import { persistQueryClientRestore, persistQueryClientSubscribe } from '@tanstack/react-query-persist-client';
import { IsRestoringProvider, QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';

import { CACHE_MAX_AGE, cacheBuster, cacheOwner, queryClient, queryPersister, saveCacheNow, shouldSaveQuery, watchCacheOwner } from '../services/queryCache';

/**
 * The query client, with its cache read back from the device once at start and written back as
 * answers arrive. Queries wait for the read, so a screen opens on what it last showed.
 *
 * TanStack's PersistQueryClientProvider fixes the buster at start; here it follows the cache's
 * owner, so what is written after a player change is saved as that player's.
 */
export function CacheProvider({ children }: { children: ReactNode }) {
  const [restoring, setRestoring] = useState(true);
  const owner = useSyncExternalStore(watchCacheOwner, cacheOwner);

  useEffect(() => {
    let stale = false;
    const readFor = cacheOwner();
    persistQueryClientRestore({ queryClient, persister: queryPersister, maxAge: CACHE_MAX_AGE, buster: cacheBuster(readFor) })
      .then(() => {
        // Someone else signed in while it was being read: none of it is theirs
        if (cacheOwner() !== readFor) queryClient.clear();
      })
      .catch((err) => console.warn('Could not read the saved data:', err))
      .finally(() => {
        if (!stale) setRestoring(false);
      });
    return () => {
      stale = true;
    };
  }, []);

  useEffect(() => {
    if (restoring) return undefined;
    const buster = cacheBuster(owner);
    const unsubscribe = persistQueryClientSubscribe({
      queryClient,
      persister: queryPersister,
      buster,
      dehydrateOptions: { shouldDehydrateQuery: shouldSaveQuery },
    });
    // Leaving the page or the app: written at once, not after the throttle
    const leaving = () => {
      if (document.visibilityState === 'hidden') saveCacheNow(buster);
    };
    document.addEventListener('visibilitychange', leaving);
    window.addEventListener('pagehide', leaving);
    return () => {
      unsubscribe();
      document.removeEventListener('visibilitychange', leaving);
      window.removeEventListener('pagehide', leaving);
    };
  }, [restoring, owner]);

  return (
    <QueryClientProvider client={queryClient}>
      <IsRestoringProvider value={restoring}>{children}</IsRestoringProvider>
    </QueryClientProvider>
  );
}
