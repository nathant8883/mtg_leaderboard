import { spacing } from '@podpal/tokens';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { AppText, Button, Card, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth/AuthProvider';
import { API_URL, APP_VERSION } from '@/lib/config';

export default function MeScreen() {
  const { player, signOut, deleteAccount } = useAuth();
  const [busy, setBusy] = useState(false);

  const confirmDelete = () => {
    Alert.alert("Delete your account?", "This can't be undone.", [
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
      <AppText variant="title">{player?.name}</AppText>
      {player?.email && <AppText variant="muted">{player.email}</AppText>}

      <Card>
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
  footer: { flexDirection: 'row', justifyContent: 'center', gap: spacing.md },
  version: { textAlign: 'center' },
});
