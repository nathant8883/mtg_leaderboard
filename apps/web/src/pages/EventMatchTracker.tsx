import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { eventApi, matchApi } from '../services/api';
import type { TournamentEvent, DraftDeck } from '../services/api';
import { routes } from '../routes';
import { Button, EmptyState, showToast } from '../ui';

// Reuse existing match tracker components
import PlayerAssignment from '../components/match-tracker/PlayerAssignment';
import ActiveGame from '../components/match-tracker/ActiveGame';
import WinnerScreen from '../components/match-tracker/WinnerScreen';
import LandscapePrompt from '../components/LandscapePrompt';
import { LoadingScreen } from '../components/LoadingScreen';
import ExitConfirmModal from '../components/match-tracker/ExitConfirmModal';
import { useWakeLock } from '../hooks/useWakeLock';
import { useOrientationLock } from '../hooks/useOrientationLock';

import {
  buildMatchRequest,
  createInitialGameState,
  getFacing,
  getTotalSlots,
  isRegisteredWithDeck,
  type PlayerSlot,
  type ActiveGameState,
  type MatchState,
  type LayoutType,
} from '@podpal/core';

const EVENT_MATCH_POINTER_KEY = 'mtg_active_event_match';

/** What a failed API call carries: the status and the server's reason */
type ApiFailure = { response?: { status?: number; data?: { detail?: string } } };

interface EventMatchSavedState {
  matchState: MatchState;
  isAltWin: boolean;
  eventId: string;
  podIndex: number;
  currentRound: number;
  savedAt: number;
}

export function EventMatchTracker() {
  const { eventId, podIndex: podIndexStr } = useParams<{ eventId: string; podIndex: string }>();
  const navigate = useNavigate();
  const podIndex = parseInt(podIndexStr || '0', 10);

  // Prevent screen timeout during match play
  useWakeLock();


  const [event, setEvent] = useState<TournamentEvent | null>(null);
  const [podPlayerIds, setPodPlayerIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [matchState, setMatchState] = useState<MatchState | null>(null);
  // Landscape throughout; during the live game, held on the side the phone is on
  const orientationLockStatus = useOrientationLock(matchState?.currentStep === 'game');
  const [showExitModal, setShowExitModal] = useState(false);
  const [isAltWin, setIsAltWin] = useState(false);
  const [saving, setSaving] = useState(false);
  const [currentRound, setCurrentRound] = useState<number>(0);

  const storageKey = useMemo(
    () => `mtg_event_match_${eventId}_${podIndex}`,
    [eventId, podIndex]
  );

  // Load event data + players on mount
  useEffect(() => {
    if (!eventId) return;

    const loadData = async () => {
      try {
        setLoading(true);
        setError(null);

        const eventData = await eventApi.getById(eventId);
        setEvent(eventData);
        setCurrentRound(eventData.current_round);

        // Find the current round
        const currentRound = eventData.rounds.find(
          (r) => r.round_number === eventData.current_round
        );

        if (!currentRound) {
          setError('Current round not found');
          return;
        }

        // Find the pod
        const pod = currentRound.pods[podIndex];
        if (!pod) {
          setError(`Pod ${podIndex} not found in round ${eventData.current_round}`);
          return;
        }

        setPodPlayerIds(pod.player_ids);

        // Try to restore from localStorage
        const saved = localStorage.getItem(storageKey);
        if (saved) {
          try {
            const parsed: EventMatchSavedState = JSON.parse(saved);

            // Validate: round matches, pod is still in_progress, not older than 24h
            const isRoundMatch = parsed.currentRound === eventData.current_round;
            const isPodInProgress = pod.match_status === 'in_progress';
            const isRecent = Date.now() - parsed.savedAt < 24 * 60 * 60 * 1000;

            if (isRoundMatch && isPodInProgress && isRecent) {
              // Convert startTime string back to Date
              if (parsed.matchState.gameState?.startTime) {
                parsed.matchState.gameState.startTime = new Date(
                  parsed.matchState.gameState.startTime
                );
              }
              setMatchState(parsed.matchState);
              setIsAltWin(parsed.isAltWin);
              return;
            }
          } catch (e) {
            console.error('[EventMatchTracker] Failed to parse saved state:', e);
          }
          // Invalid saved state — clear it
          localStorage.removeItem(storageKey);
          localStorage.removeItem(EVENT_MATCH_POINTER_KEY);
        }

        // Create empty slots like regular MatchTracker
        // For odd player counts, create extra slots so players can choose positions
        const podSize = pod.player_ids.length;
        const totalSlots = getTotalSlots(podSize);
        const emptyPlayers: PlayerSlot[] = Array.from({ length: totalSlots }, (_, i) => ({
          position: i + 1,
          playerId: null,
          playerName: '',
          deckId: null,
          deckName: '',
          commanderName: '',
          commanderImageUrl: '',
          isGuest: false,
        }));

        // Initialize match state starting at assignment step (player + deck selection)
        const startingLife = eventData.game_mode === 'limited' ? 20 : 40;

        setMatchState({
          playerCount: podSize,
          players: emptyPlayers,
          layout: 'table' as LayoutType,
          startingLife,
          currentStep: 'assignment',
        });
      } catch (err) {
        console.error('[EventMatchTracker] Failed to load data:', err);
        const failure = err as ApiFailure | null;
        const message = failure?.response?.data?.detail || 'Failed to load event data';
        setError(message);

        // If the event no longer exists (404), clear localStorage pointers
        // so the user isn't stuck being redirected to a dead event
        if (failure?.response?.status === 404) {
          localStorage.removeItem(storageKey);
          localStorage.removeItem(EVENT_MATCH_POINTER_KEY);
        }
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [eventId, podIndex, storageKey]);

  // Auto-save to localStorage whenever match state changes
  useEffect(() => {
    if (!matchState || !eventId || !event) return;
    if (matchState.players.length === 0) return;

    const savedState: EventMatchSavedState = {
      matchState,
      isAltWin,
      eventId,
      podIndex,
      currentRound: event.current_round,
      savedAt: Date.now(),
    };
    localStorage.setItem(storageKey, JSON.stringify(savedState));
    localStorage.setItem(EVENT_MATCH_POINTER_KEY, JSON.stringify({ eventId, podIndex }));
  }, [matchState, isAltWin, eventId, podIndex, event, storageKey]);

  // Sync game state to backend for live broadcast view
  const syncTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSyncedEliminationCount = useRef<number>(0);

  useEffect(() => {
    if (!eventId || !event || !matchState?.gameState || matchState.currentStep !== 'game') return;

    const gameState = matchState.gameState;
    const players = matchState.players;

    // Build player-ID-keyed state from position-keyed state
    const playerStates: Record<string, { player_id: string; life: number; eliminated: boolean; eliminated_by_player_id?: string; elimination_type?: string }> = {};
    for (const player of players) {
      if (!player.playerId) continue;
      const ps = gameState.playerStates[player.position];
      if (!ps) continue;
      playerStates[player.playerId] = {
        player_id: player.playerId,
        life: ps.life,
        eliminated: ps.eliminated,
        eliminated_by_player_id: ps.eliminatedByPlayerId,
        elimination_type: ps.eliminationType,
      };
    }

    const payload = {
      elapsed_seconds: gameState.elapsedSeconds,
      player_states: playerStates,
    };

    // Check if an elimination just happened (immediate sync)
    const currentEliminationCount = Object.values(gameState.playerStates).filter(ps => ps.eliminated).length;
    const isNewElimination = currentEliminationCount > lastSyncedEliminationCount.current;

    if (isNewElimination) {
      lastSyncedEliminationCount.current = currentEliminationCount;
      // Immediate sync for eliminations
      if (syncTimeoutRef.current) clearTimeout(syncTimeoutRef.current);
      eventApi.updateGameState(eventId, event.current_round, podIndex, payload).catch(err =>
        console.warn('[EventMatchTracker] Failed to sync game state:', err)
      );
      return;
    }

    // Debounced sync for regular updates (life changes, timer)
    if (syncTimeoutRef.current) clearTimeout(syncTimeoutRef.current);
    syncTimeoutRef.current = setTimeout(() => {
      eventApi.updateGameState(eventId, event.current_round, podIndex, payload).catch(err =>
        console.warn('[EventMatchTracker] Failed to sync game state:', err)
      );
    }, 1500);

    return () => {
      if (syncTimeoutRef.current) clearTimeout(syncTimeoutRef.current);
    };
  }, [matchState?.gameState, matchState?.players, matchState?.currentStep, eventId, event, podIndex]);

  // Report individual deck selection to backend for TV live view (progressive reveal)
  const handleDeckSelected = useCallback(
    (playerId: string, deckId: string) => {
      if (eventId && currentRound > 0 && podIndex >= 0) {
        eventApi.setDeck(eventId, currentRound, podIndex, playerId, deckId).catch((err) =>
          console.warn('[EventMatchTracker] Failed to report deck selection:', err)
        );
      }
    },
    [eventId, currentRound, podIndex],
  );

  // Handle player assignment (deck selection) completion
  const handlePlayerAssignment = useCallback(
    (players: PlayerSlot[]) => {
      if (!matchState) return;

      // Filter out empty slots (for odd-number games where we create extra slots)
      const activePlayers = players.filter((p) => p.playerId !== null);

      // Initialize game state
      const gameState = createInitialGameState(
        activePlayers.map((p) => p.position),
        matchState.startingLife,
        new Date()
      );

      setMatchState({
        ...matchState,
        players: activePlayers,
        currentStep: 'game',
        gameState,
      });
    },
    [matchState, eventId, currentRound, podIndex]
  );

  // Handle game completion
  const handleGameComplete = useCallback(
    (winnerPosition: number, finalGameState?: ActiveGameState) => {
      if (!matchState || (!finalGameState && !matchState.gameState)) return;

      // An alt win from the seat menu turns the event's Alternative win on
      if (finalGameState?.altWin) setIsAltWin(true);
      setMatchState({
        ...matchState,
        gameState: finalGameState || matchState.gameState,
        currentStep: 'winner',
        winnerPosition,
      });
    },
    [matchState]
  );

  // Handle match save — creates match + completes tournament match
  const handleMatchSave = useCallback(async () => {
    if (!matchState?.gameState || !matchState.winnerPosition || !event || !eventId) return;

    try {
      setSaving(true);

      const winner = matchState.players.find(
        (p) => p.position === matchState.winnerPosition
      );
      if (!isRegisteredWithDeck(winner)) {
        showToast('The winner must be a player with a deck');
        return;
      }

      // Event matches have never sent borrowed_from_player_id
      // The winner screen's Alternative win decides it, the placings with it
      const matchRequest = buildMatchRequest(matchState.players, { ...matchState.gameState, altWin: isAltWin }, winner, {
        includeBorrowedDecks: false,
      });

      // Step 1: Save match to server
      const savedMatch = await matchApi.create(matchRequest);

      // Step 2: Complete the tournament match (updates scores)
      await eventApi.completeMatch(
        eventId,
        event.current_round,
        podIndex,
        savedMatch.id!,
        isAltWin
      );

      localStorage.removeItem(storageKey);
      localStorage.removeItem(EVENT_MATCH_POINTER_KEY);
      showToast('Game saved');
      navigate(routes.event(eventId));
    } catch (err) {
      console.error('[EventMatchTracker] Failed to save event match:', err);
      const message = (err as ApiFailure | null)?.response?.data?.detail || "Couldn't save the game";
      showToast(message);
    } finally {
      setSaving(false);
    }
  }, [matchState, event, eventId, podIndex, isAltWin, navigate, storageKey]);

  // Handle match discard — cancel match on backend and navigate back
  const handleMatchDiscard = useCallback(async () => {
    localStorage.removeItem(storageKey);
    localStorage.removeItem(EVENT_MATCH_POINTER_KEY);
    if (eventId && event) {
      try {
        await eventApi.cancelMatch(eventId, event.current_round, podIndex);
      } catch (err) {
        // Best-effort cancel — still navigate away even if it fails
        console.warn('[EventMatchTracker] Failed to cancel match:', err);
      }
      navigate(routes.event(eventId));
    } else {
      navigate(routes.home());
    }
  }, [eventId, event, podIndex, navigate, storageKey]);

  // Exit game handlers
  const handleExitGame = useCallback(() => {
    setShowExitModal(true);
  }, []);

  const handleExitCancel = useCallback(() => {
    setShowExitModal(false);
  }, []);

  const handleExitConfirm = useCallback(async () => {
    setShowExitModal(false);
    localStorage.removeItem(storageKey);
    localStorage.removeItem(EVENT_MATCH_POINTER_KEY);

    // Cancel match on backend (best-effort)
    if (eventId && event) {
      try {
        await eventApi.cancelMatch(eventId, event.current_round, podIndex);
      } catch (err) {
        console.warn('[EventMatchTracker] Failed to cancel match:', err);
      }
    }

    navigate(eventId ? routes.event(eventId) : routes.home());
  }, [storageKey, eventId, event, podIndex, navigate]);

  // Loading state
  if (loading) {
    return <LoadingScreen />;
  }

  // Error state
  if (error || !matchState) {
    return (
      <div className="play-screen play-screen--centre">
        <EmptyState icon="flag" title={error || "Couldn't load the game"}>
          <div className="play-picker__empty-actions">
            <Button size="s" onClick={() => navigate(eventId ? routes.event(eventId) : routes.home())}>
              Back to event
            </Button>
            <Button
              size="s"
              variant="secondary"
              onClick={() => {
                localStorage.removeItem(storageKey);
                localStorage.removeItem(EVENT_MATCH_POINTER_KEY);
                navigate(routes.home());
              }}
            >
              Home
            </Button>
          </div>
        </EmptyState>
      </div>
    );
  }

  // The live game keeps the backdrop it has always had (the live game fence in index.css);
  // every other step is a v2 screen on the canvas.
  const inGame = matchState.currentStep === 'game' && matchState.gameState;

  return (
    <div className={inGame ? 'live-game-backdrop' : 'play-screen'}>
      {/* Landscape orientation prompt - only visible in portrait mode */}
      <LandscapePrompt isOrientationLocked={orientationLockStatus === 'locked'} />

      <ExitConfirmModal
        isOpen={showExitModal}
        onCancel={handleExitCancel}
        onConfirm={handleExitConfirm}
      />

      {matchState.currentStep === 'assignment' && (
        <PlayerAssignment
          playerCount={matchState.playerCount}
          players={matchState.players}
          layout={matchState.layout}
          facing={getFacing(matchState)}
          onComplete={handlePlayerAssignment}
          onBack={handleMatchDiscard}
          allowedPlayerIds={podPlayerIds}
          hideGuestOption={true}
          onDeckSelected={handleDeckSelected}
          isDraft={event?.event_type === 'draft'}
          gameMode={event?.game_mode}
          eventId={eventId}
          draftDecks={event?.draft_decks}
          onDraftDeckRegistered={(deck: DraftDeck) => {
            if (event) {
              const updatedDecks = [...(event.draft_decks || []).filter(d => d.player_id !== deck.player_id), deck];
              setEvent({ ...event, draft_decks: updatedDecks });
            }
          }}
        />
      )}

      {matchState.currentStep === 'game' && matchState.gameState && (
        <ActiveGame
          players={matchState.players}
          layout={matchState.layout}
          facing={getFacing(matchState)}
          gameState={matchState.gameState}
          onGameComplete={handleGameComplete}
          onExit={handleExitGame}
          onUpdateGameState={(newGameState) =>
            setMatchState({ ...matchState, gameState: newGameState })
          }
          isQuickPlay={false}
          onReset={handleMatchDiscard}
          gameMode={event?.game_mode}
        />
      )}

      {matchState.currentStep === 'winner' && (
        <WinnerScreen
          players={matchState.players}
          gameState={matchState.gameState && { ...matchState.gameState, altWin: isAltWin }}
          winnerPosition={matchState.winnerPosition}
          onSave={handleMatchSave}
          onDiscard={handleMatchDiscard}
          showAltWinToggle={true}
          isAltWin={isAltWin}
          onAltWinChange={setIsAltWin}
          saving={saving}
        />
      )}
    </div>
  );
}

export default EventMatchTracker;
