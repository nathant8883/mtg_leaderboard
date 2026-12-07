/**
 * An event: its rounds as segments with the crown for the final standings, each round's pods as
 * art tiles, and the standings. The players seated at a pod start or resume its match here; the
 * organiser starts the event, moves it to the next round, finishes it, and can cancel or delete
 * it from the menu. Cinematics play when the event has moved on since this device last showed it.
 */
import type { EventPodAssignment, EventResponse } from '@podpal/api-client';
import { eventsCancelPodMatch } from '@podpal/api-client';
import {
  eventDefaultSegment,
  eventNextStep,
  eventPlayerPhoto,
  eventPodCount,
  eventPodName,
  eventScoreWord,
  eventSegments,
  eventStandings,
  type EventSegment,
  type EventStandingRow,
} from '@podpal/core';
import { router, Stack, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { EventCinematic } from '@/features/events/cinematics/Cinematics';
import { useEventCinematic } from '@/features/events/cinematics/useEventCinematic';
import {
  dismissCompletion,
  retryCompletion,
  runPendingCompletions,
  usePendingCompletions,
} from '@/features/events/completion/completionStore';
import { pendingForPod, type PendingCompletion } from '@/features/events/completion/pendingCompletion';
import { DraftDecks } from '@/features/events/dashboard/DraftDecks';
import { EventPods } from '@/features/events/dashboard/EventPods';
import { startConflictMessage } from '@/features/events/eventLogic';
import type { SavedEventMatch } from '@/features/events/match/savedEventMatch';
import { clearSavedEventMatch, loadSavedEventMatch } from '@/features/events/match/savedEventMatchStore';
import { SetIcon } from '@/features/events/parts';
import { EventMissingError, useEvent, useEventMutations } from '@/features/events/queries';
import { shareLiveView } from '@/features/events/shareLiveView';
import { apiErrorMessage } from '@/features/manage/apiError';
import { confirmDestructive } from '@/features/manage/confirm';
import { usePullToRefresh } from '@/features/stats/usePullToRefresh';
import { useAuth } from '@/lib/auth/AuthProvider';
import { makeStyles } from '@/theme';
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
  LoadingBlock,
  Podium,
  Row,
  Screen,
  Section,
  Segmented,
  Sheet,
  SheetActions,
  showToast,
  Text,
  TopBar,
} from '@/ui';

/** The faces of the organiser's sheet. */
type MenuFace = 'actions' | 'cancel' | 'delete';

const toastError = (fallback: string) => (error: unknown) => {
  showToast(apiErrorMessage(error, fallback));
};

function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace('/events');
}

function openMatch(eventId: string, podIndex: number) {
  router.push({ pathname: '/event-match/[eventId]/[podIndex]', params: { eventId, podIndex: String(podIndex) } });
}

/** The device's saved event match, re-read whenever the screen is focused */
function useSavedEventMatch() {
  const [saved, setSaved] = useState<SavedEventMatch | null>(null);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      void loadSavedEventMatch().then((s) => active && setSaved(s));
      void runPendingCompletions();
      return () => {
        active = false;
      };
    }, []),
  );
  return saved;
}

export function EventDashboard({ eventId }: { eventId: string }) {
  const query = useEvent(eventId);
  const { refreshing, onRefresh } = usePullToRefresh([query]);
  const cinematic = useEventCinematic(query.data);
  const styles = useStyles();
  // Coming back from a pod's match, or to a page left open: look again
  const { refetch } = query;
  useFocusEffect(
    useCallback(() => {
      void refetch();
    }, [refetch]),
  );
  const event = query.data;

  if (!event) {
    const missing = query.error instanceof EventMissingError;
    return (
      <>
        <Stack.Screen options={{ headerShown: false }} />
        <Screen>
          <TopBar onBack={goBack} />
          {query.isPending ? (
            <LoadingBlock />
          ) : missing ? (
            <EmptyState icon="events" title="Event not found" style={styles.empty}>
              <Button size="s" onPress={() => router.replace('/events')}>
                Events
              </Button>
            </EmptyState>
          ) : (
            <EmptyState icon="events" title="Event didn't load" style={styles.empty}>
              <Button size="s" onPress={() => void query.refetch()}>
                Try again
              </Button>
            </EmptyState>
          )}
        </Screen>
      </>
    );
  }

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <EventPage event={event} refreshing={refreshing} onRefresh={onRefresh} onShuffle={(next) => cinematic.play('shuffle', next)} />
      {cinematic.playing ? <EventCinematic kind={cinematic.playing} event={event} onDone={cinematic.stop} /> : null}
    </>
  );
}

/** What a pod of the round being played offers the person looking at it. */
interface PodLine {
  pod: EventPodAssignment;
  /** Start or resume its match. */
  play: 'start' | 'resume' | null;
  /** This device's result for the pod, still on its way to the server. */
  pending?: PendingCompletion;
}

function EventPage({
  event,
  refreshing,
  onRefresh,
  onShuffle,
}: {
  event: EventResponse;
  refreshing: boolean;
  onRefresh: () => void;
  onShuffle: (event: EventResponse) => void;
}) {
  const styles = useStyles();
  const { player } = useAuth();
  const myId = player?.id;
  const isOrganizer = event.creator_id === myId || !!player?.is_superuser;
  const saved = useSavedEventMatch();
  const completions = usePendingCompletions();
  const mutations = useEventMutations();
  // The segment the person chose; until they choose, the page follows the event
  const [picked, setPicked] = useState<EventSegment | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuFace, setMenuFace] = useState<MenuFace>('actions');
  const path = { event_id: event.id };
  const busy =
    mutations.start.isPending || mutations.advance.isPending || mutations.complete.isPending || mutations.cancel.isPending || mutations.remove.isPending;

  // ─── What the people at the table do ────────────────────────────

  const share = async () => {
    const outcome = await shareLiveView(event);
    if (outcome === 'copied') showToast('Link copied');
    if (outcome === 'failed') showToast('Could not copy the link');
  };

  const start = () =>
    mutations.start.mutate(
      { path },
      {
        onSuccess: (next) => {
          setPicked(null);
          onShuffle(next);
        },
        onError: (e) => {
          const conflicts = startConflictMessage(e);
          showToast(conflicts ? `Can't start: ${conflicts.replace(/\n/g, ', ')}` : apiErrorMessage(e, 'Could not start the event'), { duration: 5000 });
        },
      },
    );

  const advance = () =>
    mutations.advance.mutate(
      { path },
      {
        onSuccess: (next) => {
          setPicked(null);
          showToast(`Round ${next.current_round} started`);
        },
        onError: toastError('Could not start the next round'),
      },
    );

  const complete = () =>
    mutations.complete.mutate(
      { path },
      {
        onSuccess: () => {
          setPicked(null);
          showToast('Event finished');
        },
        onError: toastError('Could not finish the event'),
      },
    );

  const cancel = () =>
    mutations.cancel.mutate(
      { path },
      {
        onSuccess: () => {
          setPicked(null);
          setMenuOpen(false);
          showToast('Event cancelled');
        },
        onError: toastError('Could not cancel the event'),
      },
    );

  const remove = () =>
    mutations.remove.mutate(
      { path },
      {
        onSuccess: () => {
          setMenuOpen(false);
          showToast('Event deleted');
          router.replace('/events');
        },
        onError: toastError('Could not delete the event'),
      },
    );

  const openMenu = () => {
    setMenuFace('actions');
    setMenuOpen(true);
  };

  const isSaved = (pod: EventPodAssignment) =>
    saved?.eventId === event.id && saved.podIndex === pod.pod_index && saved.round === event.current_round;

  /** Play a pod; a different saved event game is discarded (and its pod released) first */
  const play = (pod: EventPodAssignment) => {
    if (!saved || isSaved(pod)) {
      openMatch(event.id, pod.pod_index);
      return;
    }
    confirmDestructive('Discard saved game?', 'Discard', () => {
      void eventsCancelPodMatch({
        path: { event_id: saved.eventId, round_num: saved.round, pod_index: saved.podIndex },
      }).catch(() => {});
      void clearSavedEventMatch().then(() => openMatch(event.id, pod.pod_index));
    });
  };

  // ─── What is on the page ────────────────────────────────────────

  const draft = event.event_type === 'draft';
  const segments = eventSegments(event);
  const chosen = segments.find((option) => option.value === picked && !option.disabled);
  const segment = chosen ? chosen.value : eventDefaultSegment(event);
  const round = typeof segment === 'number' ? event.rounds.find((candidate) => candidate.round_number === segment) : undefined;
  const standings = eventStandings(event, typeof segment === 'number' ? segment : undefined);
  const nextStep = eventNextStep(event);
  const photoOf = (playerId: string) => eventPlayerPhoto(event.players.find((candidate) => candidate.player_id === playerId)?.avatar);

  // The pods of the round being played that this person can start or resume, or whose result is still on this device
  const currentRound = event.rounds.find((candidate) => candidate.round_number === event.current_round);
  const lines: PodLine[] =
    event.status === 'active' && currentRound && segment === event.current_round
      ? currentRound.pods
          .filter((pod) => pod.match_status !== 'completed')
          .map((pod): PodLine => {
            const pending = pendingForPod(completions, event.id, event.current_round, pod.pod_index);
            if (pending) return { pod, play: null, pending };
            if (isSaved(pod)) return { pod, play: 'resume' };
            const seated = (!!myId && pod.player_ids.includes(myId)) || !!player?.is_superuser;
            return { pod, play: pod.match_status === 'pending' && seated ? 'start' : null };
          })
          .filter((line) => line.play || line.pending)
      : [];
  // One's own pod alone is a single button; anything more is a line per pod
  const single = lines.length === 1 && !lines[0].pending && !!myId && lines[0].pod.player_ids.includes(myId) ? lines[0] : null;

  const standingRow = (row: EventStandingRow) => (
    <Row
      key={row.player_id}
      href={{ pathname: '/players/[playerId]', params: { playerId: row.player_id } }}
      rank={row.rank}
      leading={<Avatar name={row.player_name} src={photoOf(row.player_id)} me={row.player_id === myId} decorative />}
      title={row.player_name}
      trailing={<Elo value={row.score} size={20} />}
      minHeight={segment === 'final' ? 50 : undefined}
    />
  );

  const hasTags = event.status === 'cancelled' || draft;

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}>
      <TopBar
        onBack={goBack}
        actions={
          <>
            <IconButton icon="share" label="Share" onPress={() => void share()} />
            {isOrganizer ? <IconButton icon="more" label="More" onPress={openMenu} /> : null}
          </>
        }
      />

      <View style={styles.head}>
        {event.custom_image ? <ArtThumb src={event.custom_image} /> : null}
        <Text variant="displayL" accessibilityRole="header" style={styles.title}>
          {event.name}
        </Text>
      </View>

      {hasTags ? (
        <View style={styles.tags}>
          {event.status === 'cancelled' ? <Chip>Cancelled</Chip> : null}
          {draft ? <Chip>{event.game_mode === 'limited' ? 'Limited draft' : 'Commander draft'}</Chip> : null}
          {draft
            ? event.sets.map((set) => (
                <View key={set.code} style={styles.set}>
                  <SetIcon set={set} size={14} />
                  <Text variant="label" color="textSecondary" numberOfLines={1}>
                    {set.name}
                  </Text>
                </View>
              ))
            : null}
        </View>
      ) : null}

      {event.status === 'setup' ? (
        <>
          <Figures
            style={styles.figures}
            columns={3}
            items={[
              { key: 'players', value: event.players.length, label: 'Players' },
              { key: 'rounds', value: event.round_count, label: 'Rounds' },
              { key: 'pods', value: eventPodCount(event), label: draft ? 'Matches a round' : 'Pods a round' },
            ]}
          />

          {draft ? null : (
            <Section title="Players">
              <Group>
                {event.players.map((entry) => (
                  <Row
                    key={entry.player_id}
                    href={{ pathname: '/players/[playerId]', params: { playerId: entry.player_id } }}
                    leading={<Avatar name={entry.player_name} src={eventPlayerPhoto(entry.avatar)} me={entry.player_id === myId} decorative />}
                    title={entry.player_name}
                  />
                ))}
              </Group>
            </Section>
          )}
        </>
      ) : (
        <>
          {segments.length > 0 && segment != null ? (
            <Segmented<EventSegment>
              style={styles.segments}
              label="Round"
              kind="tabs"
              value={segment}
              onChange={setPicked}
              options={segments.map((option) =>
                option.value === 'final'
                  ? { value: option.value, icon: 'crown' as const, accessibilityLabel: 'Final standings', disabled: option.disabled }
                  : { value: option.value, accessibilityLabel: `Round ${option.value}`, disabled: option.disabled },
              )}
            />
          ) : null}

          {round ? <EventPods event={event} round={round} /> : null}

          {single ? (
            <Button block style={styles.action} onPress={() => play(single.pod)} disabled={busy}>
              {single.play === 'resume' ? 'Resume match' : 'Start match'}
            </Button>
          ) : lines.length > 0 ? (
            <Group style={styles.action}>
              {lines.map(({ pod, play: what, pending }) => (
                <Row
                  key={pod.pod_index}
                  title={eventPodName(event, pod.pod_index)}
                  sub={pending ? (pending.status === 'failed' ? (pending.lastError ?? 'Not saved') : 'Syncing') : undefined}
                  trailing={
                    pending ? (
                      pending.status === 'failed' ? (
                        <View style={styles.lineActions}>
                          <Button size="s" variant="secondary" onPress={() => void retryCompletion(pending.id)}>
                            Retry
                          </Button>
                          <Button
                            size="s"
                            variant="ghost"
                            onPress={() => confirmDestructive('Dismiss result?', 'Dismiss', () => void dismissCompletion(pending.id))}
                          >
                            Dismiss
                          </Button>
                        </View>
                      ) : undefined
                    ) : (
                      <Button size="s" onPress={() => play(pod)} disabled={busy}>
                        {what === 'resume' ? 'Resume match' : 'Start match'}
                      </Button>
                    )
                  }
                />
              ))}
            </Group>
          ) : null}

          {standings.length > 0 ? (
            <Section style={styles.standings} title={segment === 'final' ? 'Final standings' : 'Standings'} aside={eventScoreWord(event)}>
              {segment === 'final' ? (
                <Podium
                  word={eventScoreWord(event)}
                  places={standings.slice(0, 3).map((row) => ({
                    name: row.player_name,
                    src: photoOf(row.player_id),
                    value: row.score,
                    href: { pathname: '/players/[playerId]' as const, params: { playerId: row.player_id } },
                  }))}
                >
                  {standings.length > 3 ? standings.slice(3).map(standingRow) : undefined}
                </Podium>
              ) : (
                <Group>{standings.map(standingRow)}</Group>
              )}
            </Section>
          ) : null}
        </>
      )}

      {draft && (event.status === 'setup' || event.status === 'active') ? (
        <Section title="Draft decks">
          <DraftDecks event={event} myId={myId} canEdit={(id) => id === myId || isOrganizer} />
        </Section>
      ) : null}

      {isOrganizer && event.status === 'setup' ? (
        <Button block style={styles.next} onPress={start} loading={mutations.start.isPending} disabled={busy}>
          Start event
        </Button>
      ) : null}
      {isOrganizer && nextStep === 'advance' ? (
        <Button block iconAfter="arrow" style={styles.next} onPress={advance} loading={mutations.advance.isPending} disabled={busy}>
          Next round
        </Button>
      ) : null}
      {isOrganizer && nextStep === 'complete' ? (
        <Button block icon="crown" style={styles.next} onPress={complete} loading={mutations.complete.isPending} disabled={busy}>
          Finish event
        </Button>
      ) : null}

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
          <Group plain>
            {event.status === 'active' ? (
              <Row flush plain leading={<Icon name="pause" size={20} />} title="Cancel event" onPress={() => setMenuFace('cancel')} />
            ) : null}
            <Row flush plain leading={<Icon name="close" size={20} />} title="Delete event" onPress={() => setMenuFace('delete')} />
          </Group>
        ) : (
          <SheetActions stacked>
            {menuFace === 'delete' ? (
              <Button variant="danger" block onPress={remove} loading={mutations.remove.isPending} disabled={busy}>
                Delete event
              </Button>
            ) : (
              <Button variant="danger" block onPress={cancel} loading={mutations.cancel.isPending} disabled={busy}>
                Cancel event
              </Button>
            )}
            <Button variant="secondary" block onPress={() => setMenuOpen(false)} disabled={busy}>
              {menuFace === 'delete' ? 'Cancel' : 'Keep event'}
            </Button>
          </SheetActions>
        )}
      </Sheet>
    </Screen>
  );
}

const useStyles = makeStyles(({ colors, radius, space }) => ({
  empty: { marginTop: space[4] },
  head: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  title: { flex: 1, minWidth: 0 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2], marginTop: space[2] },
  // A chip with a set's symbol before its name
  set: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 28,
    paddingHorizontal: 10,
    borderRadius: radius.xs,
    backgroundColor: colors.bgRaised,
  },
  figures: { marginTop: 18 },
  segments: { marginTop: 14 },
  action: { marginTop: space[4] },
  lineActions: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  standings: { marginTop: 18 },
  next: { marginTop: space[6] },
}));
