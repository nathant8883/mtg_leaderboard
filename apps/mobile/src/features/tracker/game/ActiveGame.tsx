/**
 * The live game (port of web's ActiveGame). Every state change goes through
 * core's gameReducer / diceRollReducer; this component owns only UI state
 * (menu, commander-damage perspective, dice timers, change deltas).
 */
import {
  diceRollReducer,
  gameReducer,
  getCommanderDamage,
  getKillDisplay,
  getScoopPhrase,
  getWinnerPosition,
  initialDiceRollState,
  isLethalCommanderDamage,
  dieOf,
  rollDie,
  rollSchedule,
  seatMenuRoom,
  tableTurnOrder,
  TIE_HOLD_MS,
  TIE_ROLL_MS,
  turnPointer,
  turnTime,
  type ActiveGameState,
  type Facing,
  type GameAction,
  type GameCounter,
  type PlayerSlot,
  WIN_HOLD_MS,
} from '@podpal/core';
import { Image } from 'expo-image';
import { Crown, Dices, Sword, X } from 'lucide-react-native';
import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { BackHandler, Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';

import { CenterButton } from '@/features/tracker/components/CenterButton';
import { MENU_CLOSE_MS, MENU_SPIN_MS, RadialMenu, useMenuSpin, type MenuState } from '@/features/tracker/components/RadialMenu';
import { CloseButton, Overlay, PillButton, Title, trackerColors } from '@/features/tracker/components/primitives';
import { TableCentre, TableGrid } from '@/features/tracker/components/TableGrid';
import { SeatMenuClose, TurnButton } from '@/features/tracker/components/TurnButton';
import { SeatCard, type SeatMode } from '@/features/tracker/game/SeatCard';
import { hasSeatCounters, SeatCounters, SeatMenu } from '@/features/tracker/game/SeatMenu';
import { TurnFrame } from '@/features/tracker/game/TurnFrame';
import { createLatestState } from '@/features/tracker/game/latestState';
import { hapticForTransition, lifeTickHaptic, selectionHaptic } from '@/features/tracker/haptics';
import { rotationOf, tableLayout } from '@/features/tracker/layout';
import { colors, radii, spacing } from '@/features/tracker/liveGameTheme';

const KNOT = require('@/assets/images/knot.png');

/** Change badges on the +/- buttons clear this long after the last step */
const DELTA_CLEAR_MS = 1000;
/** How often the running clock is written into the saved game */
const CLOCK_SAVE_EVERY_S = 10;

type Deltas = Record<number, number>;

/** Wall clock for elimination timestamps (only ever called from event handlers) */
const timestamp = () => Date.now();

function useDeltas() {
  const [deltas, setDeltas] = useState<Deltas>({});
  const timers = useRef<Record<number, ReturnType<typeof setTimeout>>>({});

  const add = useCallback((key: number, delta: number) => {
    setDeltas((prev) => ({ ...prev, [key]: (prev[key] ?? 0) + delta }));
    clearTimeout(timers.current[key]);
    timers.current[key] = setTimeout(() => {
      setDeltas((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
      delete timers.current[key];
    }, DELTA_CLEAR_MS);
  }, []);

  const clear = useCallback(() => {
    Object.values(timers.current).forEach(clearTimeout);
    timers.current = {};
    setDeltas({});
  }, []);

  useEffect(() => {
    const pending = timers.current;
    return () => Object.values(pending).forEach(clearTimeout);
  }, []);

  return { deltas, add, clear };
}

export function ActiveGame({
  players,
  facing = 'across',
  gameState,
  isQuickPlay,
  onUpdateGameState,
  onGameComplete,
  onExit,
  onPlayAgain,
  commanderDamage = true,
}: {
  players: PlayerSlot[];
  /** Which way the seats face. Across (the default) is the table the live game has always had */
  facing?: Facing;
  gameState: ActiveGameState;
  isQuickPlay: boolean;
  /** Limited (event drafts) has no commander damage, so the swipe into it is off */
  commanderDamage?: boolean;
  onUpdateGameState: (state: ActiveGameState) => void;
  onGameComplete: (winnerPosition: number, finalState: ActiveGameState) => void;
  /** Confirmed exit: discard the game */
  onExit: () => void;
  /** Quick play: start over after the winner screen */
  onPlayAgain: () => void;
}) {
  const playerCount = players.length;
  const [seconds, setSeconds] = useState(gameState.elapsedSeconds || 0);
  const [menuState, setMenuState] = useState<MenuState>('closed');
  const menuOpen = menuState === 'spinning' || menuState === 'open';
  const menuTurn = useMenuSpin(menuState);
  const [tracking, setTracking] = useState<number | null>(null);
  const [shakeKey, setShakeKey] = useState(0);
  const [showWinnerSelect, setShowWinnerSelect] = useState(false);
  const [confirmEliminate, setConfirmEliminate] = useState<number | null>(null);
  const [confirmExit, setConfirmExit] = useState(false);
  const [quickWinner, setQuickWinner] = useState<PlayerSlot | null>(null);
  const [selectingFirst, setSelectingFirst] = useState(gameState.firstPlayerPosition === undefined);
  // The seat menu (Milo's): held open on one seat at a time, with the counter it shows in the middle
  const [seatMenu, setSeatMenu] = useState<number | null>(null);
  const [menuCounter, setMenuCounter] = useState<GameCounter>('poison');
  const seatMenuRef = useRef(seatMenu);
  useEffect(() => {
    seatMenuRef.current = seatMenu;
  }, [seatMenu]);
  const [dice, dispatchDice] = useReducer(diceRollReducer, initialDiceRollState);
  const lifeDeltas = useDeltas();
  const damageDeltas = useDeltas();

  // Latest game state. Updated synchronously on dispatch so two players
  // pressing in the same tick both land.
  const [latest] = useState(() => createLatestState(gameState));
  const secondsRef = useRef(seconds);
  useEffect(() => {
    latest.drawn(gameState);
  }, [gameState, latest]);
  useEffect(() => {
    secondsRef.current = seconds;
  }, [seconds]);

  const dispatchGame = useCallback(
    (action: GameAction): ActiveGameState => {
      const current = latest.current;
      const next = gameReducer(current, action);
      if (next !== current) {
        latest.issue(next);
        onUpdateGameState(next);
      }
      return next;
    },
    [latest, onUpdateGameState],
  );

  // Clock: display every second, written into the saved game every few seconds
  // `now` is the turn clocks' time: it moves with the same tick, and with every turn action
  const [now, setNow] = useState(timestamp);
  useEffect(() => {
    const interval = setInterval(() => {
      setSeconds((s) => s + 1);
      setNow(timestamp());
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (seconds > 0 && seconds % CLOCK_SAVE_EVERY_S === 0) {
      dispatchGame({ type: 'setElapsedSeconds', seconds });
    }
  }, [seconds, dispatchGame]);

  // ---- end of game --------------------------------------------------------

  const complete = (winnerPosition: number, state: ActiveGameState) => {
    const winner = players.find((p) => p.position === winnerPosition);
    if (isQuickPlay) {
      if (winner) setQuickWinner(winner);
      return;
    }
    // The turn clocks stop with the game: time on the winner screen isn't anyone's turn
    const timed = gameReducer(state, { type: 'setElapsedSeconds', seconds: secondsRef.current });
    onGameComplete(winnerPosition, gameReducer(timed, { type: 'turnTimersOff', now: timestamp() }));
  };

  /** One player left and every elimination confirmed */
  const checkCompletion = (state: ActiveGameState) => {
    const winner = getWinnerPosition(state);
    if (winner !== null) complete(winner, state);
  };

  // ---- life and commander damage -----------------------------------------

  const changeLife = (position: number, delta: number, isHold: boolean) => {
    const prev = latest.current;
    const next = dispatchGame({ type: 'lifeChange', position, delta, now: timestamp() });
    hapticForTransition(prev, next, isHold);
    lifeDeltas.add(position, delta);
    checkCompletion(next);
  };

  const changeCommanderDamage = (fromPosition: number, delta: number, isHold: boolean) => {
    if (tracking === null) return;
    const prev = latest.current;
    const before = getCommanderDamage(prev, tracking, fromPosition);
    const next = dispatchGame({ type: 'commanderDamageChange', position: tracking, fromPosition, delta, now: timestamp() });
    const actual = getCommanderDamage(next, tracking, fromPosition) - before;
    if (actual !== 0) {
      hapticForTransition(prev, next, isHold);
      damageDeltas.add(fromPosition, actual);
      setShakeKey((k) => k + 1);
    }
    checkCompletion(next);
  };

  const enterCommander = (position: number) => {
    // The tap or swipe that ends the hold that opened a seat's menu
    if (seatMenuRef.current !== null) return;
    if (!commanderDamage || latest.current.playerStates[position].eliminated) return;
    selectionHaptic();
    lifeDeltas.clear();
    damageDeltas.clear();
    setMenuState('closed');
    setTracking(position);
  };

  const exitCommander = () => {
    lifeDeltas.clear();
    damageDeltas.clear();
    setTracking(null);
  };

  // ---- eliminations -------------------------------------------------------

  const forceEliminate = (position: number) => {
    const prev = latest.current;
    const next = dispatchGame({ type: 'forceEliminate', position, now: timestamp() });
    hapticForTransition(prev, next, false);
    setConfirmEliminate(null);
    if (tracking === position) exitCommander();
    checkCompletion(next);
  };

  // ---- the seat menu: Alt win, Concede and counters ------------------------

  const openSeatMenu = (position: number) => {
    seatMenuRef.current = position;
    selectionHaptic();
    setMenuCounter('poison');
    setSeatMenu(position);
  };

  const closeSeatMenu = () => {
    seatMenuRef.current = null;
    setSeatMenu(null);
  };

  const changeCounter = (position: number, counter: GameCounter, delta: number) => {
    const prev = latest.current;
    const next = dispatchGame({ type: 'counterChange', position, counter, delta, now: timestamp() });
    if (next !== prev) hapticForTransition(prev, next, false);
    // Ten poison puts the player out, and closes their menu
    if (next.playerStates[position].eliminated) closeSeatMenu();
    checkCompletion(next);
  };

  const concede = (position: number) => {
    closeSeatMenu();
    const prev = latest.current;
    const next = dispatchGame({ type: 'concede', position, now: timestamp() });
    hapticForTransition(prev, next, false);
    checkCompletion(next);
  };

  // Alt win: the game ends at once with this seat the winner, saved as an alternative win
  const altWin = (position: number) => {
    closeSeatMenu();
    complete(position, dispatchGame({ type: 'altWin' }));
  };

  // ---- first player: tap or d20 roll-off ----------------------------------

  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());

  const later = (fn: () => void, ms: number) => {
    const t = setTimeout(() => {
      timers.current.delete(t);
      fn();
    }, ms);
    timers.current.add(t);
  };

  const closeMenu = () => {
    setMenuState((state) => (state === 'closed' ? state : 'closing'));
    later(() => setMenuState((state) => (state === 'closing' ? 'closed' : state)), MENU_CLOSE_MS);
  };

  const toggleMenu = () => {
    if (menuState === 'closed') {
      setMenuState('spinning');
      later(() => setMenuState((state) => (state === 'spinning' ? 'open' : state)), MENU_SPIN_MS);
    } else if (menuState === 'open') {
      closeMenu();
    }
  };

  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach(clearTimeout);
  }, []);

  const faces = (positions: number[]) =>
    Object.fromEntries(positions.map((p) => [p, rollDie(Math.random())])) as Record<number, number>;

  const allPositions = players.map((p) => p.position);

  /**
   * Roll the dice at `positions`: each knows from the start when it lands (core's timings, the
   * same on the website), lands then with its own face, and the high roll is revealed after.
   */
  const roll = (positions: number[], tiebreak: boolean) => {
    const { lands, revealAt } = rollSchedule(positions, Math.random, tiebreak ? TIE_ROLL_MS : undefined);
    const now = timestamp();
    if (tiebreak) dispatchDice({ type: 'startTiebreaker', positions, values: faces(positions), now, lands });
    else dispatchDice({ type: 'start', values: faces(positions), now, lands });
    for (const position of positions) {
      later(() => {
        dispatchDice({ type: 'stopDie', position, value: rollDie(Math.random()) });
        selectionHaptic();
      }, lands[position]);
    }
    later(() => dispatchDice({ type: 'reveal', positions, now: timestamp() }), revealAt);
  };

  const startRoll = () => {
    if (dice.phase !== 'idle') return;
    roll(allPositions, false);
  };

  const pickFirst = (position: number) => {
    setSelectingFirst(false);
    dispatchDice({ type: 'reset' });
    selectionHaptic();
    dispatchGame({ type: 'setFirstPlayer', position });
  };

  // After the reveal: the winner's die plays its win, then they go first; or only the tied dice roll again
  const outcome = dice.outcome;
  useEffect(() => {
    if (!outcome) return;
    const t = setTimeout(
      () => {
        if (outcome.type === 'winner') pickFirst(outcome.position);
        else roll(outcome.positions, true);
      },
      outcome.type === 'winner' ? WIN_HOLD_MS : TIE_HOLD_MS,
    );
    return () => clearTimeout(t);
    // Fires once per reveal; the handlers only use refs, setters and stable props
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [outcome]);

  const reroll = () => {
    closeMenu();
    setSelectingFirst(true);
    dispatchDice({ type: 'reset' });
    dispatchGame({ type: 'clearFirstPlayer' });
    later(() => roll(allPositions, false), 100);
  };

  // ---- turn timers: a chess clock, one seat at a time ----------------------

  const [tableSize, setTableSize] = useState<{ width: number; height: number } | null>(null);
  const measureTable = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setTableSize((prev) => (prev && prev.width === width && prev.height === height ? prev : { width, height }));
  };

  /** A turn action at the time it happened, the clocks drawn from then */
  const turnAction = (action: (at: number) => GameAction) => {
    const at = timestamp();
    setNow(at);
    dispatchGame(action(at));
  };

  const toggleTurns = () => {
    selectionHaptic();
    if (latest.current.turnClock?.on) {
      turnAction((at) => ({ type: 'turnTimersOff', now: at }));
    } else {
      const order = tableTurnOrder(playerCount, facing, players.map((p) => p.position));
      turnAction((at) => ({ type: 'turnTimersOn', order, now: at }));
    }
  };

  const passTurn = () => {
    lifeTickHaptic();
    turnAction((at) => ({ type: 'passTurn', now: at }));
  };

  // ---- hardware back: close what's open, else ask to exit -----------------

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (seatMenuRef.current !== null) closeSeatMenu();
      else if (menuOpen) closeMenu();
      else if (showWinnerSelect) setShowWinnerSelect(false);
      else if (confirmEliminate !== null) setConfirmEliminate(null);
      else if (confirmExit) setConfirmExit(false);
      else if (tracking !== null) setTracking(null);
      else setConfirmExit(true);
      return true;
    });
    return () => sub.remove();
    // closeMenu only touches setters and the timer set
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [menuOpen, showWinnerSelect, confirmEliminate, confirmExit, tracking]);

  const canOpenSeatMenu = (position: number) =>
    seatMenu === null && tracking === null && !selectingFirst && menuState === 'closed' && !gameState.playerStates[position].eliminated;

  // ---- render ---------------------------------------------------------------

  const rolling = selectingFirst && dice.phase !== 'idle';
  const byPosition = new Map(players.map((p) => [p.position, p]));
  const table = tableLayout(playerCount, facing, players.map((p) => p.position));

  const seatMode = (position: number): SeatMode => {
    if (selectingFirst) {
      return { type: 'firstPlayer', die: dice.dice[position], dice: dieOf(byPosition.get(position)?.dice), canPick: dice.phase === 'idle' };
    }
    if (tracking === null) return { type: 'life', delta: lifeDeltas.deltas[position] };
    if (tracking === position) return { type: 'commanderTracking', shakeKey };
    const damage = getCommanderDamage(gameState, tracking, position);
    return { type: 'commanderOpponent', damage, lethal: isLethalCommanderDamage(damage), delta: damageDeltas.deltas[position] };
  };

  const center = selectingFirst
    ? {
        label: 'Roll for first player',
        tone: 'roll' as const,
        icon: <Dices color={trackerColors.gold} size={32} />,
        onPress: startRoll,
      }
    : tracking !== null
      ? { label: 'Leave commander damage', tone: 'commander' as const, icon: <Sword color={colors.text} size={30} />, onPress: exitCommander }
      : {
          label: menuOpen ? 'Close menu' : 'Menu',
          tone: 'default' as const,
          icon: menuState === 'open' || menuState === 'closing'
            ? <X color={colors.text} size={30} />
            : <Image source={KNOT} style={styles.knot} contentFit="contain" />,
          onPress: toggleMenu,
        };

  const eliminatePlayer = confirmEliminate !== null ? byPosition.get(confirmEliminate) : undefined;

  // Turn timers draw while they run, outside the first-player pick; the seconds tick redraws them
  const clock = gameState.turnClock?.on && !selectingFirst ? gameState.turnClock : null;
  const turnHub =
    clock && clock.active !== null && tracking === null && menuState === 'closed' && seatMenu === null
      ? {
          position: clock.active,
          pointer: tableSize ? turnPointer(playerCount, facing, players.map((p) => p.position), clock.active, tableSize.width, tableSize.height) : 0,
          name: byPosition.get(clock.active)?.playerName ?? '',
        }
      : null;

  return (
    <View style={styles.screen}>
      <TableGrid
        table={table}
        renderSeat={(seat) => {
          const player = seat.occupant === null ? undefined : byPosition.get(seat.occupant);
          if (!player) return null;
          const position = player.position;
          const state = gameState.playerStates[position];
          const card = (
            <SeatCard
              player={player}
              state={state}
              seat={seat}
              mode={seatMode(position)}
              isFirstPlayer={gameState.firstPlayerPosition === position}
              killers={players.filter(
                (p) => p.position !== position && !gameState.playerStates[p.position].eliminated && p.playerId,
              )}
              killDisplay={getKillDisplay(players, state.eliminatedByPlayerId, position)}
              scoopPhrase={getScoopPhrase(position)}
              onLife={(delta, isHold) => changeLife(position, delta, isHold)}
              onCommanderDamage={(delta, isHold) => changeCommanderDamage(position, delta, isHold)}
              onEnterCommander={() => enterCommander(position)}
              onExitCommander={exitCommander}
              onPickFirst={() => pickFirst(position)}
              onRevive={() => dispatchGame({ type: 'revive', position })}
              onKiller={(killerId) => checkCompletion(dispatchGame({ type: 'selectKiller', position, killerPlayerId: killerId }))}
              onScoop={() => checkCompletion(dispatchGame({ type: 'selectScoop', position }))}
              onForceEliminate={() => setConfirmEliminate(position)}
              onHoldMenu={canOpenSeatMenu(position) ? () => openSeatMenu(position) : undefined}
            />
          );
          const time = clock ? turnTime(clock, position, now) : null;
          const monarch = gameState.monarch === position;
          const initiative = gameState.initiative === position;
          // Where the centre button meets the seat, for the menu and the chips to keep clear of
          const room = seatMenuRoom(seat.hub);
          return (
            <View style={styles.seat}>
              {card}
              {/* Counters on the player's own edge, and the seat's menu over it all while held open */}
              {tracking === null && !selectingFirst && !state.eliminated && seatMenu !== position && (
                <SeatCounters
                  state={state}
                  monarch={monarch}
                  initiative={initiative}
                  room={room}
                  clock={clock ? (clock.active === position ? 'active' : 'waiting') : null}
                />
              )}
              {clock && time && (
                <TurnFrame
                  active={clock.active === position}
                  out={state.eliminated}
                  turn={time.turn}
                  total={time.total}
                  // Hidden on the seat whose commander damage is open, and while "Who took them out?" asks
                  showClock={tracking !== position && !(state.eliminated && !state.eliminationConfirmed)}
                  counters={hasSeatCounters(state, monarch, initiative)}
                  onTake={() => {
                    selectionHaptic();
                    turnAction((at) => ({ type: 'handTurn', position, now: at }));
                  }}
                />
              )}
              {seatMenu === position && (
                <SeatMenu
                  state={state}
                  monarch={monarch}
                  initiative={initiative}
                  counter={menuCounter}
                  onCounter={(counter) => {
                    selectionHaptic();
                    setMenuCounter(counter);
                  }}
                  onChange={(counter, delta) => changeCounter(position, counter, delta)}
                  onHolder={(holder) => {
                    selectionHaptic();
                    dispatchGame({ type: 'toggleHolder', holder, position });
                  }}
                  onAltWin={() => altWin(position)}
                  onConcede={() => concede(position)}
                  room={room}
                />
              )}
            </View>
          );
        }}
      />

      {/* The table's size, for the turn pointer's aim */}
      <TableCentre>
        <View style={StyleSheet.absoluteFill} onLayout={measureTable} pointerEvents="none" />
      </TableCentre>

      <RadialMenu
        state={menuState}
        seconds={seconds}
        onDismiss={closeMenu}
        onEndGame={() => { closeMenu(); setShowWinnerSelect(true); }}
        onExitGame={() => { closeMenu(); setConfirmExit(true); }}
        onReroll={reroll}
        turns={!!gameState.turnClock?.on}
        onTurns={toggleTurns}
      />

      {seatMenu !== null ? (
        <SeatMenuClose position={seatMenu} onClose={closeSeatMenu} />
      ) : turnHub ? (
        <TurnButton position={turnHub.position} pointer={turnHub.pointer} label={`Pass, ${turnHub.name}`} onPass={passTurn} onHold={toggleMenu} />
      ) : (
        <CenterButton label={center.label} tone={center.tone} disabled={rolling} turn={menuTurn} onPress={center.onPress}>
          {center.icon}
        </CenterButton>
      )}

      {showWinnerSelect && (
        <Overlay onDismiss={() => setShowWinnerSelect(false)} panelStyle={styles.wide}>
          <Title>Select winner</Title>
          <View style={styles.winnerGrid}>
            {players.map((player) => {
              const out = gameState.playerStates[player.position].eliminated;
              return (
                <Pressable
                  key={player.position}
                  accessibilityRole="button"
                  onPress={() => {
                    setShowWinnerSelect(false);
                    complete(player.position, latest.current);
                  }}
                  style={({ pressed }) => [styles.winnerBtn, out && styles.winnerOut, pressed && styles.pressed]}
                >
                  <View style={styles.initial}>
                    <Text style={styles.initialText}>{player.playerName.charAt(0).toUpperCase()}</Text>
                  </View>
                  <Text style={styles.winnerName} numberOfLines={1}>
                    {player.playerName}
                  </Text>
                  <Text style={styles.winnerDeck} numberOfLines={1}>
                    {player.deckName}
                  </Text>
                  {out && (
                    <View style={styles.outBadge}>
                      <X color={colors.text} size={12} />
                    </View>
                  )}
                </Pressable>
              );
            })}
          </View>
          <PillButton label="Cancel" onPress={() => setShowWinnerSelect(false)} />
        </Overlay>
      )}

      {eliminatePlayer && (
        <Overlay onDismiss={() => setConfirmEliminate(null)} rotation={rotationOf(table, eliminatePlayer.position)}>
          <Title style={styles.danger}>Eliminate {eliminatePlayer.playerName}?</Title>
          <View style={styles.menuRow}>
            <PillButton label="Cancel" onPress={() => setConfirmEliminate(null)} style={styles.grow} />
            <PillButton label="Eliminate" tone="danger" onPress={() => forceEliminate(eliminatePlayer.position)} style={styles.grow} />
          </View>
        </Overlay>
      )}

      {confirmExit && (
        <Overlay onDismiss={() => setConfirmExit(false)}>
          <Title>Exit game?</Title>
          <View style={styles.menuRow}>
            <PillButton label="Cancel" onPress={() => setConfirmExit(false)} style={styles.grow} />
            <PillButton label="Exit" tone="danger" onPress={onExit} style={styles.grow} />
          </View>
        </Overlay>
      )}

      {quickWinner && (
        <Overlay panelStyle={styles.quickWinner}>
          <View style={styles.closeCorner}>
            <CloseButton onPress={onExit} label="Exit" />
          </View>
          <View style={styles.crownCircle}>
            <Crown color={trackerColors.gold} size={48} />
          </View>
          <Text style={styles.wins}>{quickWinner.playerName} Wins!</Text>
          <PillButton label="Play again" tone="success" onPress={onPlayAgain} />
        </Overlay>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  seat: { flex: 1 },
  screen: { flex: 1, backgroundColor: '#000' },
  wide: { maxWidth: 640 },
  menuRow: { flexDirection: 'row', gap: spacing.sm },
  grow: { flex: 1 },
  knot: { width: 56, height: 56 },
  winnerGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'center' },
  winnerBtn: {
    width: 130,
    alignItems: 'center',
    gap: 4,
    padding: spacing.md,
    borderRadius: radii.md,
    backgroundColor: trackerColors.raised,
    borderWidth: 2,
    borderColor: trackerColors.raisedBorder,
  },
  winnerOut: { opacity: 0.6 },
  pressed: { borderColor: colors.primary },
  initial: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  initialText: { color: colors.text, fontWeight: '700' },
  winnerName: { color: colors.text, fontSize: 13, fontWeight: '700' },
  winnerDeck: { color: colors.textFaint, fontSize: 10 },
  outBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: trackerColors.red,
    alignItems: 'center',
    justifyContent: 'center',
  },
  danger: { color: trackerColors.red },
  quickWinner: { maxWidth: 440, alignItems: 'center', borderColor: colors.primary, borderWidth: 2, paddingVertical: spacing.xl },
  closeCorner: { position: 'absolute', top: spacing.md, right: spacing.md },
  crownCircle: { width: 88, height: 88, borderRadius: 44, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  wins: { color: trackerColors.gold, fontSize: 32, fontWeight: '900', textAlign: 'center' },
});
