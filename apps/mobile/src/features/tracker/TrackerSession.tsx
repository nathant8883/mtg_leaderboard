/**
 * The full-screen match tracker: setup -> assignment -> game -> winner -> save
 * (port of web's MatchTracker page). Landscape and screen-awake for its whole
 * lifetime; portrait is restored on the way out.
 */
import {
  buildMatchRequest,
  getFacing,
  isRegisteredWithDeck,
  type ActiveGameState,
  type MatchState,
  type PlayerSlot,
} from '@podpal/core';
import { legacyColors as colors } from '@podpal/tokens';
import { useKeepAwake } from 'expo-keep-awake';
import * as ScreenOrientation from 'expo-screen-orientation';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';

import { AssignmentStep } from '@/features/tracker/assign/AssignmentStep';
import { ActiveGame } from '@/features/tracker/game/ActiveGame';
import {
  finishGame,
  newMatchState,
  playAgain,
  startAssignment,
  startGame,
  startQuickPlay,
} from '@/features/tracker/matchState';
import { clearSavedMatch, loadSavedMatch, saveMatch } from '@/features/tracker/savedMatch';
import { SetupStep } from '@/features/tracker/setup/SetupStep';
import { WinnerStep } from '@/features/tracker/winner/WinnerStep';
import { saveMatch as queueMatch } from '@/lib/offlineQueue';

export type TrackerMode = 'new' | 'quick' | 'resume';

/** Landscape while mounted, portrait again on the way out (event matches use it too) */
export function useLandscape() {
  useEffect(() => {
    ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE).catch(() => {});
    return () => {
      ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});
    };
  }, []);
}

const SAVE_ERRORS = {
  guestWinner: 'Winner must be a registered player with a deck',
  tooFew: 'Saving needs 2 registered players',
  duplicate: 'This match was already recorded',
  failed: "Couldn't save the match",
} as const;

export function TrackerSession({ mode, onClose }: { mode: TrackerMode; onClose: () => void }) {
  useKeepAwake();
  useLandscape();

  const [match, setMatch] = useState<MatchState | null>(() => (mode === 'resume' ? null : newMatchState(mode === 'quick')));
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Resume loads the saved game; a new game replaces it
  useEffect(() => {
    if (mode !== 'resume') {
      void clearSavedMatch();
      return;
    }
    let cancelled = false;
    void loadSavedMatch().then((saved) => {
      if (!cancelled) setMatch(saved ?? newMatchState(false));
    });
    return () => {
      cancelled = true;
    };
  }, [mode]);

  // Persist every change
  useEffect(() => {
    if (match) void saveMatch(match);
  }, [match]);

  const update = useCallback((fn: (m: MatchState) => MatchState) => setMatch((m) => (m ? fn(m) : m)), []);

  const discard = useCallback(() => {
    void clearSavedMatch();
    setSaveError(null);
    setMatch((m) => newMatchState(m?.isQuickPlay ?? false));
  }, []);

  // Hardware back outside the game: assignment steps back, elsewhere leave
  const step = match?.currentStep;
  useEffect(() => {
    if (step !== 'assignment') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      update((m) => ({ ...m, currentStep: 'setup' }));
      return true;
    });
    return () => sub.remove();
  }, [step, update]);

  const onUpdateGameState = useCallback(
    (gameState: ActiveGameState) => update((m) => ({ ...m, gameState })),
    [update],
  );

  /** Queue the finished match (and sync it if online). True when queued. */
  const record = async (m: MatchState): Promise<boolean> => {
    if (!m.gameState || !m.winnerPosition) return false;
    const winner = m.players.find((p) => p.position === m.winnerPosition);
    if (!isRegisteredWithDeck(winner)) {
      setSaveError(SAVE_ERRORS.guestWinner);
      return false;
    }
    const request = buildMatchRequest(m.players, m.gameState, winner);
    if (request.player_deck_pairs.length < 2) {
      setSaveError(SAVE_ERRORS.tooFew);
      return false;
    }
    const registered = m.players.filter((p): p is PlayerSlot & { playerId: string; deckId: string } => isRegisteredWithDeck(p));
    setSaving(true);
    setSaveError(null);
    try {
      const result = await queueMatch(
        request,
        registered.map((p) => ({ id: p.playerId, name: p.playerName })),
        registered.map((p) => ({ id: p.deckId, name: p.deckName })),
      );
      if (result === 'duplicate') {
        setSaveError(SAVE_ERRORS.duplicate);
        return false;
      }
      return true;
    } catch {
      setSaveError(SAVE_ERRORS.failed);
      return false;
    } finally {
      setSaving(false);
    }
  };

  if (!match) return <View style={styles.screen} />;

  return (
    <View style={styles.screen}>
      <StatusBar hidden />
      {match.currentStep === 'setup' && (
        <SetupStep
          initialPlayerCount={match.playerCount}
          initialStartingLife={match.startingLife}
          initialFacing={getFacing(match)}
          isQuickPlay={!!match.isQuickPlay}
          canQuickPlay
          onNext={(count, life, facing) => update((m) => startAssignment(m, count, life, facing))}
          onQuickPlay={(count, life, facing) => update((m) => startQuickPlay(m, count, life, new Date(), facing))}
          onExit={() => {
            void clearSavedMatch();
            onClose();
          }}
        />
      )}

      {match.currentStep === 'assignment' && (
        <AssignmentStep
          playerCount={match.playerCount}
          facing={getFacing(match)}
          initialPlayers={match.players}
          onComplete={(slots) => update((m) => startGame(m, slots, new Date()))}
          onBack={() => update((m) => ({ ...m, currentStep: 'setup' }))}
        />
      )}

      {match.currentStep === 'game' && match.gameState && (
        <ActiveGame
          players={match.players}
          facing={getFacing(match)}
          gameState={match.gameState}
          isQuickPlay={!!match.isQuickPlay}
          onUpdateGameState={onUpdateGameState}
          onGameComplete={(winner, finalState) => update((m) => finishGame(m, winner, finalState))}
          onExit={discard}
          onPlayAgain={discard}
        />
      )}

      {match.currentStep === 'winner' && (
        <WinnerStep
          players={match.players}
          gameState={match.gameState}
          winnerPosition={match.winnerPosition}
          saving={saving}
          error={saveError}
          onDiscard={discard}
          onSave={async () => {
            if (await record(match)) {
              await clearSavedMatch();
              onClose();
            }
          }}
          onPlayAgain={async () => {
            if (await record(match)) update(playAgain);
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
});
