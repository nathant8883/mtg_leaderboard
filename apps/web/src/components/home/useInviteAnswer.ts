import { useState } from 'react';

import { usePod } from '../../contexts/PodContext';
import type { PodInvite } from '../../services/api';
import { showToast } from '../../ui';
import { apiDetail } from './apiDetail';

/**
 * Answering invites: Join or decline, with the toast either way. `answering` is the invite under way.
 * `onJoined` is called with the pod just joined.
 */
export function useInviteAnswer(onJoined?: (podId: string, podName: string | undefined) => void) {
  const { acceptInvite, declineInvite } = usePod();
  const [answering, setAnswering] = useState<string | null>(null);

  const answer = async (invite: PodInvite, accept: boolean) => {
    if (!invite.id) return;
    try {
      setAnswering(invite.id);
      if (accept) {
        await acceptInvite(invite.id);
        showToast(invite.pod_name ? `Joined ${invite.pod_name}` : 'Joined');
        onJoined?.(invite.pod_id, invite.pod_name);
      } else {
        await declineInvite(invite.id);
        showToast('Invite declined');
      }
    } catch (error) {
      console.error('Error answering invite:', error);
      showToast(apiDetail(error) ?? (accept ? "Couldn't join" : "Couldn't decline"));
    } finally {
      setAnswering(null);
    }
  };

  return { answering, answer };
}
