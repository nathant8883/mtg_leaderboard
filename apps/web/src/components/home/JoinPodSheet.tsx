import { formatInviteCode, INVITE_CODE_LENGTH } from '@podpal/core';
import { useRef, useState, type FormEvent } from 'react';

import { podApi } from '../../services/api';
import { Button, CodeInput, Sheet, showToast } from '../../ui';
import { apiDetail, apiStatus } from './apiDetail';
import { useEnterPod } from './useEnterPod';

const ERROR_ID = 'home-join-error';

export interface JoinPodSheetProps {
  open: boolean;
  onClose: () => void;
}

/** Join a pod: the invite code a box a character, then Join. The pod joined becomes the current one. */
export function JoinPodSheet({ open, onClose }: JoinPodSheetProps) {
  return (
    <Sheet open={open} onClose={onClose} title="Join a pod">
      {open ? <JoinPodForm onJoined={onClose} /> : null}
    </Sheet>
  );
}

function JoinPodForm({ onJoined }: { onJoined: () => void }) {
  const enterPod = useEnterPod();
  const [code, setCode] = useState('');
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const field = useRef<HTMLInputElement>(null);

  const complete = code.length === INVITE_CODE_LENGTH;

  const join = async (event: FormEvent) => {
    event.preventDefault();
    if (!complete || joining) return;
    try {
      setJoining(true);
      setError(null);
      const joined = await podApi.joinWithCode(formatInviteCode(code));
      showToast(`Joined ${joined.pod_name}`);
      await enterPod(joined.pod_id);
      onJoined();
    } catch (err) {
      console.error('Error joining with code:', err);
      setError(apiStatus(err) === 404 ? 'No pod has this code' : (apiDetail(err) ?? "Couldn't join"));
      setJoining(false);
      // The field was disabled while joining, which dropped the focus it had
      requestAnimationFrame(() => field.current?.focus());
    }
  };

  return (
    <form className="home-podform" onSubmit={join} noValidate>
      <div className="home-podform__code">
        <CodeInput
          ref={field}
          length={INVITE_CODE_LENGTH}
          value={code}
          onChange={(next) => {
            setCode(next);
            setError(null);
          }}
          invalid={error != null}
          disabled={joining}
          aria-label="Invite code"
          aria-describedby={error ? ERROR_ID : undefined}
          enterKeyHint="go"
          data-autofocus
        />
        {error ? (
          <span id={ERROR_ID} className="home-podform__error" role="alert">
            {error}
          </span>
        ) : null}
      </div>
      <Button type="submit" block disabled={!complete || joining}>
        Join
      </Button>
    </form>
  );
}
