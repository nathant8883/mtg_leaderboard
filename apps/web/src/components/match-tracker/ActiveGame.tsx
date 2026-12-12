import { useState, useEffect, useRef, useReducer } from 'react';
import { Crown, Sword, Heart, Skull, X, Clock, Dices, Flag, RotateCw } from 'lucide-react';
import {
  diceRollReducer,
  gameReducer,
  getCommanderDamage,
  getKillDisplay,
  getScoopPhrase,
  getTotalSlots,
  getWinnerPosition,
  initialDiceRollState,
  isLethalCommanderDamage,
  rollDie,
  seatFrameDelta,
  tableTurnOrder,
  turnPointer,
  turnTime,
  type ActiveGameState,
  type Facing,
  type GameAction,
  type LayoutType,
  type PlayerSlot,
} from '@podpal/core';
import { getSeatColor } from './smash-select';
import { TurnClockPill } from './TurnClockPill';
import { hubOf, seatPanel, seatTable } from './seatLayout';
import { usePressAndHold } from './usePressAndHold';

interface ActiveGameProps {
  players: PlayerSlot[];
  layout: LayoutType;
  /** Which way the seats face. Across (the default) is the layout the live game has always had */
  facing?: Facing;
  gameState: ActiveGameState;
  onGameComplete: (winnerPosition: number, finalGameState?: ActiveGameState) => void;
  onExit: () => void;
  onUpdateGameState: (gameState: ActiveGameState) => void;
  isQuickPlay?: boolean;
  onReset?: () => void;
  gameMode?: 'commander' | 'limited';
}

function ActiveGame({ players, layout, facing = 'across', gameState, onGameComplete, onExit, onUpdateGameState, isQuickPlay, onReset, gameMode }: ActiveGameProps) {
  // Outward and one way: the table laid out from seatGeometry, each panel turned as one piece.
  // Null when facing across, which keeps its own grid and rotation rules (index.css).
  const table = seatTable(players.length, facing, players.map(p => p.position));

  const [timer, setTimer] = useState(gameState.elapsedSeconds || 0);
  const [menuState, setMenuState] = useState<'closed' | 'spinning' | 'open' | 'closing'>('closed');
  const [commanderDamageMode, setCommanderDamageMode] = useState(false);
  const [trackingPlayerPosition, setTrackingPlayerPosition] = useState<number | null>(null);
  const [showWinnerSelect, setShowWinnerSelect] = useState(false);
  const [quickPlayWinner, setQuickPlayWinner] = useState<PlayerSlot | null>(null);

  // First player selection state
  const [selectingFirstPlayer, setSelectingFirstPlayer] = useState(!gameState.firstPlayerPosition);
  const [firstPlayerPosition, setFirstPlayerPosition] = useState<number | null>(gameState.firstPlayerPosition ?? null);

  // Dice roll state for first player selection
  const [diceRoll, dispatchDice] = useReducer(diceRollReducer, initialDiceRollState);
  const diceRollPhase = diceRoll.phase;
  const diceStates = diceRoll.dice;
  const rollIntervalRef = useRef<number | null>(null);

  // Press-and-hold input for the +/- buttons (multi-touch safe, un-stickable).
  const pressControls = usePressAndHold();

  // Track shake animation for commander damage
  const [isShaking, setIsShaking] = useState(false);

  // Life change delta tracking for visual feedback
  const [lifeChangeDeltaMap, setLifeChangeDeltaMap] = useState<Record<number, number>>({});
  const lifeChangeDeltaTimeouts = useRef<Record<number, ReturnType<typeof setTimeout>>>({});

  // Commander damage delta tracking for visual feedback
  const [commanderDamageDeltaMap, setCommanderDamageDeltaMap] = useState<Record<number, number>>({});
  const commanderDamageDeltaTimeouts = useRef<Record<number, ReturnType<typeof setTimeout>>>({});

  // Gesture state tracker for intent-based detection
  const gestureState = useRef<{
    startX: number;
    startY: number;
    currentX: number;
    currentY: number;
    startTime: number;
    isIntentDetermined: boolean;
    intent: 'swipe' | 'tap' | null;
    playerPosition: number | null;
  }>({
    startX: 0,
    startY: 0,
    currentX: 0,
    currentY: 0,
    startTime: 0,
    isIntentDetermined: false,
    intent: null,
    playerPosition: null,
  });

  // Keep a ref to the latest gameState to avoid closure issues
  const gameStateRef = useRef(gameState);
  useEffect(() => {
    gameStateRef.current = gameState;
  }, [gameState]);

  // Apply a game action to the latest state and report it upward.
  // No-op transitions (e.g. reviving a force-eliminated player) aren't reported.
  const dispatchGame = (action: GameAction): ActiveGameState => {
    const currentState = gameStateRef.current;
    const updatedState = gameReducer(currentState, action);
    if (updatedState !== currentState) {
      onUpdateGameState(updatedState);
    }
    return updatedState;
  };

  // Random d20 faces for the given positions
  const rollFaces = (positions: number[]): Record<number, number> => {
    const values: Record<number, number> = {};
    positions.forEach(pos => {
      values[pos] = rollDie(Math.random());
    });
    return values;
  };

  // Timer logic - just for display, don't update gameState on every tick
  useEffect(() => {
    const interval = setInterval(() => {
      setTimer((prev) => prev + 1);
    }, 1000);

    return () => clearInterval(interval);
  }, []);


  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  // Turn timers: a chess clock, counting up. Tap the centre to pass the turn, hold it for the menu.
  const turnClock = gameState.turnClock;
  const turnsOn = !!turnClock?.on && turnClock.active != null;
  const toggleTurns = () => {
    const now = Date.now();
    if (gameStateRef.current.turnClock?.on) dispatchGame({ type: 'turnTimersOff', now });
    else dispatchGame({ type: 'turnTimersOn', order: tableTurnOrder(players.length, facing, players.map(p => p.position)), now });
  };
  const [hubHolding, setHubHolding] = useState(false);
  const hubHoldTimer = useRef<number | null>(null);
  const hubHeld = useRef(false);
  const stopHubHold = () => {
    if (hubHoldTimer.current != null) window.clearTimeout(hubHoldTimer.current);
    hubHoldTimer.current = null;
    setHubHolding(false);
  };

  // Handle menu button click with spin animation
  const handleMenuButtonClick = () => {
    if (commanderDamageMode) {
      exitCommanderDamageMode();
    } else if (menuState === 'closed') {
      setMenuState('spinning');
      // After spin animation completes, open menu
      setTimeout(() => setMenuState('open'), 350);
    } else if (menuState === 'open') {
      setMenuState('closing');
      // After closing animation completes, set to closed
      setTimeout(() => setMenuState('closed'), 250);
    }
  };

  // Helper to close menu (used by pills and backdrop)
  const closeMenu = () => {
    setMenuState('closing');
    setTimeout(() => setMenuState('closed'), 250);
  };

  // Handle first player selection
  const handleSelectFirstPlayer = (position: number) => {
    setFirstPlayerPosition(position);
    setSelectingFirstPlayer(false);
    dispatchDice({ type: 'reset' });

    // Update game state with first player position
    dispatchGame({ type: 'setFirstPlayer', position });
  };

  // Dice roll functions for first player selection
  const startRolling = (positionsToRoll?: number[]) => {
    const positions = positionsToRoll || players.map(p => p.position);

    rollIntervalRef.current = window.setInterval(() => {
      dispatchDice({ type: 'tick', values: rollFaces(positions) });
    }, 50);
  };

  const handleStartRoll = () => {
    if (diceRollPhase !== 'idle') return;

    // Initialize dice states for all players
    dispatchDice({ type: 'start', values: rollFaces(players.map(p => p.position)) });

    startRolling();

    // After 1.5s, start stopping dice sequentially
    setTimeout(() => {
      stopDiceSequentially();
    }, 1500);
  };

  const stopDiceSequentially = (positionsToStop?: number[]) => {
    if (rollIntervalRef.current) {
      clearInterval(rollIntervalRef.current);
      rollIntervalRef.current = null;
    }

    dispatchDice({ type: 'beginStopping' });

    const positions = positionsToStop || players.map(p => p.position);
    // Shuffle for random stop order
    const shuffledPositions = [...positions].sort(() => Math.random() - 0.5);

    shuffledPositions.forEach((position, index) => {
      setTimeout(() => {
        dispatchDice({ type: 'stopDie', position, value: rollDie(Math.random()) });

        // After last die stops, determine winner
        if (index === shuffledPositions.length - 1) {
          setTimeout(() => {
            dispatchDice({ type: 'reveal', positions });
          }, 300);
        }
      }, index * 200);
    });
  };

  const handleTiebreakerRoll = (tiedPositions: number[]) => {
    // Reset only tied dice
    dispatchDice({ type: 'startTiebreaker', positions: tiedPositions, values: rollFaces(tiedPositions) });
    startRolling(tiedPositions);

    // Shorter roll time for tiebreaker
    setTimeout(() => {
      stopDiceSequentially(tiedPositions);
    }, 1200);
  };

  // Once the dice are revealed: celebrate then select the winner, or re-roll the ties
  useEffect(() => {
    const outcome = diceRoll.outcome;
    if (!outcome) return;
    if (outcome.type === 'winner') {
      setTimeout(() => {
        handleSelectFirstPlayer(outcome.position);
      }, 1500);
    } else {
      setTimeout(() => {
        handleTiebreakerRoll(outcome.positions);
      }, 1000);
    }
    // Fires once per reveal; the handlers only read refs and stable props
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [diceRoll.outcome]);

  // Cleanup dice roll interval on unmount
  useEffect(() => {
    return () => {
      if (rollIntervalRef.current) {
        clearInterval(rollIntervalRef.current);
      }
    };
  }, []);

  // Re-roll for first player (accessible from menu)
  const handleRerollFirstPlayer = () => {
    // Reset first player state and enter selection mode
    setFirstPlayerPosition(null);
    setSelectingFirstPlayer(true);
    dispatchDice({ type: 'reset' });

    // Clear from game state
    dispatchGame({ type: 'clearFirstPlayer' });

    // Start rolling immediately
    setTimeout(() => {
      handleStartRoll();
    }, 100);
  };

  // Helper function to check if match should complete
  // Match ends when only 1 player remains AND all eliminations have been confirmed (killer selected)
  const checkMatchCompletion = (state: ActiveGameState) => {
    const winnerPosition = getWinnerPosition(state);
    if (winnerPosition !== null) {
      const winner = players.find(p => p.position === winnerPosition);

      if (isQuickPlay && winner) {
        setQuickPlayWinner(winner);
      } else {
        // The turn clocks stop when the game does
        const finalState = gameReducer(gameReducer(state, { type: 'setElapsedSeconds', seconds: timer }), { type: 'turnTimersOff', now: Date.now() });
        onGameComplete(winnerPosition, finalState);
      }
    }
  };

  const handleLifeChange = (position: number, delta: number) => {
    const updatedState = dispatchGame({ type: 'lifeChange', position, delta, now: Date.now() });

    // Update delta tracking for visual feedback
    setLifeChangeDeltaMap((prev) => ({
      ...prev,
      [position]: (prev[position] || 0) + delta,
    }));

    // Clear existing timeout for this player
    if (lifeChangeDeltaTimeouts.current[position]) {
      clearTimeout(lifeChangeDeltaTimeouts.current[position]);
    }

    // Set new timeout to clear delta after 1 second
    lifeChangeDeltaTimeouts.current[position] = setTimeout(() => {
      setLifeChangeDeltaMap((prev) => {
        const newMap = { ...prev };
        delete newMap[position];
        return newMap;
      });
      delete lifeChangeDeltaTimeouts.current[position];
    }, 1000);

    // Check if match should complete (only 1 remaining AND all eliminations confirmed)
    checkMatchCompletion(updatedState);
  };

  // Reset deltas when switching between life/commander damage modes
  useEffect(() => {
    // Clear all life change deltas
    setLifeChangeDeltaMap({});
    Object.values(lifeChangeDeltaTimeouts.current).forEach(clearTimeout);
    lifeChangeDeltaTimeouts.current = {};

    // Clear all commander damage deltas
    setCommanderDamageDeltaMap({});
    Object.values(commanderDamageDeltaTimeouts.current).forEach(clearTimeout);
    commanderDamageDeltaTimeouts.current = {};
  }, [commanderDamageMode]);

  // Clean up all delta timeouts on unmount
  useEffect(() => {
    return () => {
      Object.values(lifeChangeDeltaTimeouts.current).forEach(clearTimeout);
      Object.values(commanderDamageDeltaTimeouts.current).forEach(clearTimeout);
    };
  }, []);

  // Handle commander damage increment/decrement
  const handleCommanderDamageChange = (fromOpponentPosition: number, delta: number) => {
    if (trackingPlayerPosition === null) return;

    // Trigger shake animation
    setIsShaking(true);
    setTimeout(() => setIsShaking(false), 300); // Match animation duration

    // Read from ref to get the latest state
    const currentDamage = getCommanderDamage(gameStateRef.current, trackingPlayerPosition, fromOpponentPosition);
    const updatedState = dispatchGame({
      type: 'commanderDamageChange',
      position: trackingPlayerPosition,
      fromPosition: fromOpponentPosition,
      delta,
      now: Date.now(),
    });
    const newDamage = getCommanderDamage(updatedState, trackingPlayerPosition, fromOpponentPosition);

    // Update delta tracking for visual feedback (track delta from opponent's perspective)
    // Only accumulate the delta if the damage actually changed
    const actualDelta = newDamage - currentDamage;
    if (actualDelta !== 0) {
      setCommanderDamageDeltaMap((prev) => ({
        ...prev,
        [fromOpponentPosition]: (prev[fromOpponentPosition] || 0) + actualDelta,
      }));

      // Clear existing timeout for this opponent
      if (commanderDamageDeltaTimeouts.current[fromOpponentPosition]) {
        clearTimeout(commanderDamageDeltaTimeouts.current[fromOpponentPosition]);
      }

      // Set new timeout to clear delta after 1 second
      commanderDamageDeltaTimeouts.current[fromOpponentPosition] = setTimeout(() => {
        setCommanderDamageDeltaMap((prev) => {
          const newMap = { ...prev };
          delete newMap[fromOpponentPosition];
          return newMap;
        });
        delete commanderDamageDeltaTimeouts.current[fromOpponentPosition];
      }, 1000);
    }

    // Check if match should complete (only 1 remaining AND all eliminations confirmed)
    checkMatchCompletion(updatedState);
  };

  // Exit commander damage mode
  const exitCommanderDamageMode = () => {
    setCommanderDamageMode(false);
    setTrackingPlayerPosition(null);
  };

  // Revive a player
  // (no-op if force eliminated)
  const handleRevive = (position: number) => {
    dispatchGame({ type: 'revive', position });
  };

  // Handle selecting who killed an eliminated player
  const handleSelectKiller = (eliminatedPosition: number, killerPlayerId: string) => {
    const updatedState = dispatchGame({ type: 'selectKiller', position: eliminatedPosition, killerPlayerId });

    // Check if match should complete (this may be the final elimination being confirmed)
    checkMatchCompletion(updatedState);
  };

  // Handle when a player scoops (concedes)
  const handleSelectScoop = (position: number) => {
    const updatedState = dispatchGame({ type: 'selectScoop', position });

    // Check if match should complete (this may be the final elimination being confirmed)
    checkMatchCompletion(updatedState);
  };

  // Force eliminate a player (with confirmation)
  const [confirmEliminatePosition, setConfirmEliminatePosition] = useState<number | null>(null);

  const handleForceEliminate = (position: number) => {
    const updatedState = dispatchGame({ type: 'forceEliminate', position, now: Date.now() });
    setConfirmEliminatePosition(null); // Close confirmation modal

    // Check if match should complete (only 1 remaining AND all eliminations confirmed)
    checkMatchCompletion(updatedState);
  };

  // Swipe gesture handlers - Enter commander damage mode with velocity-based intent detection
  const handleTouchStart = (e: React.TouchEvent, player: PlayerSlot) => {
    if (gameState.playerStates[player.position].eliminated) return;

    // Only track first touch point
    const touch = e.touches[0];
    gestureState.current = {
      startX: touch.clientX,
      startY: touch.clientY,
      currentX: touch.clientX,
      currentY: touch.clientY,
      startTime: Date.now(),
      isIntentDetermined: false,
      intent: null,
      playerPosition: player.position,
    };
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    const gesture = gestureState.current;

    // If intent already determined or no active gesture, skip
    if (gesture.isIntentDetermined || gesture.playerPosition === null) return;

    // Only track first touch point
    const touch = e.touches[0];
    gesture.currentX = touch.clientX;
    gesture.currentY = touch.clientY;

    // The swipe is the player's own left and right: a seat facing a short side swipes up and down the screen
    const turn = table?.seatOf(gesture.playerPosition)?.rotation ?? 0;
    const { x: deltaX, y: deltaY } = seatFrameDelta(
      gesture.currentX - gesture.startX,
      gesture.currentY - gesture.startY,
      turn,
    );
    const totalMovement = Math.sqrt(deltaX * deltaX + deltaY * deltaY);

    // Direction locking: Determine intent early at 5-10px of movement
    if (totalMovement > 8) {
      const isHorizontal = Math.abs(deltaX) > Math.abs(deltaY) * 1.5;

      if (isHorizontal) {
        // Calculate velocity (px/ms)
        const elapsed = Date.now() - gesture.startTime;
        const velocity = totalMovement / elapsed;

        // Intent detection: Check if velocity indicates a swipe (0.3-0.5 px/ms)
        if (velocity > 0.3) {
          gesture.intent = 'swipe';
          gesture.isIntentDetermined = true;

          // Swipe wins the gesture: cancel any in-progress button press so it
          // doesn't also register a tap or keep its hold-repeat running.
          pressControls.cancelAll();
        }
      }
    }
  };

  const handleTouchEnd = (e: React.TouchEvent, player: PlayerSlot) => {
    const gesture = gestureState.current;

    if (gameState.playerStates[player.position].eliminated || gesture.playerPosition === null) {
      // Reset gesture state
      gesture.intent = null;
      gesture.isIntentDetermined = false;
      gesture.playerPosition = null;
      return;
    }

    const touch = e.changedTouches[0];
    const deltaX = touch.clientX - gesture.startX;
    const deltaY = touch.clientY - gesture.startY;
    const totalDistance = Math.sqrt(deltaX * deltaX + deltaY * deltaY);

    // Swipe completion: Check if intent is swipe AND distance exceeds completion threshold (60px)
    // Don't enter commander damage mode in limited mode
    if (gesture.intent === 'swipe' && totalDistance > 60 && gameMode !== 'limited') {
      // Enter commander damage mode from this player's perspective
      setCommanderDamageMode(true);
      setTrackingPlayerPosition(player.position);
    }
    // Hysteresis: If no intent determined and minimal movement, allow button tap to proceed
    // (button handlers will check gesture intent separately)

    // Reset gesture state
    gesture.intent = null;
    gesture.isIntentDetermined = false;
    gesture.playerPosition = null;
  };

  const playerCount = players.length;

  // Create a map of position -> player for easy lookup
  const playersByPosition = new Map(players.map(p => [p.position, p]));

  // Calculate badge position classes to avoid center hexagon overlap
  // Badges are positioned on outer edges based on grid layout
  const getBadgePositionClasses = (position: number): string => {
    // For 2 player games (1x2 grid - 1 column, 2 rows)
    if (playerCount === 2) {
      // Position 1 is top (rotated 180°), position 2 is bottom
      if (position === 1) return 'top-2 right-2'; // top card (rotated)
      if (position === 2) return 'top-2 left-2'; // bottom card
    }
    // For 3-4 player games (2x2 grid)
    else if (playerCount <= 4) {
      // Top row (positions 1-2): cards rotated 180°, badge at rotate(0) via CSS
      // Since badge doesn't rotate, we use top/right for visual top-left corner
      // Bottom row (positions 3-4): cards not rotated, normal positioning
      if (position === 1) return 'top-2 right-2'; // top-left card (visual top-left = top-right in rotated card space)
      if (position === 2) return 'top-2 left-2'; // top-right card (visual top-right = top-left in rotated card space)
      if (position === 3) return 'top-2 left-2'; // bottom-left card
      if (position === 4) return 'top-2 right-2'; // bottom-right card
    }
    // For 5-6 player games (3x2 grid)
    else {
      // Top row (positions 1-3): cards rotated 180°, badge doesn't rotate
      // Bottom row (positions 4-6): cards not rotated
      if (position === 1) return 'top-2 right-2'; // top-left card
      if (position === 2) return 'top-2 right-2'; // top-center card (right side for visual left)
      if (position === 3) return 'top-2 left-2'; // top-right card
      if (position === 4) return 'top-2 left-2'; // bottom-left card
      if (position === 5) return 'top-2 right-2'; // bottom-center card
      if (position === 6) return 'top-2 right-2'; // bottom-right card
    }
    // Fallback for any unexpected position
    return 'top-2 right-2';
  };

  // Determine total grid slots based on player count (to match PlayerAssignment layout)
  // 2 players use 2 slots (1x2), 3 players use 4 slots (2x2), 5 players use 6 slots (3x2), others use exact count
  // Across: where the who-took-them-out card (fitted to its panel in index.css) puts its revive
  // button. With three or four players the centre menu has that corner in seats 2 and 3.
  const reviveCorner = (position: number): string =>
    (playerCount === 3 || playerCount === 4) && (position === 2 || position === 3) ? 'top-2 left-2' : 'top-2 right-2';

  const totalSlots = getTotalSlots(playerCount);
  const allSlots = table ? table.positions : Array.from({ length: totalSlots }, (_, i) => i + 1);

  // The centre button passes the turn while the turn timers run, the menu is shut and nothing else has it
  const hubPasses = turnsOn && !commanderDamageMode && !selectingFirstPlayer && menuState === 'closed';
  const activeColor = getSeatColor(turnClock?.active ?? 1);
  const pointer = turnsOn
    ? turnPointer(playerCount, facing, players.map(p => p.position), turnClock!.active!, window.innerWidth, window.innerHeight)
    : 0;
  const clockNow = Date.now();

  return (
    <div className="live-game min-h-screen flex flex-col">
      {/* Menu Backdrop */}
      {(menuState === 'open' || menuState === 'closing') && (
        <div
          className="radial-menu-backdrop"
          onClick={closeMenu}
        />
      )}

      {/* Radial Pill Menu */}
      <div className={`radial-menu ${menuState === 'open' ? 'open' : ''} ${menuState === 'closing' ? 'closing' : ''}`}>
        {/* Timer - Top */}
        <button type="button" className={`radial-pill timer-pill${turnClock?.on ? ' turns-on' : ''}`} onClick={toggleTurns} aria-pressed={!!turnClock?.on}>
          <Clock className="timer-icon" />
          <span className="timer-value">{formatTime(timer)}</span>
          <span className="turns-sep" />
          <span>Turns</span>
          <span className="turns-switch" />
        </button>

        {/* End Game - Bottom Left */}
        <button
          className="radial-pill"
          onClick={() => {
            closeMenu();
            setShowWinnerSelect(true);
          }}
        >
          End game
        </button>

        {/* Exit Game - Bottom Right */}
        <button
          className="radial-pill"
          onClick={() => {
            closeMenu();
            onExit();
          }}
        >
          Exit game
        </button>

        {/* Re-roll First Player - Bottom-right */}
        <button
          className="radial-pill reroll-pill"
          onClick={() => {
            closeMenu();
            handleRerollFirstPlayer();
          }}
        >
          <Dices className="w-4 h-4 inline-block mr-1" />
          Re-roll
        </button>
      </div>

      {/* Floating Center Button - Roll/Logo/X or Exit Commander Damage Mode */}
      <div className="floating-menu-btn-wrapper">
        <button
          className={`floating-menu-btn ${selectingFirstPlayer && diceRollPhase === 'idle' ? 'roll-mode' : ''} ${commanderDamageMode ? 'commander-mode-exit' : ''} ${menuState === 'spinning' ? 'spinning' : ''} ${menuState === 'open' || menuState === 'closing' ? 'menu-open' : ''}${hubPasses ? ' turn-mode' : ''}${hubHolding ? ' turn-holding' : ''}`}
          style={hubPasses ? ({ '--turn-ring': `radial-gradient(circle at top left, ${activeColor.primary} 0%, ${activeColor.mid} 50%, ${activeColor.dark} 100%)` } as React.CSSProperties) : undefined}
          onPointerDown={() => {
            if (!hubPasses) return;
            hubHeld.current = false;
            setHubHolding(true);
            hubHoldTimer.current = window.setTimeout(() => {
              hubHeld.current = true;
              stopHubHold();
              handleMenuButtonClick();
            }, 500);
          }}
          onPointerUp={stopHubHold}
          onPointerLeave={stopHubHold}
          onPointerCancel={stopHubHold}
          onContextMenu={(e) => hubPasses && e.preventDefault()}
          onClick={() => {
            if (hubHeld.current) {
              hubHeld.current = false;
              return;
            }
            if (selectingFirstPlayer && diceRollPhase === 'idle') {
              handleStartRoll();
            } else if (hubPasses) {
              dispatchGame({ type: 'passTurn', now: Date.now() });
            } else {
              handleMenuButtonClick();
            }
          }}
          disabled={selectingFirstPlayer && diceRollPhase !== 'idle'}
        >
          {hubPasses ? (
            <>
              <span className="turn-core">
                <RotateCw />
              </span>
              <span className="turn-wedge" style={{ transform: `rotate(${pointer}deg)` }}>
                <i />
              </span>
              {hubHolding && (
                <svg className="turn-hold" viewBox="0 0 88 88" aria-hidden="true">
                  <circle cx="44" cy="44" r="41" />
                  <circle cx="44" cy="44" r="41" />
                </svg>
              )}
            </>
          ) : selectingFirstPlayer && diceRollPhase === 'idle' ? (
            <Dices className="w-8 h-8" />
          ) : commanderDamageMode ? (
            <Sword className="w-8 h-8" />
          ) : (
            <>
              <img src="/logo.png" alt="" className="menu-logo" />
              <X className="w-8 h-8 menu-close-icon" />
            </>
          )}
        </button>
      </div>

      {/* Player Cards in Game Layout */}
      <div
        className={table ? table.className : `players-grid layout-${layout} players-${playerCount}`}
        style={table?.style}
      >
        {allSlots.map((slotPosition) => {
          const player = playersByPosition.get(slotPosition);

          // If no player in this slot, render an empty/invisible placeholder
          if (!player) {
            return <div key={slotPosition} className="player-card invisible" />;
          }

          // Render the actual player card
          const playerState = gameState.playerStates[player.position];
          const isTrackingPlayer = commanderDamageMode && player.position === trackingPlayerPosition;
          const commanderDamage = commanderDamageMode && trackingPlayerPosition !== null
            ? getCommanderDamage(gameState, trackingPlayerPosition, player.position)
            : 0;
          const isLethalDamage = isLethalCommanderDamage(commanderDamage);

          // Outward and one way: where this panel sits, how it is turned, and where the centre menu meets it
          const seat = table?.seatOf(player.position);
          const panel = table && seat ? seatPanel(table, seat) : null;
          const hub = table && seat ? hubOf(table, seat) : null;
          const hubOnFarEdge = hub?.y === 'top' ? hub.x : null;
          // With the centre menu on a far corner, the revive button has the corner the first-player
          // marker sits in: the marker stays out of its way while the question is up
          // Across, the revive button sits in a corner beside the title: the marker gives way the same
          // in the seats where that is its corner too
          const sharesReviveCorner = panel !== null
            ? hubOnFarEdge === 'left' || hubOnFarEdge === 'right'
            : getBadgePositionClasses(player.position) === reviveCorner(player.position);
          const markerGivesWay = sharesReviveCorner
            && playerState.eliminated && !playerState.eliminationConfirmed && !playerState.forceEliminated;

          return (
            <div
              key={player.position}
              className={`player-card player-slot ${playerState.eliminated ? 'eliminated' : ''} ${playerState.eliminated && playerState.eliminationConfirmed ? 'elimination-confirmed' : ''} ${commanderDamageMode ? 'commander-damage-mode' : ''} ${isTrackingPlayer ? 'tracking-player' : ''} ${selectingFirstPlayer && diceRollPhase === 'idle' ? 'cursor-pointer' : ''}${panel ? ` ${panel.className}` : ''}${turnsOn ? (turnClock!.active === player.position ? ' turn-on' : ' turn-dim') : ''}`}
              style={panel?.style}
              onTouchStart={(e) => !commanderDamageMode && !selectingFirstPlayer && handleTouchStart(e, player)}
              onTouchMove={(e) => !commanderDamageMode && !selectingFirstPlayer && handleTouchMove(e)}
              onTouchEnd={(e) => !commanderDamageMode && !selectingFirstPlayer && handleTouchEnd(e, player)}
              onClick={() => selectingFirstPlayer && diceRollPhase === 'idle' && handleSelectFirstPlayer(player.position)}
            >
              {playerState.eliminated && (
                <div className="eliminated-overlay">
                  {!playerState.eliminationConfirmed ? (
                    // Phase 1: Selection card (NOT greyed out)
                    <div className="elimination-selection-card">
                      {/* Revive button in corner */}
                      {!playerState.forceEliminated && (
                        <button
                          className="revive-btn-corner"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRevive(player.position);
                          }}
                          title="Revive player"
                        >
                          <Heart />
                        </button>
                      )}

                      <div className="elimination-title">ELIMINATED</div>
                      <div className="elimination-prompt">Who took them out?</div>

                      <div className="killer-selection-grid">
                        {/* Buttons for each remaining non-eliminated player */}
                        {players
                          .filter(p => p.position !== player.position && !gameState.playerStates[p.position].eliminated && p.playerId)
                          .map(p => {
                            const seatColor = getSeatColor(p.position);
                            return (
                              <button
                                key={p.position}
                                className="killer-btn-with-color"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (p.playerId) handleSelectKiller(player.position, p.playerId);
                                }}
                              >
                                <div
                                  className="killer-color-square"
                                  style={{ backgroundColor: seatColor.primary }}
                                />
                                {/* A name that can be cut short, so the answers always fit their panel */}
                                <span className="killer-name">{p.playerName}</span>
                              </button>
                            );
                          })}
                        {/* Scoop button */}
                        <button
                          className="killer-btn-with-color scoop-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleSelectScoop(player.position);
                          }}
                        >
                          <Flag className="w-5 h-5" />
                        </button>
                      </div>
                    </div>
                  ) : playerState.eliminationType === 'scoop' ? (
                    // Phase 2B: Scooped card (no revive button - selection is final)
                    <div className="scoop-card">
                      <div className="scoop-icon">
                        <Flag />
                      </div>
                      <div className="scoop-title">SCOOPED</div>
                      <div className="scoop-phrase">
                        {getScoopPhrase(player.position)}
                      </div>
                    </div>
                  ) : (
                    // Phase 2A: Killed confirmation (no revive button - selection is final)
                    <div className="elimination-confirmed-card">
                      <div className="elimination-title">ELIMINATED</div>
                      <div className="elimination-info">{getKillDisplay(players, playerState.eliminatedByPlayerId, player.position)}</div>
                    </div>
                  )}
                </div>
              )}

              {/* Turn timers: whose turn it is and each player's clock, on their own edge */}
              {turnsOn && (
                <div className="turn-frame">
                  {!isTrackingPlayer && !(playerState.eliminated && !playerState.eliminationConfirmed) && (
                    <TurnClockPill
                      time={turnTime(turnClock!, player.position, clockNow)}
                      out={playerState.eliminated}
                      onHand={turnClock!.active === player.position || playerState.eliminated ? undefined : () => dispatchGame({ type: 'handTurn', position: player.position, now: Date.now() })}
                    />
                  )}
                </div>
              )}

              {/* First Player Badge - Crown icon positioned on outer edge */}
              {firstPlayerPosition === player.position && !selectingFirstPlayer && !markerGivesWay && (
                <div className={`crown-badge absolute ${
                  panel
                    // The far corner the centre menu is not in
                    ? (hubOnFarEdge === 'left' ? 'top-2 right-2' : 'top-2 left-2')
                    : getBadgePositionClasses(player.position)
                } z-[10] w-7 h-7 rounded-full bg-black/70 flex items-center justify-center`}>
                  <Crown className="w-4 h-4 text-yellow-400" />
                </div>
              )}

              <div className={`absolute z-[2] flex flex-col vertical-stack ${
                panel
                  // Placed by .seat-name (index.css): out to the side when the centre menu sits on the middle of the far edge
                  ? `seat-name${hubOnFarEdge === 'center' ? ' seat-name-side' : ''}`
                  : `top-3 ${
                    playerCount === 2
                      ? (player.position === 1 ? 'left-4 right-auto text-left' : 'right-4 left-auto text-right')
                      : 'left-20 right-20 text-center'
                  }`
              }`}>
                <div
                  className="text-lg font-bold text-shadow-[0_2px_4px_rgba(0,0,0,0.3)]"
                  onClick={() => {
                    if (!commanderDamageMode && !playerState.eliminated && gameMode !== 'limited') {
                      setCommanderDamageMode(true);
                      setTrackingPlayerPosition(player.position);
                    }
                  }}
                  style={{ cursor: !commanderDamageMode && !playerState.eliminated && gameMode !== 'limited' ? 'pointer' : 'default' }}
                >
                  {player.playerName}
                </div>
                <div className="text-xs opacity-90 text-shadow-[0_1px_2px_rgba(0,0,0,0.3)]">{player.deckName}</div>
                {player.borrowedFromPlayerName && (
                  <span className="text-[9px] text-amber-400/70 font-medium">
                    Borrowed
                  </span>
                )}
              </div>

              {/* First Player Selection Mode - Show selection overlay or dice block */}
              {selectingFirstPlayer && (
                <>
                  <div className="absolute inset-0 bg-black/50 z-[5]" />
                  {diceRollPhase === 'idle' ? (
                    // Show tap to choose text when waiting for roll
                    <div className="absolute top-1/2 left-0 right-0 z-[6] -translate-y-1/2 text-center pointer-events-none flex flex-col vertical-stack">
                      <div className="text-lg font-bold text-white mb-1">Tap or roll to choose</div>
                      <div className="text-base font-semibold text-white">first player</div>
                    </div>
                  ) : diceStates[player.position] ? (
                    // Show dice block when rolling
                    <div
                      className={`dice-block ${
                        diceStates[player.position].isWinner ? 'winner' :
                        diceStates[player.position].isTied ? 'tied' :
                        diceStates[player.position].isStopped ? 'stopped' :
                        'rolling'
                      }`}
                    >
                      <span className="dice-number">
                        {diceStates[player.position].currentValue}
                      </span>
                    </div>
                  ) : null}
                </>
              )}

              {/* Normal Life Tracking Mode */}
              {!commanderDamageMode && !selectingFirstPlayer && (
                <>
                  {/* Life buttons on sides */}
                  <button
                    className={`life-btn-side life-btn-left ${pressControls.isActive(`${player.position}:minus`) ? 'active' : ''}`}
                    {...pressControls.getPointerHandlers(`${player.position}:minus`, {
                      onStep: (isHold) => handleLifeChange(player.position, isHold ? -10 : -1),
                    })}
                    disabled={playerState.eliminated}
                  >
                    {lifeChangeDeltaMap[player.position] < 0 ? lifeChangeDeltaMap[player.position] : '−'}
                  </button>

                  <button
                    className={`life-btn-side life-btn-right ${pressControls.isActive(`${player.position}:plus`) ? 'active' : ''}`}
                    {...pressControls.getPointerHandlers(`${player.position}:plus`, {
                      onStep: (isHold) => handleLifeChange(player.position, isHold ? 10 : 1),
                    })}
                    disabled={playerState.eliminated}
                  >
                    {lifeChangeDeltaMap[player.position] > 0 ? `+${lifeChangeDeltaMap[player.position]}` : '+'}
                  </button>

                  <div className="absolute inset-0 flex flex-col items-center justify-center px-20">
                    <div className="life-total">
                      {playerState.life}
                    </div>
                  </div>
                </>
              )}

              {/* Commander Damage Tracking Mode */}
              {commanderDamageMode && (
                <>
                  {isTrackingPlayer ? (
                    // This is the tracking player's card - show indicator with shake animation (swipe auto-plays via CSS)
                    <div className="commander-damage-indicator">
                      <div className={`commander-indicator-content vertical-stack ${isShaking ? 'shake' : ''}`}>
                        <div
                          className="commander-indicator-title"
                          onClick={exitCommanderDamageMode}
                          style={{ cursor: 'pointer' }}
                        >
                          COMMANDER
                        </div>
                        <div
                          className="commander-indicator-title"
                          onClick={exitCommanderDamageMode}
                          style={{ cursor: 'pointer' }}
                        >
                          DAMAGE
                        </div>
                        <div className="commander-indicator-subtitle">YOU'VE RECEIVED</div>
                        <div
                          className="commander-indicator-return"
                          onClick={exitCommanderDamageMode}
                          style={{ cursor: 'pointer' }}
                        >
                          RETURN TO GAME
                        </div>
                      </div>
                      {/* Force eliminate button - positioned like revive button */}
                      <button
                        className="revive-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          setConfirmEliminatePosition(player.position);
                        }}
                        title="Force eliminate player"
                        style={{ background: 'rgba(239, 68, 68, 0.9)', borderColor: '#ef4444' }}
                      >
                        <Skull className="w-5 h-5" strokeWidth={2} absoluteStrokeWidth />
                      </button>
                    </div>
                  ) : (
                    // This is an opponent's card - show damage tracking with same layout as life
                    <>
                      {/* Commander damage buttons on sides */}
                      <button
                        className={`life-btn-side life-btn-left ${pressControls.isActive(`${player.position}:minus`) ? 'active' : ''}`}
                        {...pressControls.getPointerHandlers(`${player.position}:minus`, {
                          onStep: (isHold) => handleCommanderDamageChange(player.position, isHold ? -5 : -1),
                          holdDelay: 1000,
                          repeatInterval: 1000,
                        })}
                      >
                        {commanderDamageDeltaMap[player.position] < 0 ? commanderDamageDeltaMap[player.position] : '−'}
                      </button>

                      <button
                        className={`life-btn-side life-btn-right ${pressControls.isActive(`${player.position}:plus`) ? 'active' : ''}`}
                        {...pressControls.getPointerHandlers(`${player.position}:plus`, {
                          onStep: (isHold) => handleCommanderDamageChange(player.position, isHold ? 5 : 1),
                          holdDelay: 1000,
                          repeatInterval: 1000,
                        })}
                      >
                        {commanderDamageDeltaMap[player.position] > 0 ? `+${commanderDamageDeltaMap[player.position]}` : '+'}
                      </button>

                      <div className="absolute inset-0 flex flex-col items-center justify-center px-20">
                        <div
                          className={`life-total ${isLethalDamage ? 'lethal-damage' : ''}`}
                          onClick={() => {
                            // TODO: Add modal for direct commander damage input
                          }}
                        >
                          {commanderDamage}
                        </div>
                      </div>
                    </>
                  )}
                </>
              )}
            </div>
          );
        })}
      </div>

      {/* Winner Selection Modal */}
      {showWinnerSelect && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-[1000] p-4" onClick={() => setShowWinnerSelect(false)}>
          <div className="bg-[#1a1b1e] border border-[#2c2e33] rounded-[12px] p-4 max-w-[600px] w-full max-h-[90vh] overflow-hidden flex flex-col" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-lg font-semibold mb-3 text-center">Select winner</h2>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(120px,1fr))] gap-2 mb-3 overflow-y-auto flex-1 min-h-0">
              {players.map((player) => {
                const playerState = gameState.playerStates[player.position];
                return (
                  <button
                    key={player.position}
                    className="relative flex flex-col items-center gap-1.5 p-3 px-2 bg-[#2c2e33] border-2 border-[#3c3e43] rounded-[10px] text-white cursor-pointer transition-all duration-200 min-h-0 hover:bg-[#3c3e43] hover:border-[#667eea] hover:-translate-y-0.5 active:translate-y-0"
                    onClick={() => {
                      setShowWinnerSelect(false);
                      // In quick play mode, show winner modal then auto-reset
                      if (isQuickPlay) {
                        setQuickPlayWinner(player);
                      } else {
                        // Normal mode: save match and go to winner screen
                        const finalState = gameReducer(gameReducer(gameState, { type: 'setElapsedSeconds', seconds: timer }), { type: 'turnTimersOff', now: Date.now() });
                        onGameComplete(player.position, finalState);
                      }
                    }}
                    style={{
                      opacity: playerState.eliminated ? 0.6 : 1,
                    }}
                  >
                    <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#667eea] to-[#764ba2] flex items-center justify-center text-sm font-semibold">
                      {player.playerName.charAt(0).toUpperCase()}
                    </div>
                    <div className="text-center w-full">
                      <div className="text-[13px] font-semibold mb-0.5 leading-tight">{player.playerName}</div>
                      <div className="text-[10px] text-[#6b7280] leading-tight">{player.deckName}</div>
                      {player.borrowedFromPlayerName && (
                        <span className="text-[9px] text-amber-400/70 font-medium">
                          Borrowed
                        </span>
                      )}
                    </div>
                    {playerState.eliminated && (
                      <div className="absolute top-1.5 right-1.5 w-[18px] h-[18px] bg-[#ef4444] rounded-full flex items-center justify-center text-[11px] font-bold text-white">✕</div>
                    )}
                  </button>
                );
              })}
            </div>
            <button className="bg-[#2c2e33] text-white border border-[#3c3e43] rounded-[8px] py-3 px-6 text-sm font-semibold cursor-pointer transition-all duration-200 w-full hover:bg-[#3c3e43]" onClick={() => setShowWinnerSelect(false)}>
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Force Eliminate Confirmation Modal */}
      {confirmEliminatePosition !== null && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-[1000] p-4" onClick={() => setConfirmEliminatePosition(null)}>
          <div className="bg-[#1a1b1e] border border-[#2c2e33] rounded-[12px] p-6 max-w-[400px] w-full" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-lg font-semibold mb-2 text-center text-[#ef4444]">Force eliminate player</h2>
            <p className="text-sm text-center mb-6 text-[#9ca3af]">
              Are you sure you want to eliminate <span className="font-semibold text-white">{players.find(p => p.position === confirmEliminatePosition)?.playerName}</span>?
              <br />
              <span className="text-xs">This action cannot be undone (player cannot be revived).</span>
            </p>
            <div className="flex gap-3">
              <button
                className="flex-1 bg-[#2c2e33] text-white border border-[#3c3e43] rounded-[8px] py-3 px-6 text-sm font-semibold cursor-pointer transition-all duration-200 hover:bg-[#3c3e43]"
                onClick={() => setConfirmEliminatePosition(null)}
              >
                Cancel
              </button>
              <button
                className="flex-1 bg-[#ef4444] text-white rounded-[8px] py-3 px-6 text-sm font-semibold cursor-pointer transition-all duration-200 hover:bg-[#dc2626]"
                onClick={() => handleForceEliminate(confirmEliminatePosition)}
              >
                Eliminate
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick Play Winner Modal */}
      {quickPlayWinner && (
        <div className="fixed inset-0 bg-black/90 flex items-center justify-center z-[1000] p-4">
          <div className="bg-gradient-to-br from-[#1a1b1e] to-[#2c2e33] border-2 border-[#667eea] rounded-[20px] p-8 max-w-[500px] w-full text-center animate-[scaleIn_0.3s_ease-out]">
            {/* Crown Icon */}
            <div className="mb-6 flex justify-center">
              <div className="w-24 h-24 rounded-full bg-gradient-to-br from-[#667eea] to-[#764ba2] flex items-center justify-center">
                <Crown size={48} className="text-[#FFD700]" />
              </div>
            </div>

            {/* Winner Text */}
            <h1 className="text-4xl font-bold mb-2 bg-gradient-to-r from-[#FFD700] to-[#FFA500] bg-clip-text text-transparent">
              {quickPlayWinner.playerName} Wins!
            </h1>
            <p className="text-[#9ca3af] text-lg mb-6">
              Congratulations! 🎉
            </p>

            {/* Play Again Button */}
            <button
              className="w-full py-4 px-8 bg-gradient-to-br from-[#10b981] to-[#059669] border-none rounded-[8px] text-white text-base font-semibold cursor-pointer transition-all hover:-translate-y-0.5 hover:shadow-[0_4px_12px_rgba(16,185,129,0.4)]"
              onClick={() => {
                if (onReset) {
                  onReset();
                }
              }}
            >
              Play again
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default ActiveGame;
