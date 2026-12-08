/**
 * Events: the pod's game nights still to come first, then past nights, tournaments and drafts
 * as cards, latest first, and the way to make either.
 */
import { decksGetAllDecksOptions } from '@podpal/api-client/query';
import { nightsAndEvents } from '@podpal/core';
import { useQuery } from '@tanstack/react-query';
import { router, Stack } from 'expo-router';
import { useMemo, useState } from 'react';

import { EventCard } from '@/features/events/EventCard';
import { usePodEvents } from '@/features/events/queries';
import { NightCard } from '@/features/nights/NightCard';
import { usePodNights } from '@/features/nights/queries';
import { usePullToRefresh } from '@/features/stats/usePullToRefresh';
import { useAuth } from '@/lib/auth/AuthProvider';
import { makeStyles } from '@/theme';
import { Button, EmptyState, Group, Icon, IconButton, Loading, Row, Screen, Sheet } from '@/ui';

export function EventsList() {
  const styles = useStyles();
  const { player } = useAuth();
  const podId = player?.current_pod_id;
  const events = usePodEvents(podId);
  const nights = usePodNights(podId);
  const [choosing, setChoosing] = useState(false);
  // The pod's decks stand in on the card of an event nobody has brought a deck to yet
  const decks = useQuery({ ...decksGetAllDecksOptions(), enabled: !!podId });
  const { refreshing, onRefresh } = usePullToRefresh([events, nights]);

  const fallbackArt = useMemo(() => {
    const artOf = new Map<string, string>();
    for (const deck of decks.data ?? []) {
      if (!deck.disabled && deck.commander_image_url && !artOf.has(deck.player_id)) artOf.set(deck.player_id, deck.commander_image_url);
    }
    return (playerId: string) => artOf.get(playerId);
  }, [decks.data]);

  const items = useMemo(() => nightsAndEvents(nights.data ?? [], events.data ?? []), [nights.data, events.data]);
  const hasEvents = items.length > 0;
  const pending = events.isPending || nights.isPending;
  const failed = events.isError && !events.data && nights.isError && !nights.data;

  const make = (href: '/events/nights/new' | '/events/new') => {
    setChoosing(false);
    router.push(href);
  };

  return (
    <>
      <Stack.Screen
        options={{
          title: 'Events',
          headerRight: podId && hasEvents ? () => <IconButton icon="plus" label="New" onPress={() => setChoosing(true)} /> : undefined,
        }}
      />
      <Screen refreshing={refreshing} onRefresh={podId ? onRefresh : undefined}>
        {!podId ? (
          <EmptyState icon="users" title="No pod yet" style={styles.empty}>
            <Button size="s" href="/pod/new">
              Start a pod
            </Button>
          </EmptyState>
        ) : pending ? (
          <Loading />
        ) : failed ? (
          <EmptyState icon="events" title="Events didn't load" style={styles.empty}>
            <Button size="s" onPress={() => void Promise.all([events.refetch(), nights.refetch()])}>
              Try again
            </Button>
          </EmptyState>
        ) : !hasEvents ? (
          <EmptyState icon="events" title="No events yet" style={styles.empty}>
            <Button size="s" onPress={() => setChoosing(true)}>
              New
            </Button>
          </EmptyState>
        ) : (
          items.map((item) =>
            item.kind === 'night' ? (
              <NightCard key={item.key} night={item.night} myId={player?.id} style={styles.night} />
            ) : (
              <EventCard key={item.key} event={item.event} myId={player?.id} fallbackArt={fallbackArt} />
            ),
          )
        )}
      </Screen>
      <Sheet open={choosing} onClose={() => setChoosing(false)} title="New">
        <Group plain>
          <Row flush plain leading={<Icon name="calendar" size={20} />} title="Game night" onPress={() => make('/events/nights/new')} />
          <Row flush plain leading={<Icon name="medal" size={20} />} title="Tournament" onPress={() => make('/events/new')} />
        </Group>
      </Sheet>
    </>
  );
}

const useStyles = makeStyles(({ space }) => ({
  empty: { marginTop: space[4] },
  night: { marginTop: space[4] },
}));
