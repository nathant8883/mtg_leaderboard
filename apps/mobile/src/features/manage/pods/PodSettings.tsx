import type { PodSummary } from '@podpal/api-client';
import type { PodAccess } from '@podpal/core';
import { useState } from 'react';
import { View } from 'react-native';

import { LeadIcon } from '@/features/admin/parts';
import { SavedField } from '@/features/manage/SavedField';
import { PodDiscord } from '@/features/nights/PodDiscord';
import { makeStyles } from '@/theme';
import { Group, Row, Switch } from '@/ui';

export interface PodChanges {
  name?: string;
  description?: string;
  /** Empty takes the picture away. */
  custom_image?: string;
  plus?: boolean;
}

export interface PodSettingsProps {
  pod: PodSummary;
  access: PodAccess;
  /** Changes the pod; false when it could not be (said already). */
  onSave: (changes: PodChanges) => Promise<boolean>;
}

/** A pod's Settings tab: its name and description, Discord and, for a site admin, Pod Pal Plus. */
export function PodSettings({ pod, access, onSave }: PodSettingsProps) {
  const styles = useStyles();
  // Where the switch was put, until that is saved
  const [plus, setPlus] = useState<boolean | null>(null);

  const switchPlus = async (on: boolean) => {
    setPlus(on);
    await onSave({ plus: on });
    setPlus(null);
  };

  return (
    <>
      <View style={styles.fields}>
        <SavedField label="Name" value={pod.name} required onSave={(name) => onSave({ name })} testID="pod-name" />
        <SavedField label="Description" value={pod.description ?? ''} onSave={(description) => onSave({ description })} testID="pod-description" />
      </View>
      <PodDiscord podId={pod.id} style={styles.group} />
      {access.site ? (
        <Group style={styles.group}>
          <Row minHeight={52} leading={<LeadIcon name="star" />}>
            <Switch label="Pod Pal Plus" checked={plus ?? Boolean(pod.plus)} onChange={(on) => void switchPlus(on)} style={styles.switch} />
          </Row>
        </Group>
      ) : null}
    </>
  );
}

const useStyles = makeStyles(({ space }) => ({
  fields: { gap: space[3], marginTop: space[4] },
  group: { marginTop: 14 },
  switch: { minHeight: 0 },
}));
