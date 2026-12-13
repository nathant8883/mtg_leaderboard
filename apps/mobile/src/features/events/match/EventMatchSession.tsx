/**
 * An event table's match on the full tracker, in event mode (port of web's
 * EventMatchTracker): seats for the table's players only, no guests, decks
 * reported as chosen, live state pushed for the TV view, and the result saved
 * through the offline queue then completed on the event (see completion/).
 *
 * Opening a pending table starts its match on the server; leaving cancels it.
 */
import type { EventResponse } from '@podpal/api-client';
import { eventsCancelPodMatch, eventsSetPodDeck, eventsStartPodMatch } from '@podpal/api-client';
import { eventsGetEventOptions } from '@podpal/api-client/query';
import {
  buildMatchRequest,
  getFacing,
  getTotalSlots,
  isRegisteredWithDeck,
  type ActiveGameState,
  type MatchState,
  type PlayerSlot,
} from '@podpal/core';
import { useQuery } from '@tanstack/react-query';
import { useKeepAwake } from 'expo-keep-awake';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, BackHandler, StyleSheet, View } from 'react-native';

import { finishEventMatch, usePendingCompletions } from '@/features/events/completion/completionStore';
import { pendingForPod } from '@/features/events/completion/pendingCompletion';
import { draftDeckId, findPod, isDraft, isLimited, startingLifeFor } from '@/features/events/eventLogic';
import { isResumable } from '@/features/events/match/savedEventMatch';
import { clearSavedEventMatch, loadSavedEventMatch, saveEventMatch } from '@/features/events/match/savedEventMatchStore';
import { useLiveGamePush } from '@/features/events/match/useLiveGamePush';
import { AssignmentStep, type AssignmentEventOptions } from '@/features/tracker/assign/AssignmentStep';
import type { Player } from '@/features/tracker/assign/podData';
import { ActiveGame } from '@/features/tracker/game/ActiveGame';
import { colors as liveGameColors } from '@/features/tracker/liveGameTheme';
import { emptySlot, finishGame, startGame } from '@/features/tracker/matchState';
import { HttpStatusError, unwrap } from '@/features/tracker/queue/queueHttp';
import { useLandscape } from '@/features/tracker/orientation';
import { WinnerStep } from '@/features/tracker/winner/WinnerStep';
import { makeStyles } from '@/theme';
import { Button, Loading, Text } from '@/ui';

type Setup = { type: 'loading' } | { type: 'ready'; round: number } | { type: 'blocked'; title: string };

/** A fresh match for the table: one seat per player (plus the spare of an odd count) */
function newEventMatch(event: EventResponse, playerCount: number): MatchState {
  return {
    playerCount,
    players: Array.from({ length: getTotalSlots(playerCount) }, (_, i) => emptySlot(i + 1)),
    layout: 'table',
    startingLife: startingLifeFor(event),
    currentStep: 'assignment',
  };
}

/** Start the table's match on the server; a lost connection is fine (complete-match takes a pending table) */
async function startMatch(eventId: string, round: number, podIndex: number): Promise<string | null> {
  try {
    await unwrap(eventsStartPodMatch({ path: { event_id: eventId, round_num: round, pod_index: podIndex } }));
    return null;
  } catch (error) {
    if (error instanceof HttpStatusError) {
      const detail = error.response.data.detail ?? '';
      // Another phone at the table got there first
      if (/already in_progress/.test(detail)) return null;
      return detail || "Couldn't start the match";
    }
    return null;
  }
}

function cancelMatch(eventId: string, round: number, podIndex: number) {
  eventsCancelPodMatch({ path: { event_id: eventId, round_num: round, pod_index: podIndex } }).catch(() => {});
}

export function EventMatchSession({ eventId, podIndex, onClose }: { eventId: string; podIndex: number; onClose: () => void }) {
  useKeepAwake();

  const query = useQuery(eventsGetEventOptions({ path: { event_id: eventId } }));
  const event = query.data;
  const completions = usePendingCompletions();
  const [setup, setSetup] = useState<Setup>({ type: 'loading' });
  const [match, setMatch] = useState<MatchState | null>(null);
  useLandscape(match?.currentStep === 'game');
  const [isAltWin, setAltWin] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Set up once, on the freshest event we can get (the cached one when offline):
  // resume the saved game, or start a fresh one
  const ready = !!event && !query.isFetching;
  const settingUp = setup.type === 'loading';
  useEffect(() => {
    if (!event || !ready || !settingUp) return;
    let cancelled = false;
    void (async () => {
      const round = event.current_round;
      const pod = findPod(event, podIndex);
      const block = (title: string) => !cancelled && setSetup({ type: 'blocked', title });
      if (event.status !== 'active' || !pod) return block('Table not found');
      // This device already saved the table's result; it's on its way to the server
      if (pendingForPod(completions, event.id, round, podIndex)) return block('Waiting to sync');

      const saved = await loadSavedEventMatch();
      if (cancelled) return;
      if (saved && isResumable(saved, event, podIndex, Date.now())) {
        setMatch(saved.matchState);
        setAltWin(saved.isAltWin);
        setSetup({ type: 'ready', round });
        return;
      }
      if (pod.match_status === 'completed') return block('Already played');

      if (pod.match_status === 'pending') {
        const error = await startMatch(event.id, round, podIndex);
        if (cancelled) return;
        if (error) return block(error);
      }
      setMatch(newEventMatch(event, pod.player_ids.length));
      setSetup({ type: 'ready', round });
    })();
    return () => {
      cancelled = true;
    };
    // Only the gates matter; a refetched event mustn't restart the setup
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, settingUp, eventId, podIndex]);

  const round = setup.type === 'ready' ? setup.round : null;
  const pending = event && round !== null ? pendingForPod(completions, event.id, round, podIndex) : undefined;

  // Persist every change
  useEffect(() => {
    if (!event || round === null || !match) return;
    void saveEventMatch({
      eventId: event.id,
      eventName: event.name,
      podIndex,
      round,
      matchState: match,
      isAltWin,
      savedAt: Date.now(),
    });
  }, [event, round, podIndex, match, isAltWin]);

  const inGame = match?.currentStep === 'game';
  const cancelPush = useLiveGamePush(
    inGame && event && round !== null ? { eventId: event.id, round, podIndex } : null,
    inGame ? match?.players : undefined,
    inGame ? match?.gameState : undefined,
  );

  const update = useCallback((fn: (m: MatchState) => MatchState) => setMatch((m) => (m ? fn(m) : m)), []);
  const onUpdateGameState = useCallback(
    (gameState: ActiveGameState) => update((m) => ({ ...m, gameState })),
    [update],
  );

  /** Leave the table: drop the saved game and release the table on the server */
  const leave = useCallback(() => {
    cancelPush();
    void clearSavedEventMatch();
    if (event && round !== null) cancelMatch(event.id, round, podIndex);
    onClose();
  }, [cancelPush, event, round, podIndex, onClose]);

  const confirmLeave = useCallback(
    (title: string) =>
      Alert.alert(title, undefined, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Leave', style: 'destructive', onPress: leave },
      ]),
    [leave],
  );

  // Hardware back during seat assignment asks before leaving
  const step = match?.currentStep;
  useEffect(() => {
    if (step !== 'assignment') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      confirmLeave('Leave match?');
      return true;
    });
    return () => sub.remove();
  }, [step, confirmLeave]);

  const pod = event ? findPod(event, podIndex) : undefined;
  const eventOptions = useMemo((): AssignmentEventOptions | undefined => {
    if (!event || !pod || round === null) return undefined;
    const reportDeck = (playerId: string, deckId: string) =>
      eventsSetPodDeck({
        path: { event_id: event.id, round_num: round, pod_index: podIndex },
        body: { player_id: playerId, deck_id: deckId },
      }).catch(() => {});
    if (!isDraft(event)) return { allowedPlayerIds: pod.player_ids, onDeckSelected: (p, d) => void reportDeck(p, d) };
    return {
      allowedPlayerIds: pod.player_ids,
      fixedDeck: (player: Player) => {
        const deck = event.draft_decks.find((d) => d.player_id === player.id);
        return {
          deckId: draftDeckId(player.id),
          deckName: deck?.name || 'Draft Deck',
          commanderName: deck?.commander ?? '',
          commanderImageUrl: deck?.commander_image_url ?? '',
        };
      },
    };
  }, [event, pod, round, podIndex]);

  const save = async () => {
    if (!event || round === null || !match?.gameState || !match.winnerPosition) return;
    const winner = match.players.find((p) => p.position === match.winnerPosition);
    if (!isRegisteredWithDeck(winner)) {
      setSaveError('Winner must be a registered player with a deck');
      return;
    }
    // Event matches have never sent borrowed_from_player_id (web parity)
    // The Alternative win switch decides it: still-in players share 2nd after an alt win
    const request = buildMatchRequest(match.players, { ...match.gameState, altWin: isAltWin }, winner, { includeBorrowedDecks: false });
    if (request.player_deck_pairs.length < 2) {
      setSaveError('Saving needs 2 registered players');
      return;
    }
    const registered = match.players.filter((p): p is PlayerSlot & { playerId: string; deckId: string } => isRegisteredWithDeck(p));
    cancelPush();
    setSaving(true);
    setSaveError(null);
    try {
      const result = await finishEventMatch({
        eventId: event.id,
        eventName: event.name,
        round,
        podIndex,
        isAltWin,
        request,
        players: registered.map((p) => ({ id: p.playerId, name: p.playerName })),
        decks: registered.map((p) => ({ id: p.deckId, name: p.deckName })),
      });
      if (result.type === 'duplicate') {
        setSaveError('This match was already recorded');
        return;
      }
      await clearSavedEventMatch();
      if (result.type === 'failed') Alert.alert("Couldn't complete the match", result.message);
      onClose();
    } catch {
      setSaveError("Couldn't save the match");
    } finally {
      setSaving(false);
    }
  };

  if (!event) {
    return (
      <Blocked
        title={query.isError ? "Couldn't load event" : null}
        onBack={onClose}
        onRetry={query.isError ? () => void query.refetch() : undefined}
      />
    );
  }
  if (setup.type === 'loading' || (setup.type === 'ready' && !match)) return <Blocked title={null} onBack={onClose} />;
  if (setup.type === 'blocked') return <Blocked title={setup.title} onBack={onClose} />;
  if (pending && !saving) return <Blocked title="Waiting to sync" onBack={onClose} />;
  if (!match) return null;

  return (
    <View style={styles.screen}>
      <StatusBar hidden />
      {match.currentStep === 'assignment' && eventOptions && (
        <AssignmentStep
          playerCount={match.playerCount}
          facing={getFacing(match)}
          initialPlayers={match.players}
          onComplete={(slots) => update((m) => startGame(m, slots, new Date()))}
          onBack={() => confirmLeave('Leave match?')}
          event={eventOptions}
        />
      )}

      {match.currentStep === 'game' && match.gameState && (
        <ActiveGame
          players={match.players}
          facing={getFacing(match)}
          gameState={match.gameState}
          isQuickPlay={false}
          commanderDamage={!isLimited(event)}
          onUpdateGameState={onUpdateGameState}
          onGameComplete={(winner, finalState) => {
            // An alt win from the seat menu starts the Alternative win switch on
            if (finalState.altWin) setAltWin(true);
            update((m) => finishGame(m, winner, finalState));
          }}
          onExit={leave}
          onPlayAgain={leave}
        />
      )}

      {match.currentStep === 'winner' && (
        <WinnerStep
          players={match.players}
          gameState={match.gameState && { ...match.gameState, altWin: isAltWin }}
          winnerPosition={match.winnerPosition}
          saving={saving}
          error={saveError}
          saveLabel="Save"
          altWin={isDraft(event) ? undefined : { value: isAltWin, onChange: setAltWin }}
          onDiscard={() => confirmLeave('Discard match?')}
          onSave={() => void save()}
        />
      )}
    </View>
  );
}

/** Loading (no title) or a reason the table can't be played, with a way out */
function Blocked({ title, onBack, onRetry }: { title: string | null; onBack: () => void; onRetry?: () => void }) {
  const blocked = useBlockedStyles();
  return (
    <View style={blocked.screen}>
      <StatusBar hidden />
      {title ? (
        <Text variant="displayM" align="center">
          {title}
        </Text>
      ) : (
        <Loading />
      )}
      <View style={blocked.row}>
        {onRetry ? (
          <Button size="s" onPress={onRetry}>
            Try again
          </Button>
        ) : null}
        <Button size="s" variant="secondary" onPress={onBack}>
          Back
        </Button>
      </View>
    </View>
  );
}

// The frame behind the tracker's steps keeps the live game's own background
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: liveGameColors.background },
});

const useBlockedStyles = makeStyles(({ colors, space }) => ({
  screen: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space[4], backgroundColor: colors.bgCanvas },
  row: { flexDirection: 'row', gap: space[3] },
}));
