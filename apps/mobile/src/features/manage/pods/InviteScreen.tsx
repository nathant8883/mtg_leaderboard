/** Invites someone to the pod: a player found by name, or an email address. Admins only. */
import { playersSearchPlayersOptions, podsGetPodMembersOptions } from '@podpal/api-client/query';
import { useQuery } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator } from 'react-native';

import { apiErrorMessage } from '@/features/manage/apiError';
import { useInvite } from '@/features/manage/pods/podMutations';
import { useDebouncedValue } from '@/features/manage/queries';
import { isEmail } from '@/features/manage/validation';
import { useTheme } from '@/theme';
import { Avatar, avatarSrc, Button, EmptyState, Group, Input, Row, Screen, Segmented, showToast, Text, TextField } from '@/ui';

type Method = 'player' | 'email';

const METHODS: { value: Method; label: string }[] = [
  { value: 'player', label: 'Player' },
  { value: 'email', label: 'Email' },
];

export function InviteScreen({ podId }: { podId: string }) {
  const [method, setMethod] = useState<Method>('player');
  const invite = useInvite();
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<string[]>([]);

  const send = (query: { invitee_player_id?: string; invitee_email?: string }, key: string, said: string, onDone?: () => void) => {
    setError(null);
    invite.mutate(
      { path: { pod_id: podId }, query },
      {
        onSuccess: () => {
          setSent((before) => [...before, key]);
          showToast(`Invite sent to ${said}`);
          onDone?.();
        },
        onError: (problem) => setError(apiErrorMessage(problem, "Couldn't send the invite")),
      },
    );
  };

  return (
    <>
      <Stack.Screen options={{ title: 'Invite' }} />
      <Screen form>
        <Segmented
          options={METHODS}
          value={method}
          onChange={(value) => {
            setMethod(value);
            setError(null);
          }}
          label="Invite by"
        />
        {method === 'player' ? (
          <PlayerSearch podId={podId} sent={sent} busy={invite.isPending} onInvite={(id, name) => send({ invitee_player_id: id }, id, name)} />
        ) : (
          <EmailInvite busy={invite.isPending} onInvite={(email, done) => send({ invitee_email: email }, email, email, done)} />
        )}
        {error ? (
          <Text variant="bodyS" color="signalLoss" accessibilityRole="alert">
            {error}
          </Text>
        ) : null}
      </Screen>
    </>
  );
}

function PlayerSearch({
  podId,
  sent,
  busy,
  onInvite,
}: {
  podId: string;
  sent: string[];
  busy: boolean;
  onInvite: (playerId: string, name: string) => void;
}) {
  const { colors } = useTheme();
  const [text, setText] = useState('');
  const q = useDebouncedValue(text.trim(), 300);
  const members = useQuery(podsGetPodMembersOptions({ path: { pod_id: podId } }));
  const search = useQuery({ ...playersSearchPlayersOptions({ query: { q } }), enabled: q.length >= 2 });
  const memberIds = new Set((members.data ?? []).map((member) => member.player_id));
  const results = (search.data ?? []).filter((found) => !memberIds.has(found.id));

  return (
    <>
      <Input icon="search" value={text} onChangeText={setText} placeholder="Search players" accessibilityLabel="Search players" autoCorrect={false} autoFocus />
      {q.length < 2 ? null : search.isFetching && !search.data ? (
        <ActivityIndicator color={colors.textSecondary} />
      ) : results.length === 0 ? (
        <EmptyState icon="users" title="No players found" />
      ) : (
        <Group>
          {results.map((found) => {
            const invited = sent.includes(found.id);
            return (
              <Row
                key={found.id}
                leading={<Avatar name={found.name} src={avatarSrc(found.custom_avatar, found.picture)} decorative />}
                title={found.name}
                trailing={
                  <Button
                    size="s"
                    variant={invited ? 'secondary' : 'primary'}
                    icon={invited ? 'check' : undefined}
                    disabled={invited || busy}
                    accessibilityLabel={invited ? `${found.name} invited` : `Invite ${found.name}`}
                    onPress={() => onInvite(found.id, found.name)}
                  >
                    {invited ? 'Invited' : 'Invite'}
                  </Button>
                }
              />
            );
          })}
        </Group>
      )}
    </>
  );
}

function EmailInvite({ busy, onInvite }: { busy: boolean; onInvite: (email: string, done: () => void) => void }) {
  const [email, setEmail] = useState('');
  return (
    <>
      <TextField
        label="Email"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        autoFocus
      />
      <Button disabled={!isEmail(email)} loading={busy} onPress={() => onInvite(email.trim(), () => setEmail(''))}>
        Send invite
      </Button>
    </>
  );
}
