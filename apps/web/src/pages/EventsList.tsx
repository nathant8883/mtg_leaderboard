import { useCallback, useEffect, useMemo, useState } from 'react';

import { EventCard } from '../components/events/EventCard';
import { NoPodPlaceholder } from '../components/NoPodPlaceholder';
import { useAuth } from '../contexts/AuthContext';
import { usePod } from '../contexts/PodContext';
import { routes } from '../routes';
import type { Deck, TournamentEvent } from '../services/api';
import { deckApi, eventApi } from '../services/api';
import { Button, EmptyState, IconButton, TopBar } from '../ui';

/** Events: the pod's tournaments and drafts as cards, newest first, and the way to make one. */
export function EventsList() {
  const { currentPlayer, isGuest } = useAuth();
  const { currentPod, loading: podLoading } = usePod();
  const [events, setEvents] = useState<TournamentEvent[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [decks, setDecks] = useState<Deck[]>([]);

  const podId = currentPod?.id;
  const canCreate = !isGuest && Boolean(currentPod);

  const load = useCallback(async () => {
    if (!podId) {
      setEvents([]);
      return;
    }
    try {
      setFailed(false);
      setEvents(await eventApi.getByPod(podId));
    } catch (err) {
      console.error('Error loading events:', err);
      setFailed(true);
    }
  }, [podId]);

  useEffect(() => {
    setEvents(null);
    load();
  }, [load]);

  // The pod's decks stand in on the card of an event nobody has brought a deck to yet
  useEffect(() => {
    if (!podId) return;
    let stale = false;
    deckApi
      .getAll()
      .then((data) => {
        if (!stale) setDecks(data);
      })
      .catch((err) => console.error('Error loading decks:', err));
    return () => {
      stale = true;
    };
  }, [podId]);

  const fallbackArt = useMemo(() => {
    const artOf = new Map<string, string>();
    for (const deck of decks) {
      if (!deck.disabled && deck.commander_image_url && !artOf.has(deck.player_id)) artOf.set(deck.player_id, deck.commander_image_url);
    }
    return (playerId: string) => artOf.get(playerId);
  }, [decks]);

  if (!isGuest && currentPlayer && !currentPod && !podLoading) {
    return <NoPodPlaceholder />;
  }

  // No pod yet is not "no events": wait for the pod before saying so
  const loading = podLoading || (events === null && !failed);
  const hasEvents = (events?.length ?? 0) > 0;

  return (
    <>
      <TopBar
        title="Events"
        actions={canCreate && hasEvents ? <IconButton icon="plus" label="Create event" to={routes.eventCreate()} /> : undefined}
      />

      {loading && (
        <div className="games-loading" role="status" aria-label="Loading">
          <span className="pp-spinner" />
        </div>
      )}

      {failed && events === null && (
        <EmptyState className="mt-4" icon="events" title="Events didn't load">
          <Button size="s" onClick={load}>
            Try again
          </Button>
        </EmptyState>
      )}

      {!loading && events !== null && !hasEvents && (
        <EmptyState className="mt-4" icon="events" title="No events yet">
          {canCreate ? (
            <Button size="s" to={routes.eventCreate()}>
              Create event
            </Button>
          ) : null}
        </EmptyState>
      )}

      {!loading &&
        events?.map((event) => (
          <EventCard key={event.id} event={event} myId={currentPlayer?.id} fallbackArt={fallbackArt} />
        ))}
    </>
  );
}
