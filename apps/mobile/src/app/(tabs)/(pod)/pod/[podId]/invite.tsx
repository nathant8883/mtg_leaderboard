import { playersSearchPlayersOptions, podsGetPodMembersOptions } from '@podpal/api-client/query';
import { legacyColors as colors } from '@podpal/tokens';
import { useQuery } from '@tanstack/react-query';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import { PlayerAvatar } from '@/components/display/PlayerAvatar';
import { SegmentedControl } from '@/components/display/SegmentedControl';
import { TextField } from '@/components/display/TextField';
import { Button, EmptyState } from '@/components/ui';
import { apiErrorMessage } from '@/features/manage/apiError';
import { ErrorText, FormScroll, manageStyles, PillButton } from '@/features/manage/parts';
import { useInvite } from '@/features/manage/pods/podMutations';
import { useDebouncedValue } from '@/features/manage/queries';
import { isEmail } from '@/features/manage/validation';

const METHODS = [
  { value: 'player', label: 'Player' },
  { value: 'email', label: 'Email' },
] as const;

export default function InviteScreen() {
  const { podId } = useLocalSearchParams<{ podId: string }>();
  const [method, setMethod] = useState<'player' | 'email'>('player');
  const invite = useInvite();
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<string[]>([]);

  const send = (query: { invitee_player_id?: string; invitee_email?: string }, key: string, onDone?: () => void) => {
    setError(null);
    invite.mutate(
      { path: { pod_id: podId }, query },
      {
        onSuccess: () => {
          setSent((prev) => [...prev, key]);
          onDone?.();
        },
        onError: (e) => setError(apiErrorMessage(e, "Couldn't send invite")),
      },
    );
  };

  return (
    <>
      <Stack.Screen options={{ title: 'Invite' }} />
      <FormScroll>
        <SegmentedControl
          options={METHODS}
          value={method}
          onChange={(value) => {
            setMethod(value);
            setError(null);
          }}
        />
        {method === 'player' ? (
          <PlayerSearch podId={podId} sent={sent} busy={invite.isPending} onInvite={(id) => send({ invitee_player_id: id }, id)} />
        ) : (
          <EmailInvite sent={sent} busy={invite.isPending} onInvite={(email, done) => send({ invitee_email: email }, email, done)} />
        )}
        <ErrorText>{error}</ErrorText>
      </FormScroll>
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
  onInvite: (playerId: string) => void;
}) {
  const [text, setText] = useState('');
  const q = useDebouncedValue(text.trim(), 300);
  const members = useQuery(podsGetPodMembersOptions({ path: { pod_id: podId } }));
  const search = useQuery({ ...playersSearchPlayersOptions({ query: { q } }), enabled: q.length >= 2 });
  const memberIds = new Set((members.data ?? []).map((m) => m.player_id));
  const results = (search.data ?? []).filter((p) => !memberIds.has(p.id));

  return (
    <>
      <TextField value={text} onChangeText={setText} placeholder="Search players" autoCorrect={false} autoFocus />
      {q.length >= 2 &&
        (search.isFetching && !search.data ? (
          <ActivityIndicator color={colors.primary} />
        ) : results.length === 0 ? (
          <EmptyState title="No players found" />
        ) : (
          results.map((p) => {
            const invited = sent.includes(p.id);
            return (
              <View key={p.id} style={manageStyles.row}>
                <PlayerAvatar name={p.name} customAvatar={p.custom_avatar} picture={p.picture} avatar={p.avatar} size={40} />
                <Text style={[manageStyles.name, manageStyles.grow]} numberOfLines={1}>
                  {p.name}
                </Text>
                <PillButton
                  label={invited ? 'Invited' : 'Invite'}
                  tone={invited ? 'success' : 'primary'}
                  disabled={invited || busy}
                  onPress={() => onInvite(p.id)}
                />
              </View>
            );
          })
        ))}
    </>
  );
}

function EmailInvite({
  sent,
  busy,
  onInvite,
}: {
  sent: string[];
  busy: boolean;
  onInvite: (email: string, done: () => void) => void;
}) {
  const [email, setEmail] = useState('');
  const [last, setLast] = useState<string | null>(null);
  const valid = isEmail(email);

  return (
    <>
      <TextField
        value={email}
        onChangeText={(value) => {
          setEmail(value);
          setLast(null);
        }}
        placeholder="name@example.com"
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        autoFocus
      />
      <Button
        label={last && sent.includes(last) ? 'Sent' : 'Send Invite'}
        disabled={!valid}
        loading={busy}
        onPress={() => {
          const trimmed = email.trim();
          onInvite(trimmed, () => {
            setLast(trimmed);
            setEmail('');
          });
        }}
      />
    </>
  );
}
