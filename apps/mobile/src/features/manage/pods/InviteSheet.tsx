/** Invites someone to the pod from one box: a player found by name, or the email address typed in it. Admins only. */
import { playersSearchPlayersOptions, podsGetPodMembersOptions } from '@podpal/api-client/query';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';

import { apiErrorMessage } from '@/features/manage/apiError';
import { PodCode } from '@/features/manage/pods/PodCode';
import { useInvite } from '@/features/manage/pods/podMutations';
import { useDebouncedValue } from '@/features/manage/queries';
import { isEmail } from '@/features/manage/validation';
import { makeStyles } from '@/theme';
import { Avatar, avatarSrc, Button, EmptyState, Group, Input, Row, Sheet, showToast, Spinner } from '@/ui';

export function InviteSheet({ open, onClose, podId, podName }: { open: boolean; onClose: () => void; podId: string; podName: string }) {
  const styles = useStyles();
  return (
    <Sheet open={open} onClose={onClose} title="Invite" contentStyle={styles.sheet} testID="invite-sheet">
      {/* Starts afresh each time it opens */}
      {open ? <InviteForm podId={podId} /> : null}
      <PodCode podId={podId} podName={podName} raised />
    </Sheet>
  );
}

function InviteForm({ podId }: { podId: string }) {
  const styles = useStyles();
  const [text, setText] = useState('');
  const invite = useInvite();
  const [sent, setSent] = useState<string[]>([]);
  const typed = text.trim();
  const email = isEmail(typed) ? typed : null;
  const q = useDebouncedValue(typed, 300);
  const members = useQuery(podsGetPodMembersOptions({ path: { pod_id: podId } }));
  const search = useQuery({ ...playersSearchPlayersOptions({ query: { q } }), enabled: q.length >= 2 && !email });
  const memberIds = new Set((members.data ?? []).map((member) => member.player_id));
  const found = (search.data ?? []).filter((one) => !memberIds.has(one.id));

  const send = (query: { invitee_player_id?: string; invitee_email?: string }, key: string) =>
    invite.mutate(
      { path: { pod_id: podId }, query },
      {
        onSuccess: () => setSent((before) => [...before, key]),
        onError: (problem) => showToast(apiErrorMessage(problem, "Couldn't send the invite")),
      },
    );

  const button = (key: string, name: string, query: Parameters<typeof send>[0]) => {
    const invited = sent.includes(key);
    return (
      <Button
        size="s"
        variant={invited ? 'secondary' : 'primary'}
        icon={invited ? 'check' : undefined}
        iconSize={16}
        disabled={invite.isPending && !invited}
        accessibilityLabel={invited ? `${name} invited` : `Invite ${name}`}
        onPress={invited ? undefined : () => send(query, key)}
      >
        {invited ? 'Invited' : 'Invite'}
      </Button>
    );
  };

  return (
    <>
      <Input
        icon="search"
        value={text}
        onChangeText={setText}
        placeholder="Name or email"
        accessibilityLabel="Name or email"
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoFocus
        style={styles.box}
      />
      {email ? (
        <Group plain style={styles.list}>
          <Row flush leading={<Avatar name={email} decorative />} title={email} trailing={button(email, email, { invitee_email: email })} />
        </Group>
      ) : q.length < 2 ? null : search.isPending ? (
        <Spinner />
      ) : found.length === 0 ? (
        <EmptyState icon="users" title="No players found" style={styles.list} />
      ) : (
        <Group plain style={styles.list}>
          {found.map((one) => (
            <Row
              key={one.id}
              flush
              leading={<Avatar name={one.name} src={avatarSrc(one.custom_avatar, one.picture)} decorative />}
              title={one.name}
              trailing={button(one.id, one.name, { invitee_player_id: one.id })}
            />
          ))}
        </Group>
      )}
    </>
  );
}

const useStyles = makeStyles(({ space }) => ({
  sheet: { paddingBottom: space[4] },
  box: { marginTop: space[2] },
  list: { marginTop: 10 },
}));
