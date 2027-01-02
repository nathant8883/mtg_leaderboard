import { inviteShareText, joinLink } from '@podpal/core';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';

import { podApi } from '../../services/api';
import { podKey } from '../../services/queryCache';
import { Button, IconButton, Sheet, showToast } from '../../ui';
import { PodQr } from './PodQr';

const usePodCode = (podId: string) =>
  useQuery({ queryKey: podKey(podId, 'invite-code'), queryFn: () => podApi.getInviteCode(podId), retry: false }).data?.invite_code;

interface PodCodeProps {
  podId: string;
  podName: string;
  className?: string;
  /** The QR button. Not on the QR's own sheet. */
  qr?: boolean;
}

/** The pod's invite code, with its QR code and Share, for any member to pass on. */
export function PodCode({ podId, podName, className, qr = true }: PodCodeProps) {
  const code = usePodCode(podId);
  const [showing, setShowing] = useState(false);
  if (!code) return null;

  const share = async () => {
    const text = inviteShareText(podName, code);
    const url = joinLink(window.location.origin, code);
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
      <span className="home-pod__code-acts">
        {qr ? <IconButton icon="qr" label="QR code" size="s" iconSize={18} className="home-pod__code-qr" onClick={() => setShowing(true)} /> : null}
        <Button variant="secondary" size="s" icon="share" onClick={share}>
          Share
        </Button>
      </span>
      {qr ? <PodCodeSheet open={showing} podId={podId} podName={podName} onClose={() => setShowing(false)} /> : null}
    </div>
  );
}

/** The pod's QR code over its code: held up across the table. Also from holding the Play disc. */
export function PodCodeSheet({ open, podId, podName, onClose }: { open: boolean; podId: string; podName: string; onClose: () => void }) {
  const code = usePodCode(podId);
  return (
    <Sheet open={open} onClose={onClose} title={podName}>
      {code ? <PodQr text={joinLink(window.location.origin, code)} label={`QR code for ${podName}`} /> : null}
      <PodCode podId={podId} podName={podName} className="mt-4" qr={false} />
    </Sheet>
  );
}
