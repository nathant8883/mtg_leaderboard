import { authUpdateProfileMutation } from '@podpal/api-client/query';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { apiErrorMessage } from '@/features/manage/apiError';
import { pickAvatar } from '@/features/manage/pickImage';
import { addKillMessage, KILL_MESSAGE_MAX, MAX_KILL_MESSAGES, NAME_MAX, profileNameError } from '@/features/manage/validation';
import { useAuth } from '@/lib/auth/AuthProvider';
import { makeStyles } from '@/theme';
import { Avatar, avatarSrc, Button, Group, IconButton, Input, Row, Screen, Section, Text, TextField } from '@/ui';

export default function EditProfileScreen() {
  const styles = useStyles();
  const { player, refreshPlayer } = useAuth();
  const queryClient = useQueryClient();
  const [name, setName] = useState(player?.name ?? '');
  const [nameError, setNameError] = useState<string | null>(null);
  // undefined: unchanged, '': remove, data URI: new avatar
  const [avatar, setAvatar] = useState<string | undefined>(undefined);
  const [killMessages, setKillMessages] = useState<string[]>(player?.kill_messages ?? []);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);

  const save = useMutation({
    ...authUpdateProfileMutation(),
    onSuccess: async () => {
      await refreshPlayer();
      // Names and avatars show up across the leaderboards and match history
      await queryClient.invalidateQueries();
      if (router.canGoBack()) router.back();
      else router.replace('/me');
    },
    onError: (e) => setError(apiErrorMessage(e, 'Could not save your profile')),
  });

  const shownAvatar = avatar === undefined ? player?.custom_avatar : avatar || null;

  const choosePhoto = async () => {
    setError(null);
    setPicking(true);
    try {
      const picked = await pickAvatar();
      if (picked) setAvatar(picked);
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : 'Could not read the photo');
    } finally {
      setPicking(false);
    }
  };

  const addDraft = () => {
    const next = addKillMessage(killMessages, draft);
    if (!next) return;
    setKillMessages(next);
    setDraft('');
  };

  const submit = () => {
    const invalid = profileNameError(name);
    setNameError(invalid);
    if (invalid) return;
    setError(null);
    save.mutate({ body: { name: name.trim(), custom_avatar: avatar, kill_messages: killMessages } });
  };

  const saving = save.isPending;
  const busy = saving || picking;

  return (
    <Screen scrollProps={{ keyboardDismissMode: 'on-drag', automaticallyAdjustKeyboardInsets: true }} contentStyle={styles.content}>
      <Stack.Screen options={{ title: 'Edit profile' }} />

      <View style={styles.photo}>
        <Avatar name={name || player?.name || ''} src={avatarSrc(shownAvatar, player?.picture)} size="l" decorative />
        <View style={styles.photoActions}>
          <Button variant="secondary" size="s" onPress={() => void choosePhoto()} disabled={busy}>
            {shownAvatar ? 'Change photo' : 'Upload photo'}
          </Button>
          {!!shownAvatar && (
            <Button variant="danger" size="s" onPress={() => setAvatar('')} disabled={busy}>
              Remove
            </Button>
          )}
        </View>
      </View>

      <TextField
        fieldStyle={styles.name}
        label="Name"
        value={name}
        onChangeText={(value) => {
          setName(value);
          setNameError(profileNameError(value));
        }}
        maxLength={NAME_MAX}
        error={nameError}
        editable={!saving}
        autoCapitalize="words"
        autoCorrect={false}
      />

      <Section title="Knockout messages" aside={`${killMessages.length} of ${MAX_KILL_MESSAGES}`} style={styles.messages}>
        {killMessages.length > 0 && (
          <Group style={styles.list}>
            {killMessages.map((message, index) => (
              <Row
                key={`${index}-${message}`}
                plain
                minHeight={48}
                title={message}
                trailing={
                  <IconButton
                    icon="close"
                    label={`Remove ${message}`}
                    variant="plain"
                    size="s"
                    onPress={() => setKillMessages(killMessages.filter((_, at) => at !== index))}
                    disabled={saving}
                  />
                }
              />
            ))}
          </Group>
        )}
        {killMessages.length < MAX_KILL_MESSAGES && (
          <Input
            accessibilityLabel="New knockout message"
            placeholder="New message"
            value={draft}
            onChangeText={(text) => setDraft(text.slice(0, KILL_MESSAGE_MAX))}
            maxLength={KILL_MESSAGE_MAX}
            returnKeyType="done"
            submitBehavior="submit"
            onSubmitEditing={addDraft}
            editable={!saving}
            trailing={<IconButton icon="plus" label="Add message" variant="plain" size="s" onPress={addDraft} disabled={saving || !draft.trim()} />}
          />
        )}
      </Section>

      {!!error && (
        <Text variant="bodyS" color="signalLoss" accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      )}

      <Button block style={styles.save} onPress={submit} loading={saving} disabled={picking || !!nameError}>
        Save
      </Button>
    </Screen>
  );
}

const useStyles = makeStyles(({ space }) => ({
  content: { paddingTop: space[2] },
  photo: { flexDirection: 'row', alignItems: 'center', gap: space[4] },
  photoActions: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  name: { marginTop: space[5] },
  messages: { marginTop: space[6] },
  list: { marginBottom: space[2] },
  error: { marginTop: space[4] },
  save: { marginTop: space[6] },
}));
