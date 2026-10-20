/** Pending pod invites with accept / decline (port of web's PodInvitesModal) */
import type { PendingPodInvite } from '@podpal/api-client';
import { Alert, Text, View } from 'react-native';

import { PlayerAvatar } from '@/components/display/PlayerAvatar';
import { apiErrorMessage } from '@/features/manage/apiError';
import { confirmDestructive } from '@/features/manage/confirm';
import { manageStyles, PillButton } from '@/features/manage/parts';
import { useInviteResponses } from '@/features/manage/pods/podMutations';
import { useSwitchPod } from '@/features/manage/podSwitch';
import { useAuth } from '@/lib/auth/AuthProvider';

const showError = (title: string) => (error: unknown) => Alert.alert(title, apiErrorMessage(error, 'Try again.'));

export function InviteList({ invites }: { invites: PendingPodInvite[] }) {
  const { player } = useAuth();
  const { accept, decline } = useInviteResponses();
  const switchPod = useSwitchPod();
  const busy = accept.isPending || decline.isPending || switchPod.isPending;

  const onAccept = (invite: PendingPodInvite) =>
    accept.mutate(
      { path: { invite_id: invite.id } },
      {
        onSuccess: (result) => {
          // Joining a first pod makes it current, as web does
          if (!player?.current_pod_id) switchPod.mutate({ query: { pod_id: result.pod_id } });
        },
        onError: showError("Couldn't accept invite"),
      },
    );

  return (
    <>
      {invites.map((invite) => (
        <View key={invite.id} style={manageStyles.row}>
          <PlayerAvatar name={invite.pod_name} size={40} />
          <View style={manageStyles.grow}>
            <Text style={manageStyles.name} numberOfLines={1}>
              {invite.pod_name}
            </Text>
            <Text style={manageStyles.sub} numberOfLines={1}>
              from {invite.inviter_name}
            </Text>
          </View>
          <View style={manageStyles.actions}>
            <PillButton label="Join" tone="success" disabled={busy} onPress={() => onAccept(invite)} />
            <PillButton
              label="Decline"
              tone="danger"
              disabled={busy}
              onPress={() =>
                confirmDestructive(`Decline ${invite.pod_name}?`, 'Decline', () =>
                  decline.mutate({ path: { invite_id: invite.id } }, { onError: showError("Couldn't decline invite") }),
                )
              }
            />
          </View>
        </View>
      ))}
    </>
  );
}
