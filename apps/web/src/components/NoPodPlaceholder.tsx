import { useState } from 'react';

import { Button, EmptyState } from '../ui';
import { CreatePodModal } from './CreatePodModal';

/**
 * What a pod's screens (games, stats, events, seasons) show a signed-in player who has no pod.
 * Home has the welcome screen instead (`home/Welcome`).
 */
export function NoPodPlaceholder() {
  const [creating, setCreating] = useState(false);

  return (
    <>
      <EmptyState className="mt-6" icon="users" title="No pod yet">
        <Button size="s" onClick={() => setCreating(true)}>
          Start a pod
        </Button>
      </EmptyState>

      {creating && <CreatePodModal onClose={() => setCreating(false)} />}
    </>
  );
}
