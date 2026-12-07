import { legacySpacing as spacing } from '@podpal/tokens';
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { ListRow } from '@/components/display/ListRow';
import { PlayerAvatar } from '@/components/display/PlayerAvatar';
import { AppText, Button, Card, Screen } from '@/components/ui';
import { apiErrorMessage } from '@/features/manage/apiError';
import { shareAccountExport } from '@/features/manage/exportAccount';
import { manageStyles } from '@/features/manage/parts';
import { usePendingCounts } from '@/features/manage/queries';
import { useAuth } from '@/lib/auth/AuthProvider';
import { API_URL, APP_VERSION } from '@/lib/config';

export default function MeScreen() {
  const { player, signOut, deleteAccount } = useAuth();
  const queryClient = useQueryClient();
  const { pendingDecks } = usePendingCounts();
  const [busy, setBusy] = useState(false);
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

  const confirmDelete = () => {
    Alert.alert('Delete your account?', "This can't be undone.", [
      { text: 'Keep Account', style: 'cancel' },
      {
        text: 'Delete Permanently',
        style: 'destructive',
        onPress: async () => {
          setBusy(true);
          try {
            await deleteAccount();
          } catch {
            setBusy(false);
            Alert.alert('Delete failed', 'Check your connection and try again.');
          }
        },
      },
    ]);
  };

  return (
    <Screen>
      <View style={manageStyles.row}>
        {player && (
          <PlayerAvatar
            name={player.name}
            customAvatar={player.custom_avatar}
            picture={player.picture}
            avatar={player.avatar}
            size={64}
          />
        )}
        <View style={[manageStyles.grow, styles.identity]}>
          <AppText variant="title" numberOfLines={1}>
            {player?.name}
          </AppText>
          {player?.email && <AppText variant="muted">{player.email}</AppText>}
        </View>
      </View>

      <Card style={styles.rows}>
        <ListRow title="Edit Profile" onPress={() => router.push('/me/profile')} />
        <View style={manageStyles.divider} />
        <ListRow title="My Decks" badge={pendingDecks} onPress={() => router.push('/me/decks')} />
      </Card>

      <Card>
        <Button label="Export Data" variant="secondary" onPress={() => void exportData()} loading={exporting} disabled={busy} />
        <Button label="Sign Out" variant="secondary" onPress={signOut} disabled={busy} />
        <Button label="Delete Account" variant="danger" onPress={confirmDelete} loading={busy} />
      </Card>

      <View style={styles.footer}>
        <Button label="Privacy" variant="ghost" onPress={() => WebBrowser.openBrowserAsync(`${API_URL}/privacy`)} />
        <Button label="Terms" variant="ghost" onPress={() => WebBrowser.openBrowserAsync(`${API_URL}/terms`)} />
      </View>
      <AppText variant="muted" style={styles.version}>
        v{APP_VERSION}
      </AppText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  identity: { gap: 2 },
  rows: { paddingVertical: spacing.xs, gap: 0 },
  footer: { flexDirection: 'row', justifyContent: 'center', gap: spacing.md },
  version: { textAlign: 'center' },
});
