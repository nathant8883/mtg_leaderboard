/** Pending pod invites as rows, each with Join and a decline button. */
import type { PendingPodInvite } from '@podpal/api-client';
import { View } from 'react-native';

import { apiErrorMessage } from '@/features/manage/apiError';
import { confirmDestructive } from '@/features/manage/confirm';
import { useInviteResponses } from '@/features/manage/pods/podMutations';
import { useSwitchPod } from '@/features/manage/podSwitch';
import { useAuth } from '@/lib/auth/AuthProvider';
import { makeStyles } from '@/theme';
import { Avatar, Button, IconButton, Row, showToast } from '@/ui';

export interface InviteListProps {
  invites: readonly PendingPodInvite[];
  /** No side padding: rows on a sheet. */
  flush?: boolean;
  /** Called once an invite is accepted, with the pod just joined. */
  onJoined?: (podId: string) => void;
}

/** Join and Decline for pod invites: Join accepts (a first pod becomes the current one), Decline asks first. */
export function useInviteAnswers(onJoined?: (podId: string) => void) {
  const { player } = useAuth();
  const { accept, decline } = useInviteResponses();
  const switchPod = useSwitchPod();
  const busy = accept.isPending || decline.isPending || switchPod.isPending;

  const join = async (invite: PendingPodInvite) => {
    try {
      const joined = await accept.mutateAsync({ path: { invite_id: invite.id } });
      showToast(`Joined ${invite.pod_name}`);
      // Joining a first pod makes it the current one
      if (!player?.current_pod_id) await switchPod.mutateAsync({ query: { pod_id: joined.pod_id } });
      onJoined?.(joined.pod_id);
    } catch (error) {
      showToast(apiErrorMessage(error, "Couldn't join"));
    }
  };

  const turnDown = (invite: PendingPodInvite) =>
    confirmDestructive(`Decline ${invite.pod_name}?`, 'Decline', () =>
      decline.mutate(
        { path: { invite_id: invite.id } },
        { onSuccess: () => showToast('Invite declined'), onError: (error) => showToast(apiErrorMessage(error, "Couldn't decline")) },
      ),
    );

  return { join, turnDown, busy };
}

export function InviteList({ invites, flush = false, onJoined }: InviteListProps) {
  const styles = useStyles();
  const { join, turnDown, busy } = useInviteAnswers(onJoined);

  return (
    <>
      {invites.map((invite) => (
        <Row
          key={invite.id}
          flush={flush}
          leading={<Avatar name={invite.pod_name} decorative />}
          title={invite.pod_name}
          sub={invite.inviter_name}
          trailing={
            <View style={styles.answers}>
              <Button size="s" disabled={busy} onPress={() => void join(invite)} accessibilityLabel={`Join ${invite.pod_name}`}>
                Join
              </Button>
              <IconButton icon="close" label={`Decline ${invite.pod_name}`} variant="plain" size="s" disabled={busy} onPress={() => turnDown(invite)} />
            </View>
          }
        />
      ))}
    </>
  );
}

const useStyles = makeStyles(({ space }) => ({
  answers: { flexDirection: 'row', alignItems: 'center', gap: space[1] },
}));
