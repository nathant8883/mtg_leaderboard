import { discordReturn } from '@/features/nights/nightLogic';

/**
 * Addresses the system hands the app. Discord's way back from connecting a pod
 * (`podpal://pod/<podId>?discord=…`) is read by the sign-in window that is waiting for it on
 * the pod's manage page; the navigator leaves it alone. If the app was closed meanwhile, it
 * opens on that page with the result.
 */
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }): string | null {
  const back = discordReturn(path);
  if (!back) return path;
  return initial ? `/pod/${back.podId}/edit?discord=${back.result}` : null;
}
