import { configureApiClient } from '@podpal/api-client';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { QueryClient } from '@tanstack/react-query';
import Storage from 'expo-sqlite/kv-store';

import { getAccessToken, refreshAccessToken } from '@/lib/auth/session';
import { API_URL, APP_VERSION, PLATFORM } from '@/lib/config';

let upgradeRequiredListener: (() => void) | null = null;

/** The version gate screen subscribes here; the API answers 426 to outdated builds */
export function onUpgradeRequired(listener: () => void): () => void {
  upgradeRequiredListener = listener;
  return () => {
    upgradeRequiredListener = null;
  };
}

configureApiClient({
  baseUrl: API_URL,
  getAccessToken,
  refreshAccessToken,
  appVersion: APP_VERSION,
  platform: PLATFORM,
  onUpgradeRequired: () => upgradeRequiredListener?.(),
});

/** How long cached API data survives on disk, so screens (and seat assignment) work offline and open at once after weeks away */
export const CACHE_MAX_AGE = 30 * 24 * 60 * 60 * 1000;

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // Must be at least CACHE_MAX_AGE or queries are dropped before they're persisted
      gcTime: CACHE_MAX_AGE,
      retry: 2,
    },
  },
});

export const queryPersister = createAsyncStoragePersister({
  storage: Storage,
  key: 'query-cache',
  throttleTime: 2000,
});
