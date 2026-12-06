import { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import GameSetup from '../components/match-tracker/GameSetup';
import PlayerAssignment from '../components/match-tracker/PlayerAssignment';
import ActiveGame from '../components/match-tracker/ActiveGame';
import WinnerScreen from '../components/match-tracker/WinnerScreen';
import LandscapePrompt from '../components/LandscapePrompt';
import ExitConfirmModal from '../components/match-tracker/ExitConfirmModal';
import { useAuth } from '../contexts/AuthContext';
import { usePod, getCachedPodMemberIds } from '../contexts/PodContext';
import { playerApi, deckApi, Player, Deck } from '../services/api';
import offlineQueue from '../services/offlineQueue';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useWakeLock } from '../hooks/useWakeLock';
import { useOrientationLock } from '../hooks/useOrientationLock';
import {
  buildMatchRequest,
  createInitialGameState,
  getFacing,
  isRegisteredWithDeck,
  seatSlotCount,
  type ActiveGameState,
  type Facing,
  type MatchState,
  type PlayerSlot,
} from '@podpal/core';

export type { LayoutType, StepType, PlayerSlot, PlayerGameState, ActiveGameState, MatchState } from '@podpal/core';

const STORAGE_KEY = 'mtg_active_match';

// A slot of the table nobody has been given yet
const emptySlot = (position: number): PlayerSlot => ({
  position,
  playerId: null,
  playerName: '',
  deckId: null,
  deckName: '',
  commanderName: '',
  commanderImageUrl: '',
  isGuest: false,
});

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
      navigate('/');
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
        console.log('[MatchTracker] Fetching players and decks...');
        const [playersData, decksData] = await Promise.all([
          playerApi.getAll(),
          deckApi.getAll(),
        ]);

        // Client-side pod filter: safety net against stale/unscoped cached data
        const cachedMemberIds = getCachedPodMemberIds();
        if (cachedMemberIds && !isGuest) {
          const filteredPlayers = playersData.filter(p => p.id && cachedMemberIds.includes(p.id));
          const filteredDecks = decksData.filter(d => d.player_id && cachedMemberIds.includes(d.player_id));
          setPlayers(filteredPlayers);
          setDecks(filteredDecks);
          console.log(`[MatchTracker] ✅ Loaded ${filteredPlayers.length} players and ${filteredDecks.length} decks (filtered from ${playersData.length}/${decksData.length})`);
        } else {
          setPlayers(playersData);
          setDecks(decksData);
          console.log(`[MatchTracker] ✅ Loaded ${playersData.length} players and ${decksData.length} decks`);
        }
      } catch (error) {
        console.error('[MatchTracker] ❌ Failed to load data:', error);
      }
    };
    loadData();

    const handlePodSwitch = () => loadData();
    window.addEventListener('podSwitched', handlePodSwitch);
    return () => window.removeEventListener('podSwitched', handlePodSwitch);
  }, [isGuest]);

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
      // Normal mode - go to player assignment
      // Initialize empty player slots
      // Facing across or one way, odd player counts (3, 5) get an extra slot so players can choose their positions
      // 2 players -> create 2 slots (1x2 grid)
      // 3 players -> create 4 slots (2x2 grid)
      // 5 players -> create 6 slots (3x2 grid)
      // Facing outward every slot is a seat
      const totalSlots = seatSlotCount(playerCount, facing);

      const emptyPlayers: PlayerSlot[] = Array.from({ length: totalSlots }, (_, i) => emptySlot(i + 1));

      setMatchState({
        ...matchState,
        playerCount,
        players: emptyPlayers,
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

  const handleMatchSave = async () => {
    if (!matchState.gameState || !matchState.winnerPosition) {
      console.error('Cannot save match: missing game state or winner');
      return;
    }

    try {
      const winner = matchState.players.find(p => p.position === matchState.winnerPosition);
      if (!isRegisteredWithDeck(winner)) {
        toast.error('Winner must be a registered player with a deck (not a guest)');
        return;
      }

      // Guests are filtered out of the request
      const matchRequest = buildMatchRequest(matchState.players, matchState.gameState, winner);

      if (matchRequest.player_deck_pairs.length < 2) {
        toast.error('At least 2 registered players required to save match (guests cannot be saved)');
        return;
      }

      // Add to IndexedDB queue (offline-first approach)
      const queuedMatch = await offlineQueue.addMatch(matchRequest, players, decks);

      if (!queuedMatch) {
        // Duplicate detected
        toast.error('This match was already recorded recently', {
          duration: 4000,
          position: 'top-center',
        });
        return;
      }

      // Show success message based on online status
      toast.success(
        isOnline ? '✅ Match saved! Syncing to server...' : '📴 Match saved offline - will sync when online',
        {
          duration: 3000,
          position: 'top-center',
        }
      );

      // Try to sync immediately if online
      if (isOnline) {
        await offlineQueue.syncMatch(queuedMatch.id, {
          onSuccess: () => {
            console.log('[MatchTracker] Match synced successfully');
            // Toast already shown above - no need for redundant message
          },
          onError: (error) => {
            console.error('[MatchTracker] Failed to sync match:', error);
            toast.error(`Sync failed: ${error.message}. Match saved in queue.`, {
              duration: 4000,
              position: 'top-center',
            });
          },
        });
      }

      // Clear localStorage after queuing (regardless of sync status)
      localStorage.removeItem(STORAGE_KEY);

      // Navigate back to dashboard
      navigate('/');
    } catch (error) {
      console.error('Failed to save match:', error);
      toast.error('Failed to record match. Please try again.');
    }
  };

  const handlePlayAgain = async () => {
    // Save the current match, then return to assignment with same players
    if (!matchState.gameState || !matchState.winnerPosition) {
      console.error('Cannot save match: missing game state or winner');
      return;
    }

    try {
      const winner = matchState.players.find(p => p.position === matchState.winnerPosition);
      if (!isRegisteredWithDeck(winner)) {
        toast.error('Winner must be a registered player with a deck (not a guest)');
        return;
      }

      // Guests are filtered out of the request
      const matchRequest = buildMatchRequest(matchState.players, matchState.gameState, winner);

      if (matchRequest.player_deck_pairs.length < 2) {
        toast.error('At least 2 registered players required to save match (guests cannot be saved)');
        return;
      }

      // Add to IndexedDB queue (offline-first approach)
      const queuedMatch = await offlineQueue.addMatch(matchRequest, players, decks);

      if (!queuedMatch) {
        // Duplicate detected
        toast.error('This match was already recorded recently', {
          duration: 4000,
          position: 'top-center',
        });
        return;
      }

      // Show success message
      toast.success('Match saved! Setting up next game...', {
        duration: 2000,
        position: 'top-center',
      });

      // Try to sync immediately if online (don't block on this)
      if (isOnline) {
        offlineQueue.syncMatch(queuedMatch.id, {
          onSuccess: () => console.log('[MatchTracker] Match synced successfully'),
          onError: (error) => console.error('[MatchTracker] Failed to sync match:', error),
        });
      }

      // Return to assignment screen with same players/positions, on the whole table:
      // the game kept only the seats that were taken, so the open slot of an odd table comes back
      const totalSlots = Math.max(
        seatSlotCount(matchState.playerCount, getFacing(matchState)),
        ...matchState.players.map(p => p.position),
      );
      const tableSlots: PlayerSlot[] = Array.from(
        { length: totalSlots },
        (_, i) => matchState.players.find(p => p.position === i + 1) ?? emptySlot(i + 1),
      );

      // Don't clear localStorage - will be updated by useEffect with new state
      setMatchState({
        ...matchState,
        players: tableSlots,
        currentStep: 'assignment',
        gameState: undefined,
        winnerPosition: undefined,
      });
    } catch (error) {
      console.error('Failed to save match:', error);
      toast.error('Failed to record match. Please try again.');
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
    navigate('/');
  };


  return (
    <div className="fixed top-0 left-0 right-0 bottom-0 min-h-screen max-h-screen bg-gradient-to-br from-[#1a1b1e] to-[#2c2e33] text-white p-0 m-0 overflow-hidden">
      {/* Landscape orientation prompt - only visible in portrait mode */}
      <LandscapePrompt isOrientationLocked={orientationLockStatus === 'locked'} />

      <ExitConfirmModal
        isOpen={showExitModal}
        onCancel={handleExitCancel}
        onConfirm={handleExitConfirm}
      />

      {showResumeModal && (
        <div className="fixed top-0 left-0 right-0 bottom-0 bg-[rgba(0,0,0,0.8)] flex items-center justify-center z-[1000] p-4">
          <div className="bg-[#1a1b1e] border border-[#2c2e33] rounded-[12px] p-6 max-w-[500px] w-full max-h-[90vh] overflow-y-auto">
            <h2 className="text-xl font-semibold m-0 mb-4">Resume Game?</h2>
            <p className="mb-6">You have an active game in progress. Would you like to resume it?</p>
            <div className="flex gap-3 mt-6">
              <button
                className="flex-1 py-3 px-6 bg-[#2c2e33] border border-[#3c3e43] rounded-[8px] text-white text-sm font-semibold cursor-pointer transition-all hover:bg-[#3c3e43]"
                onClick={handleStartNewGame}
              >
                Start New
              </button>
              <button
                className="flex-1 py-3 px-6 bg-gradient-purple border-none rounded-[8px] text-white text-sm font-semibold cursor-pointer transition-all hover:-translate-y-0.5 hover:shadow-[0_4px_12px_rgba(102,126,234,0.4)]"
                onClick={handleResumeGame}
              >
                Resume
              </button>
            </div>
          </div>
        </div>
      )}

      {matchState.currentStep === 'setup' && (
        <GameSetup
          initialPlayerCount={matchState.playerCount}
          initialStartingLife={matchState.startingLife}
          initialFacing={getFacing(matchState)}
          onComplete={handleGameConfig}
          onExit={onExitToHome}
          isQuickPlay={matchState.isQuickPlay}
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
