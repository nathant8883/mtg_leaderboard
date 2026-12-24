import { discordLinkReturn, discordReturn } from '@/features/nights/nightLogic';

/**
 * Addresses the system hands the app. Discord's way back from connecting a pod
 * (`podpal://pod/<podId>?discord=…`) is read by the sign-in window that is waiting for it on
 * the pod's manage page; the navigator leaves it alone. If the app was closed meanwhile, it
 * opens on that page with the result. Coming back from linking an account
 * (`podpal://me/settings?discord=…`) works the same way, on Settings.
 */
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }): string | null {
  if (discordLinkReturn(path)) return initial ? path : null;
  const back = discordReturn(path);
  if (!back) return path;
  return initial ? `/pod/${back.podId}/edit?discord=${back.result}` : null;
}
