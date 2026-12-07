/**
 * Settings, under Me: the theme, your profile and pods, games still to sync, your account,
 * the legal pages, the version, sign out. The route is `src/app/(tabs)/me/settings.tsx`.
 */
import { podsGetUserPodsOptions } from '@podpal/api-client/query';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { Alert, View } from 'react-native';

import { UnsyncedGamesSheet, useUnsyncedGames } from '@/components/shell/UnsyncedGames';
import { apiErrorMessage } from '@/features/manage/apiError';
import { shareAccountExport } from '@/features/manage/exportAccount';
import { usePendingCounts } from '@/features/manage/queries';
import { useAuth } from '@/lib/auth/AuthProvider';
import { API_URL, APP_VERSION } from '@/lib/config';
import { makeStyles, useTheme, type ThemePreference } from '@/theme';
import { Button, Field, Group, Row, Screen, Segmented } from '@/ui';

const THEMES: { value: ThemePreference; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'night', label: 'Night' },
  { value: 'day', label: 'Day' },
];

export function SettingsScreen() {
  const styles = useStyles();
  const { preference, setPreference } = useTheme();
  const { player, signOut, deleteAccount } = useAuth();
  const queryClient = useQueryClient();
  const pods = useQuery(podsGetUserPodsOptions());
  const { pendingInvites } = usePendingCounts();
  const queue = useUnsyncedGames();
  const [showUnsynced, setShowUnsynced] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [exporting, setExporting] = useState(false);

  const currentPod = pods.data?.find((pod) => pod.id === player?.current_pod_id);

  const exportData = async () => {
    setExporting(true);
    try {
      await shareAccountExport(queryClient);
    } catch (e) {
      Alert.alert('Export failed', apiErrorMessage(e, e instanceof Error && e.message ? e.message : 'Try again.'));
    } finally {
      setExporting(false);
    }
  };

  const confirmDelete = () => {
    Alert.alert('Delete your account?', "This can't be undone.", [
      { text: 'Keep Account', style: 'cancel' },
      {
        text: 'Delete Permanently',
        style: 'destructive',
        onPress: async () => {
          setDeleting(true);
          try {
            await deleteAccount();
          } catch {
            setDeleting(false);
            Alert.alert('Delete failed', 'Check your connection and try again.');
          }
        },
      },
    ]);
  };

  return (
    <Screen contentStyle={styles.content}>
      <Field label="Theme">
        <Segmented options={THEMES} value={preference} onChange={setPreference} label="Theme" />
      </Field>

      <Group>
        <Row plain title="Edit profile" chevron href="/me/profile" />
        <Row plain title="Pods" value={currentPod?.name} chevron href="/pods" />
        {pendingInvites > 0 ? <Row plain title="Invites" value={pendingInvites} chevron href="/invites" /> : null}
      </Group>

      <Group>
        <Row plain title="Unsynced games" value={queue.pending.length} chevron onPress={() => setShowUnsynced(true)} />
      </Group>

      <Group>
        <Row plain title="Export data" chevron onPress={() => void exportData()} disabled={exporting || deleting} />
        <Row plain title="Privacy" chevron onPress={() => void WebBrowser.openBrowserAsync(`${API_URL}/privacy`)} />
        <Row plain title="Terms" chevron onPress={() => void WebBrowser.openBrowserAsync(`${API_URL}/terms`)} />
        <Row plain title="Version" value={APP_VERSION} />
      </Group>

      <View style={styles.account}>
        <Button variant="secondary" onPress={() => void signOut()} disabled={deleting}>
          Sign out
        </Button>
        <Button variant="danger" onPress={confirmDelete} loading={deleting}>
          Delete account
        </Button>
      </View>

      <UnsyncedGamesSheet open={showUnsynced} onClose={() => setShowUnsynced(false)} queue={queue} />
    </Screen>
  );
}

const useStyles = makeStyles(({ space }) => ({
  content: { paddingTop: space[4], gap: space[6] },
  account: { gap: space[3] },
}));
