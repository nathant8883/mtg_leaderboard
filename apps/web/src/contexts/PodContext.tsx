import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Pod, PodInvite, podApi, authApi } from '../services/api';
import { podHeldKey, useHeld } from '../services/held';
import { forgetOtherPods, meKey } from '../services/queryCache';
import { useAuth } from './AuthContext';

interface PodContextType {
  currentPod: Pod | null;
  userPods: Pod[];
  pendingInvites: PodInvite[];
  loading: boolean;
  switchPod: (podId: string) => Promise<void>;
  refreshPods: () => Promise<void>;
  refreshInvites: () => Promise<void>;
  acceptInvite: (inviteId: string) => Promise<void>;
  declineInvite: (inviteId: string) => Promise<void>;
  createPod: (name: string, description?: string) => Promise<Pod>;
}

const PodContext = createContext<PodContextType | undefined>(undefined);

const CURRENT_POD_KEY = 'mtg_current_pod_id';
const POD_MEMBERS_KEY = 'mtg_current_pod_member_ids';

const NO_PODS: Pod[] = [];
const NO_INVITES: PodInvite[] = [];

export const getCachedPodMemberIds = (): string[] | null => {
  const stored = localStorage.getItem(POD_MEMBERS_KEY);
  if (!stored) return null;
  try {
    return JSON.parse(stored);
  } catch {
    return null;
  }
};

/**
 * The player's pods and invites, from the saved data at once and the server behind it. The
 * current pod is the one the player's profile names, or the one just switched to.
 */
export const PodProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const { currentPlayer, loading: authLoading, refreshPlayer } = useAuth();
  const queryClient = useQueryClient();
  const signedInId = currentPlayer && !currentPlayer.is_guest ? currentPlayer.id : null;
  const podsKey = useMemo(() => meKey(signedInId, 'pods'), [signedInId]);
  const invitesKey = useMemo(() => meKey(signedInId, 'invites'), [signedInId]);

  const podsQuery = useQuery({ queryKey: podsKey, queryFn: () => podApi.getAll(), enabled: signedInId !== null });
  const invitesQuery = useQuery({ queryKey: invitesKey, queryFn: () => podApi.getPendingInvites(), enabled: signedInId !== null });

  // A pod just left or deleted is gone from here while Undo is still up
  const held = useHeld();
  const allPods = (signedInId && podsQuery.data) || NO_PODS;
  const userPods = useMemo(() => (allPods.some((pod) => held.has(podHeldKey(pod.id!))) ? allPods.filter((pod) => !held.has(podHeldKey(pod.id!))) : allPods), [allPods, held]);
  const pendingInvites = (signedInId && invitesQuery.data) || NO_INVITES;

  // A pod switched to: current here once the server has it, before the profile says so
  const [switched, setSwitched] = useState<{ playerId: string; podId: string } | null>(null);
  const namedPodId = signedInId
    ? ((switched?.playerId === signedInId ? switched.podId : currentPlayer?.current_pod_id) ?? null)
    : null;
  const currentPodId = namedPodId && held.has(podHeldKey(namedPodId)) ? null : namedPodId;
  const currentPod = useMemo(() => userPods.find((pod) => pod.id === currentPodId) ?? null, [userPods, currentPodId]);

  // The profile caught up with the switch: it leads again
  useEffect(() => {
    if (switched && currentPlayer?.current_pod_id === switched.podId) setSwitched(null);
  }, [switched, currentPlayer?.current_pod_id]);

  // The server answers for the current pod, so what was kept under another pod's key may be this one's
  useEffect(() => {
    if (currentPodId) forgetOtherPods(currentPodId);
  }, [currentPodId]);

  // What the tracker reads offline
  useEffect(() => {
    if (!signedInId) {
      localStorage.removeItem(POD_MEMBERS_KEY);
    } else if (currentPod?.id) {
      localStorage.setItem(CURRENT_POD_KEY, currentPod.id);
      localStorage.setItem(POD_MEMBERS_KEY, JSON.stringify(currentPod.member_ids));
    }
  }, [signedInId, currentPod]);

  // The latest refreshPlayer, so switchPod keeps one identity
  const refreshPlayerRef = useRef(refreshPlayer);
  useEffect(() => {
    refreshPlayerRef.current = refreshPlayer;
  }, [refreshPlayer]);

  const switchPod = useCallback(
    async (podId: string) => {
      try {
        // Call backend to update current pod
        await authApi.switchPod(podId);
        if (signedInId) setSwitched({ playerId: signedInId, podId });

        // Refresh player data to get updated current_pod_id
        await refreshPlayerRef.current();

        // Clear pod-scoped API caches so stale data from previous pod doesn't persist
        if ('caches' in window) {
          try {
            await caches.delete('api-players-cache');
            await caches.delete('api-decks-cache');
            console.log('[PodContext] Cleared API caches for pod switch');
          } catch (e) {
            console.warn('[PodContext] Failed to clear API caches:', e);
          }
        }

        // Trigger data refresh in other components
        window.dispatchEvent(new CustomEvent('podSwitched', { detail: { podId } }));
      } catch (error) {
        console.error('Error switching pod:', error);
        throw error;
      }
    },
    [signedInId],
  );

  // No current pod, or one the player has left: the first pod, once the list is the server's
  const [fallingBack, setFallingBack] = useState(false);
  const fallbackFor = useRef<string | null>(null);
  const podsFresh = podsQuery.isFetchedAfterMount && !podsQuery.isFetching;
  useEffect(() => {
    if (!signedInId || !podsFresh || currentPod || userPods.length === 0) return;
    const first = userPods[0].id!;
    if (fallbackFor.current === first) return;
    fallbackFor.current = first;
    setFallingBack(true);
    switchPod(first)
      .catch(() => {
        // Stays without a pod
      })
      .finally(() => {
        fallbackFor.current = null;
        setFallingBack(false);
      });
  }, [signedInId, podsFresh, currentPod, userPods, switchPod]);

  const refreshPods = useCallback(async () => {
    try {
      await queryClient.refetchQueries({ queryKey: podsKey, exact: true });
    } catch (error) {
      console.error('Error refreshing pods:', error);
    }
  }, [queryClient, podsKey]);

  const refreshInvites = useCallback(async () => {
    await queryClient.refetchQueries({ queryKey: invitesKey, exact: true });
  }, [queryClient, invitesKey]);

  const dropInvite = (inviteId: string) =>
    queryClient.setQueryData<PodInvite[]>(invitesKey, (invites) => invites?.filter((invite) => invite.id !== inviteId));

  const acceptInvite = async (inviteId: string) => {
    try {
      await podApi.acceptInvite(inviteId);

      // Remove from pending invites
      dropInvite(inviteId);

      // Refresh pods to include newly joined pod
      await refreshPods();
    } catch (error) {
      console.error('Error accepting invite:', error);
      throw error;
    }
  };

  const declineInvite = async (inviteId: string) => {
    try {
      await podApi.declineInvite(inviteId);

      // Remove from pending invites
      dropInvite(inviteId);
    } catch (error) {
      console.error('Error declining invite:', error);
      throw error;
    }
  };

  const createPod = async (name: string, description?: string): Promise<Pod> => {
    try {
      const newPod = await podApi.create(name, description);

      // Refresh pods and switch to new pod
      await refreshPods();
      await switchPod(newPod.id!);

      return newPod;
    } catch (error) {
      console.error('Error creating pod:', error);
      throw error;
    }
  };

  // "No pod" is only known once the session has been checked and the player's pods are in. A pod
  // the saved list doesn't hold yet waits for the server's list, and a missing one for the switch.
  const podsPending = signedInId !== null && podsQuery.data === undefined && !podsQuery.isError;
  const podMissing =
    signedInId !== null &&
    !currentPod &&
    ((currentPodId !== null && podsQuery.isFetching) || fallingBack || (userPods.length > 0 && !podsFresh && !podsQuery.isError));

  const value: PodContextType = {
    currentPod,
    userPods,
    pendingInvites,
    loading: authLoading || podsPending || podMissing,
    switchPod,
    refreshPods,
    refreshInvites,
    acceptInvite,
    declineInvite,
    createPod,
  };

  return <PodContext.Provider value={value}>{children}</PodContext.Provider>;
};

export const usePod = (): PodContextType => {
  const context = useContext(PodContext);
  if (context === undefined) {
    throw new Error('usePod must be used within a PodProvider');
  }
  return context;
};
