/**
 * Settings, under Me: the theme, notifications, your profile, How PodPal works, your linked Discord, games still to sync, Admin (superusers), your
 * data, the legal pages, the version, sign out and delete account. Pods and invites are on home's header. The route is `src/app/(tabs)/me/settings.tsx`.
 */
import { podsGetUserPodsOptions } from '@podpal/api-client/query';
import { LEARN_TITLE } from '@podpal/core';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { Alert, View } from 'react-native';

import { UnsyncedGamesSheet, useUnsyncedGames } from '@/components/shell/UnsyncedGames';
import { apiErrorMessage } from '@/features/manage/apiError';
import { confirmDestructive } from '@/features/manage/confirm';
import { shareAccountExport } from '@/features/manage/exportAccount';
import { DiscordAccount, NotificationsSwitch } from '@/features/nights/SettingsRows';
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
  const myPods = useQuery({ ...podsGetUserPodsOptions(), enabled: !!player });
  const adminOfAPod = Boolean(myPods.data?.some((pod) => pod.is_admin));
  const queue = useUnsyncedGames();
  const [showUnsynced, setShowUnsynced] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [exporting, setExporting] = useState(false);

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

  const confirmDelete = () =>
    confirmDestructive('Delete your account?', 'Delete', () => {
      setDeleting(true);
      deleteAccount().catch(() => {
        setDeleting(false);
        Alert.alert('Delete failed', 'Check your connection and try again.');
      });
    });

  return (
    <Screen contentStyle={styles.content}>
      <Field label="Theme">
        <Segmented options={THEMES} value={preference} onChange={setPreference} label="Theme" />
      </Field>

      <NotificationsSwitch />

      <Group>
        <Row plain title="Edit profile" chevron href="/me/profile" />
        {player ? <Row plain title="Customize" chevron href="/me/customize" /> : null}
        {player ? <Row plain title={LEARN_TITLE} chevron href="/learn" /> : null}
      </Group>

      <DiscordAccount />

      <Group>
        <Row plain title="Unsynced games" value={queue.pending.length} chevron onPress={() => setShowUnsynced(true)} />
      </Group>

      <Group>
        {player?.is_superuser || adminOfAPod ? <Row plain title="Admin" chevron href="/admin" /> : null}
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
