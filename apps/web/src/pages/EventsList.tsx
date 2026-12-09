import { isAhead } from '@podpal/core';
import { useMemo, useState, type ReactNode } from 'react';

import { EventCard } from '../components/events/EventCard';
import { NightCard } from '../components/nights/NightCard';
import { useNights } from '../components/nights/useNights';
import { NoPodPlaceholder } from '../components/NoPodPlaceholder';
import { useAuth } from '../contexts/AuthContext';
import { usePod } from '../contexts/PodContext';
import { routes } from '../routes';
import { usePodDecks, usePodEvents } from '../hooks/usePodData';
import type { Deck, TournamentEvent } from '../services/api';
import { Button, EmptyState, Icon, IconButton, Loading, Row, Sheet, TopBar } from '../ui';

const NO_EVENTS: TournamentEvent[] = [];
const NO_DECKS: Deck[] = [];

/** When an event or a night happened, for putting them in one list. */
function eventTime(event: TournamentEvent): number {
  const at = Date.parse(event.event_date);
  return Number.isNaN(at) ? 0 : at;
}

/**
 * Events: game nights to come at the top (soonest first), then past nights and the pod's
 * tournaments and drafts together, newest first. New offers a game night or a tournament.
 */
export function EventsList() {
  const { currentPlayer, isGuest } = useAuth();
  const { currentPod, loading: podLoading } = usePod();
  const [choosing, setChoosing] = useState(false);

  const podId = currentPod?.id;
  const canCreate = !isGuest && Boolean(currentPod);
  const { nights, failed: nightsFailed } = useNights(isGuest ? null : podId);

  const eventsQuery = usePodEvents(podId);
  const events: TournamentEvent[] | null = podId ? (eventsQuery.data ?? null) : NO_EVENTS;
  const failed = Boolean(podId) && eventsQuery.data === undefined && eventsQuery.isError && !eventsQuery.isFetching;
  const load = () => void eventsQuery.refetch();

  // The pod's decks stand in on the card of an event nobody has brought a deck to yet
  const decks = usePodDecks(podId).data ?? NO_DECKS;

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
  const loading = podLoading || (events === null && !failed) || (nights === null && !nightsFailed);
  const hasEvents = (events?.length ?? 0) + (nights?.length ?? 0) > 0;

  // Past nights slot in among the events (both newest first), each list keeping its own order
  const ahead = (nights ?? []).filter(isAhead);
  const past = (nights ?? []).filter((night) => !isAhead(night));
  const cards: ReactNode[] = [];
  const rest = events ?? [];
  let e = 0;
  let n = 0;
  while (e < rest.length || n < past.length) {
    const night = past[n];
    const event = rest[e];
    if (night && (!event || Date.parse(night.starts_at) >= eventTime(event))) {
      cards.push(<NightCard key={`night-${night.id}`} night={night} myId={currentPlayer?.id} />);
      n += 1;
    } else {
      cards.push(<EventCard key={event.id} event={event} myId={currentPlayer?.id} fallbackArt={fallbackArt} />);
      e += 1;
    }
  }

  return (
    <>
      <TopBar
        title="Events"
        actions={canCreate && hasEvents ? <IconButton icon="plus" label="New" onClick={() => setChoosing(true)} /> : undefined}
      />

      {loading && (
        <Loading />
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
            <Button size="s" onClick={() => setChoosing(true)}>
              New event
            </Button>
          ) : null}
        </EmptyState>
      )}

      {!loading && ahead.map((night) => <NightCard key={`night-${night.id}`} night={night} myId={currentPlayer?.id} />)}
      {!loading && cards}

      <Sheet open={choosing} onClose={() => setChoosing(false)} label="New">
        <Row className="pl-0" plain leading={<Icon name="calendar" size={20} />} title="Game night" to={routes.nightCreate()} />
        <Row className="pl-0" plain leading={<Icon name="crown" size={20} />} title="Tournament" to={routes.eventCreate()} />
      </Sheet>
    </>
  );
}
