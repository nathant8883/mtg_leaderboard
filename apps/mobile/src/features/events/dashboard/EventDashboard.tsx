/**
 * One event: setup, live rounds, results (port of web's EventDashboard).
 * Tables offer Play / Resume to the players seated at them; the organizer
 * starts, advances, closes, cancels and deletes. Cinematics play when the
 * event has moved on since this device last showed it.
 */
import type { EventPodAssignment, EventResponse } from '@podpal/api-client';
import { eventsCancelPodMatch } from '@podpal/api-client';
import { legacyColors as colors, legacyFontSizes as fontSizes, legacyRadii as radii, legacySpacing as spacing } from '@podpal/tokens';
import { router, Stack, useFocusEffect } from 'expo-router';
import { Share2, Trophy } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { PlayerAvatar } from '@/components/display/PlayerAvatar';
import { ErrorState, Section } from '@/components/display/Section';
import { Button, Card, Loading } from '@/components/ui';
import { EventCinematic } from '@/features/events/cinematics/Cinematics';
import { useEventCinematic } from '@/features/events/cinematics/useEventCinematic';
import {
  dismissCompletion,
  retryCompletion,
  runPendingCompletions,
  usePendingCompletions,
} from '@/features/events/completion/completionStore';
import { pendingForPod } from '@/features/events/completion/pendingCompletion';
import { DraftDecks } from '@/features/events/dashboard/DraftDecks';
import { PodCard, type PodAction } from '@/features/events/dashboard/PodCard';
import { RoundHistory } from '@/features/events/dashboard/RoundHistory';
import { StandingsTable } from '@/features/events/dashboard/StandingsTable';
import {
  currentRound,
  eventKindLabel,
  isDraft,
  organizerStep,
  playerAvatar,
  recordLabel,
  roundsLabel,
  sortStandings,
  startConflictMessage,
} from '@/features/events/eventLogic';
import type { SavedEventMatch } from '@/features/events/match/savedEventMatch';
import { clearSavedEventMatch, loadSavedEventMatch } from '@/features/events/match/savedEventMatchStore';
import { alpha, EventIcon, eventStyles, medalColors, SetIcon, StatusChip } from '@/features/events/parts';
import { useEvent, useEventMutations } from '@/features/events/queries';
import { shareLiveView } from '@/features/events/shareLiveView';
import { apiErrorMessage } from '@/features/manage/apiError';
import { confirmDestructive } from '@/features/manage/confirm';
import { FormScroll, HeaderIconButton } from '@/features/manage/parts';
import { usePullToRefresh } from '@/features/stats/usePullToRefresh';
import { useAuth } from '@/lib/auth/AuthProvider';

const showError = (title: string) => (error: unknown) => Alert.alert(title, apiErrorMessage(error, 'Try again.'));

function openMatch(eventId: string, podIndex: number) {
  router.push({ pathname: '/events/[eventId]/match/[podIndex]', params: { eventId, podIndex: String(podIndex) } });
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

  if (query.isPending) return <Loading />;
  if (query.isError || !query.data) {
    return (
      <>
        <Stack.Screen options={{ title: '' }} />
        <ErrorState title="Couldn't load event" onRetry={() => void query.refetch()} />
      </>
    );
  }

  const event = query.data;
  return (
    <>
      <Stack.Screen
        options={{
          title: '',
          headerRight: () => <HeaderIconButton icon={Share2} label="Share live view" onPress={() => shareLiveView(event)} />,
        }}
      />
      <FormScroll refreshing={refreshing} onRefresh={onRefresh}>
        <Body event={event} onShuffle={(next) => cinematic.play('shuffle', next)} />
      </FormScroll>
      {cinematic.playing && <EventCinematic kind={cinematic.playing} event={event} onDone={cinematic.stop} />}
    </>
  );
}

function Body({ event, onShuffle }: { event: EventResponse; onShuffle: (event: EventResponse) => void }) {
  const { player } = useAuth();
  const me = player?.id;
  const isOrganizer = event.creator_id === me || !!player?.is_superuser;
  const saved = useSavedEventMatch();
  const completions = usePendingCompletions();
  const mutations = useEventMutations();
  const path = { event_id: event.id };

  const start = () =>
    mutations.start.mutate(
      { path },
      {
        onSuccess: onShuffle,
        onError: (e) => Alert.alert("Couldn't start", startConflictMessage(e) ?? apiErrorMessage(e, 'Try again.')),
      },
    );

  const advance = () => mutations.advance.mutate({ path }, { onError: showError("Couldn't start the next round") });
  const complete = () => mutations.complete.mutate({ path }, { onError: showError("Couldn't close the event") });

  const cancel = () =>
    Alert.alert(`Cancel ${event.name}?`, undefined, [
      { text: 'Keep', style: 'cancel' },
      {
        text: 'Cancel Event',
        style: 'destructive',
        onPress: () => mutations.cancel.mutate({ path }, { onError: showError("Couldn't cancel the event") }),
      },
    ]);

  const remove = () =>
    confirmDestructive(
      `Delete ${event.name}?`,
      'Delete',
      () =>
        mutations.remove.mutate(
          { path },
          {
            onSuccess: () => (router.canGoBack() ? router.back() : router.replace('/events')),
            onError: showError("Couldn't delete the event"),
          },
        ),
      event.status === 'setup' ? undefined : 'Its matches are deleted too.',
    );

  /** Play a table; a different saved event game is discarded (and its table released) first */
  const play = (pod: EventPodAssignment) => {
    if (!saved || (saved.eventId === event.id && saved.podIndex === pod.pod_index && saved.round === event.current_round)) {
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

  const podAction = (pod: EventPodAssignment): PodAction | null => {
    if (event.status !== 'active' || pod.match_status === 'completed') return null;
    if (pendingForPod(completions, event.id, event.current_round, pod.pod_index)) return null;
    const resumable =
      saved?.eventId === event.id && saved.podIndex === pod.pod_index && saved.round === event.current_round;
    if (resumable) return { label: 'Resume', onPress: () => play(pod) };
    const seated = (!!me && pod.player_ids.includes(me)) || !!player?.is_superuser;
    if (pod.match_status === 'pending' && seated) return { label: 'Play', onPress: () => play(pod) };
    return null;
  };

  const round = currentRound(event);
  const previous = event.rounds.filter((r) => r.round_number < event.current_round && r.pods.length > 0);
  const played = event.rounds.filter((r) => r.status === 'completed');
  const draft = isDraft(event);
  const step = organizerStep(event);
  const canEditDeck = (id: string) => id === me || isOrganizer;

  return (
    <>
      <EventHeader event={event} />

      {event.status === 'setup' && (
        <>
          <Card>
            {event.game_mode && <InfoRow label="Mode" value={event.game_mode === 'limited' ? 'Limited' : 'Commander'} />}
            <InfoRow label="Rounds" value={String(event.round_count)} />
            <InfoRow
              label={draft ? 'Matches per Round' : 'Pods per Round'}
              value={String(Math.ceil(event.players.length / (draft ? 2 : 4)))}
            />
          </Card>
          {!draft && (
            <Section title={`Players (${event.players.length})`}>
              <View style={styles.playerGrid}>
                {event.players.map((p) => (
                  <View key={p.player_id} style={styles.playerCell}>
                    <PlayerAvatar name={p.player_name} customAvatar={p.avatar} size={28} />
                    <Text style={styles.playerName} numberOfLines={1}>
                      {p.player_name}
                    </Text>
                  </View>
                ))}
              </View>
            </Section>
          )}
        </>
      )}

      {event.status === 'completed' && <ChampionBanner event={event} />}

      {event.status !== 'setup' && event.standings.length > 0 && (
        <Section title={event.status === 'completed' ? 'Final Standings' : 'Standings'}>
          <StandingsTable
            event={event}
            currentPlayerId={me}
            showDelta={event.status === 'active'}
            highlightWinner={event.status === 'completed'}
          />
        </Section>
      )}

      {event.status === 'active' && round && (
        <Section title={`Round ${event.current_round}`}>
          {round.pods.map((pod) => {
            const pending = pendingForPod(completions, event.id, event.current_round, pod.pod_index);
            return (
              <PodCard
                key={pod.pod_index}
                event={event}
                round={round}
                pod={pod}
                currentPlayerId={me}
                action={podAction(pod)}
                pending={pending}
                onRetryPending={pending ? () => void retryCompletion(pending.id) : undefined}
                onDismissPending={
                  pending ? () => confirmDestructive('Dismiss result?', 'Dismiss', () => void dismissCompletion(pending.id)) : undefined
                }
              />
            );
          })}
        </Section>
      )}

      {draft && (event.status === 'setup' || event.status === 'active') && (
        <Section title="Draft Decks">
          <DraftDecks event={event} canEdit={canEditDeck} />
        </Section>
      )}

      {isOrganizer && event.status === 'setup' && (
        <Button label="Start" onPress={start} loading={mutations.start.isPending} />
      )}
      {isOrganizer && event.status === 'active' && step === 'advance' && (
        <Button label="Next Round" onPress={advance} loading={mutations.advance.isPending} />
      )}
      {isOrganizer && event.status === 'active' && step === 'complete' && (
        <Button label="Close Event" onPress={complete} loading={mutations.complete.isPending} />
      )}

      {event.status === 'active' && previous.length > 0 && (
        <Section title="Previous Rounds">
          <RoundHistory event={event} rounds={previous} />
        </Section>
      )}
      {(event.status === 'completed' || event.status === 'cancelled') && played.length > 0 && (
        <Section title="Rounds">
          <RoundHistory event={event} rounds={played} />
        </Section>
      )}

      {isOrganizer && (
        <View style={styles.actions}>
          {event.status === 'active' && (
            <View style={eventStyles.grow}>
              <Button label="Cancel Event" variant="secondary" onPress={cancel} loading={mutations.cancel.isPending} />
            </View>
          )}
          <View style={eventStyles.grow}>
            <Button label="Delete" variant="danger" onPress={remove} loading={mutations.remove.isPending} />
          </View>
        </View>
      )}
    </>
  );
}

function EventHeader({ event }: { event: EventResponse }) {
  return (
    <Card style={styles.header}>
      <EventIcon event={event} size={56} />
      <View style={eventStyles.grow}>
        <Text style={styles.title} numberOfLines={2}>
          {event.name}
        </Text>
        <View style={styles.metaRow}>
          {isDraft(event) && event.sets.map((set) => <SetIcon key={set.code} set={set} size={14} />)}
          <Text style={eventStyles.meta} numberOfLines={1}>
            {eventKindLabel(event)}
            {event.status === 'active' ? ` · ${roundsLabel(event)}` : ''}
          </Text>
        </View>
      </View>
      <StatusChip status={event.status} />
    </Card>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={eventStyles.row}>
      <Text style={[eventStyles.meta, eventStyles.grow]}>{label}</Text>
      <Text style={styles.infoValue}>{value}</Text>
    </View>
  );
}

function ChampionBanner({ event }: { event: EventResponse }) {
  const champion = sortStandings(event.standings)[0];
  if (!champion) return null;
  return (
    <View style={styles.champion}>
      <Trophy color={medalColors.gold} size={32} />
      <Text style={styles.championLabel}>Champion</Text>
      <View style={eventStyles.row}>
        <PlayerAvatar name={champion.player_name} customAvatar={playerAvatar(event, champion.player_id)} size={36} />
        <Text style={styles.championName}>{champion.player_name}</Text>
      </View>
      <Text style={styles.championStats}>
        {isDraft(event) ? recordLabel(champion) : `${champion.total_points} pts · ${champion.wins}W · ${champion.kills}K`}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  title: { color: colors.text, fontSize: fontSizes.lg, fontWeight: '700' },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginTop: 2 },
  infoValue: { color: colors.text, fontSize: fontSizes.sm, fontWeight: '600' },
  playerGrid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: spacing.sm },
  playerCell: { width: '50%', flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingRight: spacing.sm },
  playerName: { flexShrink: 1, color: colors.textBody, fontSize: fontSizes.sm },
  actions: { flexDirection: 'row', gap: spacing.md },
  champion: {
    alignItems: 'center',
    gap: spacing.xs,
    padding: spacing.lg,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: alpha(medalColors.gold, 0.3),
    backgroundColor: alpha(medalColors.gold, 0.1),
  },
  championLabel: { color: alpha(medalColors.gold, 0.7), fontSize: fontSizes.xs, fontWeight: '700', letterSpacing: 3, textTransform: 'uppercase' },
  championName: { color: medalColors.gold, fontSize: fontSizes.xl, fontWeight: '800' },
  championStats: { color: alpha(medalColors.gold, 0.6), fontSize: fontSizes.sm },
});
