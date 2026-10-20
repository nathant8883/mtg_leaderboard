import { configureApiClient } from '@podpal/api-client';
import { QueryClient } from '@tanstack/react-query';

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

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 2,
    },
  },
});
