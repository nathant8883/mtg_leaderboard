/**
 * The full-screen match tracker: new game -> seats -> game -> winner -> save.
 * Landscape and screen-awake for its whole lifetime; portrait is restored on the way out.
 */
import {
  buildMatchRequest,
  getFacing,
  isRegisteredWithDeck,
  type ActiveGameState,
  type MatchState,
  type PlayerSlot,
} from '@podpal/core';
import { useKeepAwake } from 'expo-keep-awake';
import * as ScreenOrientation from 'expo-screen-orientation';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { BackHandler, View } from 'react-native';

import { AssignmentStep } from '@/features/tracker/assign/AssignmentStep';
import { ActiveGame } from '@/features/tracker/game/ActiveGame';
import { colors as liveGameColors } from '@/features/tracker/liveGameTheme';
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
import { makeStyles } from '@/theme';
import { showToast } from '@/ui';

export type TrackerMode = 'new' | 'quick' | 'resume';

/**
 * Landscape while mounted, portrait again on the way out (event matches use it too). While
 * `playing` (the live game is on screen) it holds the landscape side the phone is on, so tipping
 * the phone over doesn't spin the table round.
 */
export function useLandscape(playing = false) {
  // Declared first so that on the way out its cleanup runs before the portrait lock below
  useEffect(() => {
    if (!playing) return;
    let cancelled = false;
    ScreenOrientation.getOrientationAsync()
      .then((now) => {
        if (cancelled) return;
        const side =
          now === ScreenOrientation.Orientation.LANDSCAPE_LEFT
            ? ScreenOrientation.OrientationLock.LANDSCAPE_LEFT
            : now === ScreenOrientation.Orientation.LANDSCAPE_RIGHT
              ? ScreenOrientation.OrientationLock.LANDSCAPE_RIGHT
              : null;
        if (side !== null) return ScreenOrientation.lockAsync(side);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE).catch(() => {});
    };
  }, [playing]);

  useEffect(() => {
    ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE).catch(() => {});
    return () => {
      ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});
    };
  }, []);
}

export function TrackerSession({ mode, onClose }: { mode: TrackerMode; onClose: () => void }) {
  useKeepAwake();
  const styles = useStyles();

  const [match, setMatch] = useState<MatchState | null>(() => (mode === 'resume' ? null : newMatchState(mode === 'quick')));
  useLandscape(match?.currentStep === 'game');
  const [saving, setSaving] = useState(false);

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

  // Back to New game. Only Quick Play as it was opened stays Quick Play: a game started with the lightning button goes back to the whole screen
  const discard = useCallback(() => {
    void clearSavedMatch();
    setMatch(newMatchState(mode === 'quick'));
  }, [mode]);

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

  /** Queue the finished game (and sync it if online), and keep its table. True when queued. */
  const record = async (m: MatchState): Promise<boolean> => {
    if (!m.gameState || !m.winnerPosition) return false;
    const winner = m.players.find((p) => p.position === m.winnerPosition);
    if (!isRegisteredWithDeck(winner)) {
      showToast('The winner must be a player with a deck');
      return false;
    }
    const request = buildMatchRequest(m.players, m.gameState, winner);
    if (request.player_deck_pairs.length < 2) {
      showToast('A saved game needs 2 players with decks');
      return false;
    }
    const registered = m.players.filter((p): p is PlayerSlot & { playerId: string; deckId: string } => isRegisteredWithDeck(p));
    setSaving(true);
    try {
      const result = await queueMatch(
        request,
        registered.map((p) => ({ id: p.playerId, name: p.playerName })),
        registered.map((p) => ({ id: p.deckId, name: p.deckName })),
      );
      if (result === 'duplicate') {
        showToast('This game is already saved');
        return false;
      }
      showToast(result === 'synced' ? 'Game saved' : 'Game saved offline');
      return true;
    } catch {
      showToast("Couldn't save the game");
      return false;
    } finally {
      setSaving(false);
    }
  };

  if (!match) return <View style={styles.screen} />;

  // The live game keeps the backdrop it has always had; every other step is a v2 screen on the canvas
  const inGame = match.currentStep === 'game' && !!match.gameState;

  return (
    <View style={[styles.screen, inGame && { backgroundColor: liveGameColors.background }]}>
      <StatusBar hidden />
      {match.currentStep === 'setup' && (
        <SetupStep
          initialPlayerCount={match.playerCount}
          initialStartingLife={match.startingLife}
          initialFacing={getFacing(match)}
          isQuickPlay={!!match.isQuickPlay}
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

      {inGame && match.gameState && (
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
          error={null}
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

const useStyles = makeStyles(({ colors }) => ({
  screen: { flex: 1, backgroundColor: colors.bgCanvas },
}));
