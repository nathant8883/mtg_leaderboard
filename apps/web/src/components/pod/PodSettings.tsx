import type { PodAccess } from '@podpal/core';
import { useState } from 'react';

import type { Pod } from '../../services/api';
import { Group, Icon, Row, Switch } from '../../ui';
import { PodDiscord } from '../nights/PodDiscord';
import { SavedField } from './SavedField';
import type { PodChanges } from './savePod';

export interface PodSettingsProps {
  pod: Pod;
  access: PodAccess;
  /** Changes the pod; false when it could not be (said already). */
  onSave: (changes: PodChanges) => Promise<boolean>;
  /** Back from adding the Discord bot: open the channel list. */
  pickChannel: boolean;
  onPicked: () => void;
}

/** A pod's Settings tab: its name and description, Discord and, for a site admin, Pod Pal Plus. */
export function PodSettings({ pod, access, onSave, pickChannel, onPicked }: PodSettingsProps) {
  const [plus, setPlus] = useState(Boolean(pod.plus));

  const switchPlus = async (on: boolean) => {
    setPlus(on);
    if (!(await onSave({ plus: on }))) setPlus(!on);
  };

  return (
    <>
      <div className="home-pod__fields">
        <SavedField label="Name" value={pod.name} required onSave={(name) => onSave({ name })} autoComplete="off" />
        <SavedField label="Description" value={pod.description ?? ''} onSave={(description) => onSave({ description })} autoComplete="off" />
      </div>
      <PodDiscord podId={pod.id!} pick={pickChannel} onPicked={onPicked} />
      {access.site ? (
        <Group className="mt-3.5">
          <Row className="admin-setting" leading={<Icon name="star" size={20} className="admin-lead" />}>
            <Switch label="Pod Pal Plus" checked={plus} onChange={(on) => void switchPlus(on)} className="admin-switch" />
          </Row>
        </Group>
      ) : null}
    </>
  );
}
