/** Events: the pod's tournaments and drafts as cards, newest first, and the way to make one. */
import { decksGetAllDecksOptions } from '@podpal/api-client/query';
import { useQuery } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { useMemo } from 'react';

import { EventCard } from '@/features/events/EventCard';
import { LoadingBlock } from '@/features/events/parts';
import { usePodEvents } from '@/features/events/queries';
import { usePullToRefresh } from '@/features/stats/usePullToRefresh';
import { useAuth } from '@/lib/auth/AuthProvider';
import { makeStyles } from '@/theme';
import { Button, EmptyState, IconButton, Screen } from '@/ui';

export function EventsList() {
  const styles = useStyles();
  const { player } = useAuth();
  const podId = player?.current_pod_id;
  const events = usePodEvents(podId);
  // The pod's decks stand in on the card of an event nobody has brought a deck to yet
  const decks = useQuery({ ...decksGetAllDecksOptions(), enabled: !!podId });
  const { refreshing, onRefresh } = usePullToRefresh([events]);

  const fallbackArt = useMemo(() => {
    const artOf = new Map<string, string>();
    for (const deck of decks.data ?? []) {
      if (!deck.disabled && deck.commander_image_url && !artOf.has(deck.player_id)) artOf.set(deck.player_id, deck.commander_image_url);
    }
    return (playerId: string) => artOf.get(playerId);
  }, [decks.data]);

  const hasEvents = (events.data?.length ?? 0) > 0;

  return (
    <>
      <Stack.Screen
        options={{
          title: 'Events',
          headerRight: podId && hasEvents ? () => <IconButton icon="plus" label="Create event" href="/events/new" /> : undefined,
        }}
      />
      <Screen refreshing={refreshing} onRefresh={podId ? onRefresh : undefined}>
        {!podId ? (
          <EmptyState icon="users" title="No pod yet" style={styles.empty}>
            <Button size="s" href="/pod/new">
              Start a pod
            </Button>
          </EmptyState>
        ) : events.isPending ? (
          <LoadingBlock />
        ) : events.isError && !events.data ? (
          <EmptyState icon="events" title="Events didn't load" style={styles.empty}>
            <Button size="s" onPress={() => void events.refetch()}>
              Try again
            </Button>
          </EmptyState>
        ) : !hasEvents ? (
          <EmptyState icon="events" title="No events yet" style={styles.empty}>
            <Button size="s" href="/events/new">
              Create event
            </Button>
          </EmptyState>
        ) : (
          events.data?.map((event) => <EventCard key={event.id} event={event} myId={player?.id} fallbackArt={fallbackArt} />)
        )}
      </Screen>
    </>
  );
}

const useStyles = makeStyles(({ space }) => ({
  empty: { marginTop: space[4] },
}));
