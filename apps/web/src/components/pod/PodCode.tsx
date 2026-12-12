import { inviteShareText } from '@podpal/core';
import { useQuery } from '@tanstack/react-query';

import { podApi } from '../../services/api';
import { podKey } from '../../services/queryCache';
import { Button, Sheet, showToast } from '../../ui';

/** The pod's invite code with Share, for any member to pass on. */
export function PodCode({ podId, podName, className }: { podId: string; podName: string; className?: string }) {
  const code = useQuery({ queryKey: podKey(podId, 'invite-code'), queryFn: () => podApi.getInviteCode(podId), retry: false }).data?.invite_code;
  if (!code) return null;

  const share = async () => {
    const text = inviteShareText(podName, code);
    const url = window.location.origin;
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: 'PodPal', text, url });
        return;
      } catch (error) {
        // Closing the share sheet is an answer; anything else falls back to copying
        if ((error as { name?: string } | null)?.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(`${text} ${url}`);
      showToast('Invite copied');
    } catch (error) {
      console.error('Error copying invite:', error);
      showToast("Couldn't copy the invite");
    }
  };

  return (
    <div className={className ? `home-pod__code ${className}` : 'home-pod__code'}>
      <span className="home-pod__code-text" aria-label={`Invite code ${code}`}>
        {code}
      </span>
      <Button variant="secondary" size="s" icon="share" onClick={share}>
        Share
      </Button>
    </div>
  );
}

/** Holding the Play disc: the current pod's code, wherever you are. */
export function PodCodeSheet({ open, podId, podName, onClose }: { open: boolean; podId: string; podName: string; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title={podName}>
      <PodCode podId={podId} podName={podName} className="mt-0" />
    </Sheet>
  );
}
