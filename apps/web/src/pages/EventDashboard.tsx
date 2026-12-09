import {
  eventDefaultSegment,
  eventNextStep,
  eventPlayerPhoto,
  eventPodCount,
  eventScoreWord,
  eventSegments,
  eventStandings,
  sceneDeckFallback,
  type EventSegment,
  type EventStandingRow,
} from '@podpal/core';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { EventDealScene } from '../components/events/EventDealScene';
import { EventPods } from '../components/events/EventPods';
import { shareLink } from '../components/events/share';
import { useBack } from '../components/events/useBack';
import { useAuth } from '../contexts/AuthContext';
import { usePod } from '../contexts/PodContext';
import { usePodDecks } from '../hooks/usePodData';
import { routes } from '../routes';
import { eventApi } from '../services/api';
import type { TournamentEvent } from '../services/api';
import {
  ArtThumb,
  Avatar,
  Button,
  Chip,
  Elo,
  EmptyState,
  Figures,
  Group,
  Icon,
  IconButton,
  Loading,
  Podium,
  Row,
  Section,
  Segmented,
  Sheet,
  SheetActions,
  showToast,
  TopBar,
} from '../ui';

/** What the page is waiting on the server for, so its buttons hold still meanwhile. */
type Busy = 'start' | 'match' | 'advance' | 'complete' | 'cancel' | 'delete' | null;

/** The faces of the organiser's sheet. */
type MenuFace = 'actions' | 'cancel' | 'delete';

interface ApiError {
  response?: { status?: number; data?: { detail?: unknown } };
}

/** The server's own words for a refusal, when it sent a sentence. */
function detailOf(err: unknown): string | null {
  const detail = (err as ApiError | null)?.response?.data?.detail;
  if (typeof detail === 'string') return detail;
  const message = (detail as { message?: unknown } | null)?.message;
  return typeof message === 'string' ? message : null;
}

/** Players already in another running event, as the start call reports them. */
function conflictsOf(err: unknown): string[] {
  const response = (err as ApiError | null)?.response;
  const conflicts = (response?.data?.detail as { conflicts?: { player_name: string; event_name: string }[] } | null)?.conflicts;
  if (response?.status !== 409 || !Array.isArray(conflicts)) return [];
  return conflicts.map((conflict) => `${conflict.player_name} is in "${conflict.event_name}"`);
}

/**
 * An event: its rounds as segments with the crown for the final standings, each round's pods as
 * art tiles, and the standings. Players start their own pod's match here; the organiser starts
 * the event, moves it to the next round, finishes it, and can cancel or delete it from the menu.
 */
export function EventDashboard() {
  const { eventId } = useParams<{ eventId: string }>();
  const navigate = useNavigate();
  const { currentPlayer } = useAuth();

  const [event, setEvent] = useState<TournamentEvent | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // The server said there is no such event, as against not being reached at all
  const [missing, setMissing] = useState(false);
  const [showDeal, setShowDeal] = useState(false);
  // The segment the person chose; until they choose, the page follows the event
  const [picked, setPicked] = useState<EventSegment | null>(null);
  const [busy, setBusy] = useState<Busy>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuFace, setMenuFace] = useState<MenuFace>('actions');
  const back = useBack(routes.events());
  // The pod's decks stand in on the deal's cards for players who have not brought one yet
  const { currentPod } = usePod();
  const decks = usePodDecks(currentPod?.id).data;
  const fallback = useMemo(() => sceneDeckFallback(decks ?? []), [decks]);

  const myId = currentPlayer?.id;
  const isCreator = Boolean(event && myId && event.creator_id === myId);

  const fetchEvent = useCallback(async () => {
    if (!eventId) return;
    try {
      setEvent(await eventApi.getById(eventId));
      setError(null);
    } catch (err) {
      console.error('Error fetching event:', err);
      const status = (err as ApiError | null)?.response?.status;
      setMissing(status === 404 || status === 422);
      setError(detailOf(err) ?? "Event didn't load");
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    fetchEvent();
  }, [fetchEvent]);

  // While a pod of the current round is being played, look again every five seconds
  useEffect(() => {
    if (!event || event.status !== 'active') return;
    const currentRound = event.rounds.find((round) => round.round_number === event.current_round);
    if (!currentRound?.pods.some((pod) => pod.match_status === 'in_progress')) return;

    const interval = setInterval(async () => {
      try {
        setEvent(await eventApi.getById(event.id));
      } catch (err) {
        console.error('Polling error:', err);
      }
    }, 5000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [event?.id, event?.status, event?.current_round, event?.rounds]);

  if (loading) {
    return (
      <>
        <TopBar onBack={back} />
        <Loading />
      </>
    );
  }

  if (error || !event) {
    return (
      <>
        <TopBar onBack={back} />
        <EmptyState className="mt-4" icon="events" title={missing ? 'Event not found' : error || "Event didn't load"}>
          {missing || !error ? (
            <Button size="s" to={routes.events()}>
              Events
            </Button>
          ) : (
            <Button
              size="s"
              onClick={() => {
                setLoading(true);
                fetchEvent();
              }}
            >
              Try again
            </Button>
          )}
        </EmptyState>
      </>
    );
  }

  // ─── What the people at the table do ────────────────────────────

  const share = async () => {
    const outcome = await shareLink({ title: event.name, url: window.location.origin + routes.eventLive(event.id) });
    if (outcome === 'copied') showToast('Link copied');
    if (outcome === 'failed') showToast('Could not copy the link');
  };

  const startEvent = async () => {
    setBusy('start');
    try {
      setEvent(await eventApi.start(event.id));
      setPicked(null);
      setShowDeal(true);
    } catch (err) {
      console.error('Error starting the event:', err);
      const conflicts = conflictsOf(err);
      showToast(conflicts.length > 0 ? `Can't start: ${conflicts.join(', ')}` : (detailOf(err) ?? 'Could not start the event'), {
        duration: 5000,
      });
    } finally {
      setBusy(null);
    }
  };

  const startMatch = async (podIndex: number) => {
    setBusy('match');
    try {
      await eventApi.startMatch(event.id, event.current_round, podIndex);
      navigate(routes.eventMatch(event.id, podIndex));
    } catch (err) {
      console.error('Error starting the match:', err);
      showToast(detailOf(err) ?? 'Could not start the match');
      setBusy(null);
    }
  };

  const advanceRound = async () => {
    setBusy('advance');
    try {
      const updated = await eventApi.advanceRound(event.id);
      setEvent(updated);
      setPicked(null);
      showToast(`Round ${updated.current_round} started`);
    } catch (err) {
      console.error('Error advancing the round:', err);
      showToast(detailOf(err) ?? 'Could not start the next round');
    } finally {
      setBusy(null);
    }
  };

  const completeEvent = async () => {
    setBusy('complete');
    try {
      setEvent(await eventApi.complete(event.id));
      setPicked(null);
      showToast('Event finished');
    } catch (err) {
      console.error('Error completing the event:', err);
      showToast(detailOf(err) ?? 'Could not finish the event');
    } finally {
      setBusy(null);
    }
  };

  const cancelEvent = async () => {
    setBusy('cancel');
    try {
      setEvent(await eventApi.cancel(event.id));
      setPicked(null);
      setMenuOpen(false);
      showToast('Event cancelled');
    } catch (err) {
      console.error('Error cancelling the event:', err);
      showToast(detailOf(err) ?? 'Could not cancel the event');
    } finally {
      setBusy(null);
    }
  };

  const deleteEvent = async () => {
    setBusy('delete');
    try {
      await eventApi.delete(event.id);
      setMenuOpen(false);
      showToast('Event deleted');
      navigate(routes.events(), { replace: true });
    } catch (err) {
      console.error('Error deleting the event:', err);
      showToast(detailOf(err) ?? 'Could not delete the event');
      setBusy(null);
    }
  };

  const openMenu = () => {
    setMenuFace('actions');
    setMenuOpen(true);
  };

  // ─── What is on the page ────────────────────────────────────────

  const draft = event.event_type === 'draft';
  const segments = eventSegments(event);
  const chosen = segments.find((option) => option.value === picked && !option.disabled);
  const segment = chosen ? chosen.value : eventDefaultSegment(event);
  const round = typeof segment === 'number' ? event.rounds.find((candidate) => candidate.round_number === segment) : undefined;
  const standings = eventStandings(event, typeof segment === 'number' ? segment : undefined);
  const nextStep = eventNextStep(event);

  const photoOf = (playerId: string) => eventPlayerPhoto(event.players.find((player) => player.player_id === playerId)?.avatar);

  // The signed-in player's own pod of the round being played, while its match is still to start
  const currentRound = event.rounds.find((candidate) => candidate.round_number === event.current_round);
  const myPod = event.status === 'active' && myId ? currentRound?.pods.find((pod) => pod.player_ids.includes(myId)) : undefined;
  const canStartMatch = myPod?.match_status === 'pending' && segment === event.current_round;

  const standingRow = (row: EventStandingRow) => (
    <Row
      key={row.player_id}
      to={routes.player(row.player_id)}
      rank={row.rank}
      leading={<Avatar name={row.player_name} src={photoOf(row.player_id)} me={row.player_id === myId} decorative />}
      title={row.player_name}
      trailing={<Elo value={row.score} className="[--pp-elo-size:20px]" />}
    />
  );

  const tags = (
    <>
      {event.status === 'cancelled' ? <Chip>Cancelled</Chip> : null}
      {draft ? <Chip>{event.game_mode === 'limited' ? 'Limited draft' : 'Commander draft'}</Chip> : null}
      {draft
        ? event.sets?.map((set) => (
            <Chip key={set.code}>
              <img className="games-set-icon" src={set.icon_svg_uri} alt="" />
              {set.name}
            </Chip>
          ))
        : null}
    </>
  );
  const hasTags = event.status === 'cancelled' || draft;

  return (
    <>
      <TopBar
        onBack={back}
        actions={
          <>
            <IconButton icon="share" label="Share" onClick={share} />
            {isCreator ? <IconButton icon="more" label="More" onClick={openMenu} /> : null}
          </>
        }
      />

      <div className="games-event-head">
        {event.custom_image ? <ArtThumb src={event.custom_image} /> : null}
        <h1 className="games-event-title">{event.name}</h1>
      </div>

      {hasTags ? <div className="games-event-tags">{tags}</div> : null}

      {event.status === 'setup' ? (
        <>
          <Figures
            className="mt-[18px]"
            columns={3}
            items={[
              { key: 'players', value: event.players.length, label: 'Players' },
              { key: 'rounds', value: event.round_count, label: 'Rounds' },
              { key: 'pods', value: eventPodCount(event), label: draft ? 'Matches a round' : 'Pods a round' },
            ]}
          />

          <Section title="Players">
            <Group>
              {event.players.map((player) => (
                <Row
                  key={player.player_id}
                  to={routes.player(player.player_id)}
                  leading={<Avatar name={player.player_name} src={eventPlayerPhoto(player.avatar)} me={player.player_id === myId} decorative />}
                  title={player.player_name}
                />
              ))}
            </Group>
          </Section>

          {isCreator ? (
            <Button className="mt-6" block onClick={startEvent} disabled={busy !== null}>
              Start event
            </Button>
          ) : null}
        </>
      ) : (
        <>
          {segments.length > 0 && segment != null ? (
            <Segmented
              className="mt-3.5"
              label="Round"
              value={segment}
              onChange={setPicked}
              options={segments.map((option) =>
                option.value === 'final'
                  ? { value: option.value, label: <Icon name="crown" size={16} />, ariaLabel: 'Final standings', disabled: option.disabled }
                  : { value: option.value, ariaLabel: `Round ${option.value}`, disabled: option.disabled },
              )}
            />
          ) : null}

          {round ? <EventPods event={event} round={round} /> : null}

          {canStartMatch && myPod ? (
            <Button className="mt-4" block onClick={() => startMatch(myPod.pod_index)} disabled={busy !== null}>
              Start match
            </Button>
          ) : null}

          <Section className="mt-[18px]" title={segment === 'final' ? 'Final standings' : 'Standings'} aside={eventScoreWord(event)}>
            {segment === 'final' ? (
              <Podium
                places={standings.slice(0, 3).map((row) => ({
                  name: row.player_name,
                  src: photoOf(row.player_id),
                  value: row.score,
                  to: routes.player(row.player_id),
                }))}
              >
                {standings.length > 3 ? standings.slice(3).map(standingRow) : undefined}
              </Podium>
            ) : (
              <Group>{standings.map(standingRow)}</Group>
            )}
          </Section>

          {isCreator && nextStep === 'advance' ? (
            <Button className="mt-6" block iconAfter="arrow" onClick={advanceRound} disabled={busy !== null}>
              Next round
            </Button>
          ) : null}
          {isCreator && nextStep === 'complete' ? (
            <Button className="mt-6" block icon="crown" onClick={completeEvent} disabled={busy !== null}>
              Finish event
            </Button>
          ) : null}
        </>
      )}

      <Sheet
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        label="Event"
        title={
          menuFace === 'delete'
            ? event.status === 'setup'
              ? `Delete ${event.name}?`
              : `Delete ${event.name} and its games?`
            : menuFace === 'cancel'
              ? `Cancel ${event.name} with no winner?`
              : undefined
        }
      >
        {menuFace === 'actions' ? (
          <>
            {event.status === 'active' ? (
              <Row className="pl-0" plain leading={<Icon name="stop" size={20} />} title="Cancel event" onClick={() => setMenuFace('cancel')} />
            ) : null}
            <Row className="pl-0" plain leading={<Icon name="bin" size={20} />} title="Delete event" onClick={() => setMenuFace('delete')} />
          </>
        ) : (
          <SheetActions>
            <Button variant="secondary" onClick={() => setMenuOpen(false)} disabled={busy !== null}>
              {menuFace === 'delete' ? 'Cancel' : 'Keep event'}
            </Button>
            {menuFace === 'delete' ? (
              <Button variant="danger" onClick={deleteEvent} disabled={busy !== null}>
                Delete event
              </Button>
            ) : (
              <Button variant="danger" onClick={cancelEvent} disabled={busy !== null}>
                Cancel event
              </Button>
            )}
          </SheetActions>
        )}
      </Sheet>

      {showDeal ? <EventDealScene event={event} kind="phone" onStart={() => setShowDeal(false)} fallback={fallback} /> : null}
    </>
  );
}
