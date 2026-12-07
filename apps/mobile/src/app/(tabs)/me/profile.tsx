import { authUpdateProfileMutation } from '@podpal/api-client/query';
import { legacyColors as colors, legacySpacing as spacing } from '@podpal/tokens';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router, Stack } from 'expo-router';
import { X } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { PlayerAvatar } from '@/components/display/PlayerAvatar';
import { Section } from '@/components/display/Section';
import { TextField } from '@/components/display/TextField';
import { Button } from '@/components/ui';
import { apiErrorMessage } from '@/features/manage/apiError';
import { ErrorText, FormScroll, manageStyles, PillButton } from '@/features/manage/parts';
import { pickAvatar } from '@/features/manage/pickImage';
import {
  addKillMessage,
  KILL_MESSAGE_MAX,
  MAX_KILL_MESSAGES,
  NAME_MAX,
  profileNameError,
} from '@/features/manage/validation';
import { useAuth } from '@/lib/auth/AuthProvider';

export default function EditProfileScreen() {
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
      router.back();
    },
    onError: (e) => setError(apiErrorMessage(e, "Couldn't save profile")),
  });

  const shownAvatar = avatar === undefined ? player?.custom_avatar : avatar || null;

  const choosePhoto = async () => {
    setError(null);
    setPicking(true);
    try {
      const picked = await pickAvatar();
      if (picked) setAvatar(picked);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't load that photo");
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

  const busy = save.isPending || picking;

  return (
    <>
      <Stack.Screen options={{ title: 'Edit Profile' }} />
      <FormScroll>
        <View style={styles.avatarRow}>
          <PlayerAvatar
            name={name || player?.name || '?'}
            customAvatar={shownAvatar}
            picture={player?.picture}
            avatar={player?.avatar}
            size={88}
          />
          <View style={styles.avatarActions}>
            <PillButton label="Choose Photo" tone="primary" onPress={() => void choosePhoto()} disabled={busy} />
            {!!shownAvatar && <PillButton label="Remove" tone="danger" onPress={() => setAvatar('')} disabled={busy} />}
          </View>
        </View>

        <TextField
          label="Name"
          value={name}
          onChangeText={(value) => {
            setName(value);
            setNameError(profileNameError(value));
          }}
          maxLength={NAME_MAX}
          error={nameError}
          editable={!save.isPending}
          autoCapitalize="words"
        />

        <Section title={`Kill Messages (${killMessages.length}/${MAX_KILL_MESSAGES})`}>
          {killMessages.map((message, index) => (
            <View key={`${index}-${message}`} style={manageStyles.row}>
              <Text style={[manageStyles.grow, styles.message]}>{message}</Text>
              <Pressable
                onPress={() => setKillMessages(killMessages.filter((_, i) => i !== index))}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel={`Remove ${message}`}
                disabled={save.isPending}
              >
                <X color={colors.textMuted} size={18} />
              </Pressable>
            </View>
          ))}
          {killMessages.length < MAX_KILL_MESSAGES && (
            <View style={[manageStyles.row, styles.addRow]}>
              <View style={manageStyles.grow}>
                <TextField
                  value={draft}
                  onChangeText={(text) => setDraft(text.slice(0, KILL_MESSAGE_MAX))}
                  placeholder="Add a kill message"
                  maxLength={KILL_MESSAGE_MAX}
                  returnKeyType="done"
                  submitBehavior="submit"
                  onSubmitEditing={addDraft}
                  editable={!save.isPending}
                />
              </View>
              <PillButton label="Add" onPress={addDraft} disabled={!draft.trim() || save.isPending} />
            </View>
          )}
          {draft.length > 0 && <Text style={styles.counter}>{`${draft.length}/${KILL_MESSAGE_MAX}`}</Text>}
        </Section>

        <ErrorText>{error}</ErrorText>
        <Button label="Save" onPress={submit} loading={save.isPending} disabled={picking || !!nameError} />
      </FormScroll>
    </>
  );
}

const styles = StyleSheet.create({
  avatarRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  avatarActions: { gap: spacing.sm, alignItems: 'flex-start' },
  message: { color: colors.textBody },
  addRow: { alignItems: 'center' },
  counter: { color: colors.textMuted, fontSize: 12, alignSelf: 'flex-end' },
});
