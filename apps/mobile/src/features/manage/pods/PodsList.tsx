/**
 * The pod switcher: your pods with the current one checked, New pod, and any invites waiting.
 * Pressing another pod switches to it; pressing the current one opens its page. `PodsSheet`
 * is the sheet home's header opens; `PodsList` is the same list for the Pods page.
 */
import { podsGetPendingInvitesOptions, podsGetUserPodsOptions } from '@podpal/api-client/query';
import { podPlayersLabel } from '@podpal/core';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';

import { apiErrorMessage } from '@/features/manage/apiError';
import { InviteList } from '@/features/manage/pods/InviteList';
import { useSwitchPod } from '@/features/manage/podSwitch';
import { useAuth } from '@/lib/auth/AuthProvider';
import { useTheme } from '@/theme';
import { Avatar, Group, Icon, Row, Section, Sheet, showToast } from '@/ui';

export interface PodsListProps {
  /** Rows on a sheet: no panel, no side padding. */
  onSheet?: boolean;
  /** A pod was chosen (switched to, or its page opened). */
  onDone?: () => void;
  onNewPod: () => void;
}

export function PodsList({ onSheet = false, onDone, onNewPod }: PodsListProps) {
  const { colors } = useTheme();
  const { player } = useAuth();
  const pods = useQuery(podsGetUserPodsOptions());
  const invites = useQuery(podsGetPendingInvitesOptions());
  // Switching reloads the profile, then every query: nearly all of them belong to the current pod
  const switchPod = useSwitchPod();

  const choose = (podId: string) =>
    switchPod.mutate(
      { query: { pod_id: podId } },
      { onSuccess: () => onDone?.(), onError: (error) => showToast(apiErrorMessage(error, "Couldn't switch pods")) },
    );

  const open = (podId: string) => {
    onDone?.();
    router.push({ pathname: '/pod/[podId]', params: { podId } });
  };

  const waiting = invites.data ?? [];

  return (
    <>
      <Group plain={onSheet}>
        {(pods.data ?? []).map((pod) => {
          const current = pod.id === player?.current_pod_id;
          return (
            <Row
              key={pod.id}
              flush={onSheet}
              leading={<Avatar name={pod.name} src={pod.custom_image} tone={current ? 'accent' : 'default'} decorative />}
              title={pod.name}
              sub={podPlayersLabel(pod.member_count)}
              trailing={current ? <Icon name="check" size={20} color={colors.accent} /> : null}
              accessibilityLabel={`${pod.name}, ${podPlayersLabel(pod.member_count)}${current ? ', current pod' : ''}`}
              disabled={switchPod.isPending}
              onPress={() => (current ? open(pod.id) : choose(pod.id))}
            />
          );
        })}
        <Row
          flush={onSheet}
          leading={
            <Avatar name="New pod" tone="plain" decorative>
              <Icon name="plus" size={20} />
            </Avatar>
          }
          title="New pod"
          onPress={onNewPod}
          testID="pods-new"
        />
      </Group>

      {waiting.length > 0 ? (
        <Section title="Invites">
          <Group plain={onSheet}>
            <InviteList invites={waiting} flush={onSheet} />
          </Group>
        </Section>
      ) : null}
    </>
  );
}

export interface PodsSheetProps {
  open: boolean;
  onClose: () => void;
  /** New pod was pressed. */
  onNewPod: () => void;
}

export function PodsSheet({ open, onClose, onNewPod }: PodsSheetProps) {
  return (
    <Sheet open={open} onClose={onClose} title="Pods" testID="pods-sheet">
      <PodsList onSheet onDone={onClose} onNewPod={onNewPod} />
    </Sheet>
  );
}
