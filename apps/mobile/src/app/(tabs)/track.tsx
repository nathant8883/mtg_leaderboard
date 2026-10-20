import type { QueuedMatch } from '@podpal/core';
import { colors, fontSizes, spacing } from '@podpal/tokens';
import { router, useFocusEffect } from 'expo-router';
import { CloudOff, RefreshCw, Trash2 } from 'lucide-react-native';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';

import { AppText, Button, Card, EmptyState, Screen } from '@/components/ui';
import { clearSavedMatch, loadSavedMatch } from '@/features/tracker/savedMatch';
import { useAuth } from '@/lib/auth/AuthProvider';
import {
  getQueueStatus,
  offlineQueue,
  refreshQueueStatus,
  startQueueAutoSync,
  subscribeQueueStatus,
  syncQueue,
} from '@/lib/offlineQueue';

type Mode = 'new' | 'quick' | 'resume';

function openTracker(mode: Mode) {
  router.push({ pathname: '/tracker', params: { mode } });
}

function winnerName(match: QueuedMatch): string {
  return match.metadata.playerSnapshots.find((p) => p.id === match.matchData.winner_player_id)?.name ?? 'Match';
}

function PendingRow({ match }: { match: QueuedMatch }) {
  const remove = () =>
    Alert.alert('Remove match?', undefined, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => void offlineQueue.deleteMatch(match.id).then(refreshQueueStatus),
      },
    ]);
  return (
    <View style={styles.pendingRow}>
      <View style={styles.grow}>
        <AppText numberOfLines={1}>
          {winnerName(match)} · {match.matchData.match_date}
        </AppText>
        {match.status === 'error' && match.lastError ? (
          <AppText variant="muted" numberOfLines={2} style={styles.errorText}>
            {match.lastError.message}
          </AppText>
        ) : null}
      </View>
      {match.status === 'error' && (
        <Pressable onPress={remove} accessibilityRole="button" accessibilityLabel="Remove" hitSlop={8}>
          <Trash2 color={colors.textMuted} size={18} />
        </Pressable>
      )}
    </View>
  );
}

export default function TrackScreen() {
  const { player } = useAuth();
  const [hasSaved, setHasSaved] = useState(false);
  const queue = useSyncExternalStore(subscribeQueueStatus, getQueueStatus);

  useEffect(() => {
    startQueueAutoSync();
  }, []);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void loadSavedMatch().then((saved) => active && setHasSaved(!!saved));
      void refreshQueueStatus();
      return () => {
        active = false;
      };
    }, []),
  );

  /** A new game replaces the saved one, so confirm first */
  const start = (mode: 'new' | 'quick') => {
    if (!hasSaved) {
      openTracker(mode);
      return;
    }
    Alert.alert('Discard saved game?', undefined, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Discard',
        style: 'destructive',
        onPress: () => void clearSavedMatch().then(() => openTracker(mode)),
      },
    ]);
  };

  const hasPod = !!player?.current_pod_id;
  const pending = queue.pending;

  return (
    <Screen>
      <AppText variant="title">Track</AppText>

      {hasSaved && <Button label="Resume" onPress={() => openTracker('resume')} />}
      {hasPod ? (
        <Button label="New Game" variant={hasSaved ? 'secondary' : 'primary'} onPress={() => start('new')} />
      ) : (
        <EmptyState title="Join or create a pod to record games" />
      )}
      <Button label="Quick Play" variant="secondary" onPress={() => start('quick')} />

      {pending.length > 0 && (
        <Card>
          <View style={styles.syncHeader}>
            <CloudOff color={colors.warning} size={18} />
            <AppText variant="heading" style={styles.grow}>
              {pending.length} unsynced
            </AppText>
            {queue.syncing ? (
              <ActivityIndicator color={colors.primary} />
            ) : (
              <Pressable
                onPress={() => void syncQueue()}
                accessibilityRole="button"
                hitSlop={8}
                style={styles.retry}
              >
                <RefreshCw color={colors.primary} size={18} />
                <AppText style={styles.retryText}>Retry</AppText>
              </Pressable>
            )}
          </View>
          {pending.map((match) => (
            <PendingRow key={match.id} match={match} />
          ))}
        </Card>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  syncHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  grow: { flex: 1 },
  retry: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, minHeight: 44 },
  retryText: { color: colors.primary, fontSize: fontSizes.sm, fontWeight: '600' },
  pendingRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xs },
  errorText: { color: colors.danger },
});
