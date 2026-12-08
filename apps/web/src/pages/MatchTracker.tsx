import { useState, useEffect, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import GameSetup from '../components/match-tracker/GameSetup';
import PlayerAssignment from '../components/match-tracker/PlayerAssignment';
import ActiveGame from '../components/match-tracker/ActiveGame';
import WinnerScreen from '../components/match-tracker/WinnerScreen';
import LandscapePrompt from '../components/LandscapePrompt';
import ExitConfirmModal from '../components/match-tracker/ExitConfirmModal';
import { useAuth } from '../contexts/AuthContext';
import { usePod, getCachedPodMemberIds } from '../contexts/PodContext';
import { playerApi, deckApi, matchApi, Player, Deck } from '../services/api';
import offlineQueue from '../services/offlineQueue';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useWakeLock } from '../hooks/useWakeLock';
import { useOrientationLock } from '../hooks/useOrientationLock';
import { routes } from '../routes';
import { Button, Sheet, SheetActions, showToast } from '../ui';
import {
  buildMatchRequest,
  createInitialGameState,
  getFacing,
  isRegisteredWithDeck,
  lastTableFromMatch,
  lastTableFromState,
  lastTableKey,
  lastTableSlots,
  parseLastTable,
  restoreLastTable,
  serializeLastTable,
  tableFaces,
  tableSlots,
  type ActiveGameState,
  type Facing,
  type LastTable,
  type MatchState,
  type PlayerSlot,
} from '@podpal/core';

export type { LayoutType, StepType, PlayerSlot, PlayerGameState, ActiveGameState, MatchState } from '@podpal/core';

const STORAGE_KEY = 'mtg_active_match';

/** The table kept on this device for a pod, or the one kept before the pod was known */
function readLastTable(podId: string | null | undefined): LastTable | null {
  try {
    return parseLastTable(localStorage.getItem(lastTableKey(podId))) ?? parseLastTable(localStorage.getItem(lastTableKey()));
  } catch {
    return null;
  }
}

function MatchTracker() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { currentPlayer, isGuest } = useAuth();
  const { currentPod, loading: podLoading } = usePod();
  const { isOnline } = useOnlineStatus();

  // Prevent screen timeout during match play
  useWakeLock();

  // Lock screen orientation to landscape
  const orientationLockStatus = useOrientationLock();

  // Detect quick play mode from URL
  const isQuickPlayMode = searchParams.get('mode') === 'quick';

  // Redirect authenticated users without a pod (unless in quick play mode or resuming a saved game)
  useEffect(() => {
    // Don't redirect if there's a saved game to resume
    const savedMatch = localStorage.getItem(STORAGE_KEY);
    if (savedMatch) {
      return; // Let the user resume their game
    }

    // Only redirect if no saved game and user has no pod
    if (!isQuickPlayMode && !isGuest && currentPlayer && !currentPod && !podLoading) {
      navigate(routes.home());
    }
  }, [isQuickPlayMode, isGuest, currentPlayer, currentPod, podLoading, navigate]);

  const [players, setPlayers] = useState<Player[]>([]);
  const [decks, setDecks] = useState<Deck[]>([]);
  const [matchState, setMatchState] = useState<MatchState>(() => {
    // Try to load from localStorage on mount
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        // Convert startTime string back to Date
        if (parsed.gameState?.startTime) {
          parsed.gameState.startTime = new Date(parsed.gameState.startTime);
        }
        return parsed;
      } catch (e) {
        console.error('Failed to parse saved match state:', e);
      }
    }
    // Default initial state
    return {
      playerCount: 4,
      players: [],
      layout: 'table',
      startingLife: 40,
      currentStep: 'setup',
      isQuickPlay: isQuickPlayMode,
    };
  });

  const [showResumeModal, setShowResumeModal] = useState(false);
  const [showExitModal, setShowExitModal] = useState(false);

  // Check for saved match on mount
  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && matchState.currentStep === 'setup' && matchState.players.length === 0) {
      setShowResumeModal(true);
    }
  }, []);

  // Save to localStorage whenever state changes (except on initial load)
  useEffect(() => {
    if (matchState.players.length > 0) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(matchState));
    }
  }, [matchState]);

  // Load players and decks - SW cache will serve if available
  // Re-runs on pod switch to pick up new pod-scoped data
  useEffect(() => {
    const loadData = async () => {
      try {
        const [playersData, decksData] = await Promise.all([
          playerApi.getAll(),
          deckApi.getAll(),
        ]);

        // Client-side pod filter: safety net against stale/unscoped cached data
        const cachedMemberIds = getCachedPodMemberIds();
        if (cachedMemberIds && !isGuest) {
          setPlayers(playersData.filter(p => p.id && cachedMemberIds.includes(p.id)));
          setDecks(decksData.filter(d => d.player_id && cachedMemberIds.includes(d.player_id)));
        } else {
          setPlayers(playersData);
          setDecks(decksData);
        }
      } catch (error) {
        console.error('[MatchTracker] Failed to load data:', error);
      }
    };
    loadData();

    const handlePodSwitch = () => loadData();
    window.addEventListener('podSwitched', handlePodSwitch);
    return () => window.removeEventListener('podSwitched', handlePodSwitch);
  }, [isGuest]);

  // Same table: the last table kept on this device, otherwise the pod's most recent game
  const podId = currentPod?.id ?? null;
  const [keptTable, setKeptTable] = useState<LastTable | null>(() => readLastTable(podId));
  const [recentTable, setRecentTable] = useState<LastTable | null>(null);

  useEffect(() => {
    setKeptTable(readLastTable(podId));
  }, [podId]);

  const signedInId = currentPlayer?.id ?? null;
  useEffect(() => {
    if (isGuest || !signedInId || !podId) {
      setRecentTable(null);
      return;
    }
    let stale = false;
    matchApi
      .getRecent(1)
      .then((matches) => {
        if (!stale) setRecentTable(lastTableFromMatch(matches[0]));
      })
      .catch(() => {
        if (!stale) setRecentTable(null);
      });
    return () => {
      stale = true;
    };
  }, [isGuest, signedInId, podId]);

  const sameTable = useMemo(
    () => restoreLastTable(keptTable, { players, decks }) ?? restoreLastTable(recentTable, { players, decks }),
    [keptTable, recentTable, players, decks],
  );
  const sameTableFaces = useMemo(
    () =>
      sameTable
        ? tableFaces(sameTable, players).map((face) => ({
            key: face.key,
            name: face.name,
            src: face.photo,
          }))
        : null,
    [sameTable, players],
  );

  /** Keep the table of the game being saved, for Same table next time */
  const keepTable = () => {
    try {
      const table = lastTableFromState(matchState);
      localStorage.setItem(lastTableKey(podId), serializeLastTable(table));
      setKeptTable(table);
    } catch (error) {
      console.error('[MatchTracker] Failed to keep the table:', error);
    }
  };

  const handleSameTable = () => {
    if (!sameTable) return;
    setMatchState({
      playerCount: sameTable.playerCount,
      players: tableSlots(sameTable.playerCount, sameTable.facing, lastTableSlots(sameTable)),
      layout: 'table',
      facing: sameTable.facing,
      startingLife: sameTable.startingLife,
      currentStep: 'assignment',
      isQuickPlay: false,
    });
  };

  const handleGameConfig = (playerCount: number, startingLife: number, facing: Facing, quickPlay?: boolean) => {
    // In quick play mode, skip assignment and auto-generate players
    const isQuickPlayGame = quickPlay || matchState.isQuickPlay;
    if (isQuickPlayGame) {
      // Create guest players with numbered names
      const quickPlayers: PlayerSlot[] = Array.from({ length: playerCount }, (_, i) => ({
        position: i + 1,
        playerId: null,
        playerName: `Player ${i + 1}`,
        deckId: null,
        deckName: 'Deck',
        commanderName: 'Commander',
        commanderImageUrl: '',
        isGuest: true,
      }));

      // Initialize game state and jump directly to game
      const gameState = createInitialGameState(quickPlayers.map(p => p.position), startingLife, new Date());

      setMatchState({
        ...matchState,
        playerCount,
        players: quickPlayers,
        facing,
        startingLife,
        currentStep: 'game',
        gameState,
        isQuickPlay: true,
      });
    } else {
      // Normal mode - go to player assignment with every slot of the table open.
      // Facing across or one way, odd player counts (3, 5) get an extra slot so players can choose their positions:
      // 3 players -> 4 slots (2x2 grid), 5 players -> 6 slots (3x2 grid). Facing outward every slot is a seat.
      setMatchState({
        ...matchState,
        playerCount,
        players: tableSlots(playerCount, facing),
        layout: 'table',
        facing,
        startingLife,
        currentStep: 'assignment',
      });
    }
  };

  const handlePlayerAssignment = (players: PlayerSlot[]) => {
    // Filter out empty slots (for odd-number games where we create extra slots)
    const activePlayers = players.filter(p => p.playerId !== null);

    // Initialize game state
    const gameState = createInitialGameState(activePlayers.map(p => p.position), matchState.startingLife, new Date());

    setMatchState({
      ...matchState,
      players: activePlayers,
      currentStep: 'game',
      gameState,
    });
  };

  const handleGameComplete = (winnerPosition: number, finalGameState?: ActiveGameState) => {
    setMatchState({
      ...matchState,
      gameState: finalGameState || matchState.gameState,
      currentStep: 'winner',
      winnerPosition: winnerPosition,
    });
  };

  /**
   * Put the finished game in the offline queue (offline-first), and keep its table.
   * Returns the queued game, or null when it cannot be saved (the reason has been shown).
   */
  const queueMatch = async () => {
    if (!matchState.gameState || !matchState.winnerPosition) {
      console.error('Cannot save match: missing game state or winner');
      return null;
    }

    const winner = matchState.players.find(p => p.position === matchState.winnerPosition);
    if (!isRegisteredWithDeck(winner)) {
      showToast('The winner must be a player with a deck');
      return null;
    }

    // Guests are filtered out of the request
    const matchRequest = buildMatchRequest(matchState.players, matchState.gameState, winner);

    if (matchRequest.player_deck_pairs.length < 2) {
      showToast('A saved game needs 2 players with decks');
      return null;
    }

    const queuedMatch = await offlineQueue.addMatch(matchRequest, players, decks);

    if (!queuedMatch) {
      // Duplicate detected
      showToast('This game is already saved', { duration: 4000 });
      return null;
    }

    keepTable();
    return queuedMatch;
  };

  const handleMatchSave = async () => {
    try {
      const queuedMatch = await queueMatch();
      if (!queuedMatch) return;

      showToast(isOnline ? 'Game saved' : 'Game saved offline', { duration: 3000 });

      // Try to sync immediately if online
      if (isOnline) {
        await offlineQueue.syncMatch(queuedMatch.id, {
          onSuccess: () => {},
          onError: (error) => {
            console.error('[MatchTracker] Failed to sync match:', error);
            showToast(`Sync failed: ${error.message}`, { duration: 4000 });
          },
        });
      }

      // Clear localStorage after queuing (regardless of sync status)
      localStorage.removeItem(STORAGE_KEY);

      // Navigate back to dashboard
      navigate(routes.home());
    } catch (error) {
      console.error('Failed to save match:', error);
      showToast("Couldn't save the game");
    }
  };

  const handlePlayAgain = async () => {
    // Save the current match, then return to assignment with same players
    try {
      const queuedMatch = await queueMatch();
      if (!queuedMatch) return;

      showToast(isOnline ? 'Game saved' : 'Game saved offline', { duration: 2000 });

      // Try to sync immediately if online (don't block on this)
      if (isOnline) {
        offlineQueue.syncMatch(queuedMatch.id, {
          onSuccess: () => {},
          onError: (error) => console.error('[MatchTracker] Failed to sync match:', error),
        });
      }

      // Return to assignment screen with same players/positions, on the whole table:
      // the game kept only the seats that were taken, so the open slot of an odd table comes back.
      // Don't clear localStorage - will be updated by useEffect with new state
      setMatchState({
        ...matchState,
        players: tableSlots(matchState.playerCount, getFacing(matchState), matchState.players),
        currentStep: 'assignment',
        gameState: undefined,
        winnerPosition: undefined,
      });
    } catch (error) {
      console.error('Failed to save match:', error);
      showToast("Couldn't save the game");
    }
  };

  const handleMatchDiscard = () => {
    localStorage.removeItem(STORAGE_KEY);
    setMatchState({
      playerCount: 4,
      players: [],
      layout: 'table',
      startingLife: 40,
      currentStep: 'setup',
      // Only preserve quick play mode for guests (who came from login quick play)
      // Logged-in users should go back to normal setup to choose again
      isQuickPlay: isGuest ? matchState.isQuickPlay : false,
    });
  };

  const handleResumeGame = () => {
    setShowResumeModal(false);
    // State is already loaded from localStorage
  };

  const handleStartNewGame = () => {
    setShowResumeModal(false);
    localStorage.removeItem(STORAGE_KEY);
    setMatchState({
      playerCount: 4,
      players: [],
      layout: 'table',
      startingLife: 40,
      currentStep: 'setup',
      isQuickPlay: false, // Reset quick play when starting fresh
    });
  };

  const handleExitGame = () => {
    setShowExitModal(true);
  };

  const handleExitCancel = () => {
    setShowExitModal(false);
  };

  const handleExitConfirm = () => {
    setShowExitModal(false);
    handleMatchDiscard();
  };

  const onExitToHome = () => {
    // Exit from setup screen - no confirmation needed since no game started yet
    navigate(routes.home());
  };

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

      <Sheet open={showResumeModal} onClose={handleResumeGame} title="Resume game?">
        <SheetActions>
          <Button variant="secondary" onClick={handleStartNewGame}>
            Start new
          </Button>
          <Button onClick={handleResumeGame} data-autofocus>
            Resume
          </Button>
        </SheetActions>
      </Sheet>

      {matchState.currentStep === 'setup' && (
        <GameSetup
          initialPlayerCount={matchState.playerCount}
          initialStartingLife={matchState.startingLife}
          initialFacing={getFacing(matchState)}
          onComplete={handleGameConfig}
          onExit={onExitToHome}
          isQuickPlay={matchState.isQuickPlay}
          sameTable={matchState.isQuickPlay ? null : sameTableFaces}
          onSameTable={handleSameTable}
        />
      )}

      {matchState.currentStep === 'assignment' && (
        <PlayerAssignment
          playerCount={matchState.playerCount}
          players={matchState.players}
          layout={matchState.layout}
          facing={getFacing(matchState)}
          onComplete={handlePlayerAssignment}
          onBack={() => setMatchState({ ...matchState, currentStep: 'setup' })}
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
          isQuickPlay={matchState.isQuickPlay}
          onReset={handleMatchDiscard}
        />
      )}

      {matchState.currentStep === 'winner' && (
        <WinnerScreen
          players={matchState.players}
          gameState={matchState.gameState}
          winnerPosition={matchState.winnerPosition}
          onSave={handleMatchSave}
          onDiscard={handleMatchDiscard}
          onPlayAgain={handlePlayAgain}
        />
      )}
    </div>
  );
}

export default MatchTracker;
