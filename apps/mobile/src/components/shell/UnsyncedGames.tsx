/**
 * Games recorded on this device that have not reached the server yet: what the Track tab
 * listed. `useUnsyncedGames` gives the count for a row; `UnsyncedGamesSheet` lists them with
 * Retry, and Remove on one that failed.
 */
import type { QueuedMatch } from '@podpal/core';
import { useFocusEffect } from 'expo-router';
import { useCallback, useSyncExternalStore } from 'react';
import { Alert } from 'react-native';

import { getQueueStatus, offlineQueue, refreshQueueStatus, subscribeQueueStatus, syncQueue, type QueueStatusSnapshot } from '@/lib/offlineQueue';
import { makeStyles } from '@/theme';
import { Button, EmptyState, Group, IconButton, Row, Sheet, Text } from '@/ui';

/** The queue as it stands, re-read whenever the screen comes into view. */
export function useUnsyncedGames(): QueueStatusSnapshot {
  const queue = useSyncExternalStore(subscribeQueueStatus, getQueueStatus, getQueueStatus);
  useFocusEffect(
    useCallback(() => {
      void refreshQueueStatus();
    }, []),
  );
  return queue;
}

function winnerName(match: QueuedMatch): string {
  return match.metadata.playerSnapshots.find((p) => p.id === match.matchData.winner_player_id)?.name ?? 'Game';
}

function confirmRemove(match: QueuedMatch) {
  Alert.alert('Remove match?', undefined, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Remove', style: 'destructive', onPress: () => void offlineQueue.deleteMatch(match.id).then(refreshQueueStatus) },
  ]);
}

export function UnsyncedGamesSheet({ open, onClose, queue }: { open: boolean; onClose: () => void; queue: QueueStatusSnapshot }) {
  const styles = useStyles();
  const { pending, syncing } = queue;
  return (
    <Sheet open={open} onClose={onClose} title="Unsynced games" contentStyle={styles.body}>
      {pending.length === 0 ? (
        <EmptyState icon="check" title="No unsynced games" />
      ) : (
        <>
          <Group plain>
            {pending.map((match) => (
              <Row
                key={match.id}
                flush
                trailing={
                  match.status === 'error' ? <IconButton icon="close" label="Remove" variant="plain" size="s" onPress={() => confirmRemove(match)} /> : null
                }
              >
                <Text variant="title" numberOfLines={1}>
                  {winnerName(match)}
                </Text>
                <Text variant="bodyS" color="textSecondary">
                  {match.matchData.match_date}
                </Text>
                {match.status === 'error' && match.lastError ? (
                  <Text variant="bodyS" color="signalLoss" numberOfLines={2}>
                    {match.lastError.message}
                  </Text>
                ) : null}
              </Row>
            ))}
          </Group>
          <Button variant="secondary" loading={syncing} onPress={() => void syncQueue()}>
            Retry
          </Button>
        </>
      )}
    </Sheet>
  );
}

const useStyles = makeStyles(({ space }) => ({
  body: { gap: space[4], paddingTop: space[2] },
}));
