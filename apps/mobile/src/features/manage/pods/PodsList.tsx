/**
 * The pod switcher: your pods with the current one checked, New pod, All pods for whoever manages more than one, and any invites waiting.
 * Pressing another pod switches to it; pressing the current one opens its page. `PodsSheet`
 * is the sheet home's header opens; `PodsList` is the same list for the Pods page.
 */
import { podsGetPendingInvitesOptions } from '@podpal/api-client/query';
import { hasAllPods, podPlayersLabel } from '@podpal/core';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';

import { PodAvatar } from '@/features/admin/parts';
import { apiErrorMessage } from '@/features/manage/apiError';
import { InviteList } from '@/features/manage/pods/InviteList';
import { useUserPods } from '@/features/manage/pods/userPods';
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
  const { pods } = useUserPods();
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
        {pods.map((pod) => {
          const current = pod.id === player?.current_pod_id;
          return (
            <Row
              key={pod.id}
              flush={onSheet}
              leading={<PodAvatar name={pod.name} src={pod.custom_image} />}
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
        {hasAllPods(player, pods) ? (
          <Row
            flush={onSheet}
            leading={
              <Avatar name="All pods" tone="plain" decorative>
                <Icon name="grid" size={20} />
              </Avatar>
            }
            title="All pods"
            chevron
            onPress={() => {
              onDone?.();
              router.push('/all-pods');
            }}
            testID="pods-all"
          />
        ) : null}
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
