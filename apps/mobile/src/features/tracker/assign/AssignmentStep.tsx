/** Seat assignment: the table as the game will have it, a seat at a time, as the web's PlayerAssignment draws it */
import { getSeatColor, seatDice, tableSlots, type Facing, type PlayerSlot } from '@podpal/core';
import { Image } from 'expo-image';
import { X } from 'lucide-react-native';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { usePodData, type Deck, type Player } from '@/features/tracker/assign/podData';
import { DeckPicker, GuestNameForm, PlayerPicker } from '@/features/tracker/assign/Pickers';
import { CenterButton } from '@/features/tracker/components/CenterButton';
import { FILL } from '@/features/tracker/components/primitives';
import { BackMenu, useRadialMenu } from '@/features/tracker/components/RadialMenu';
import { TableGrid } from '@/features/tracker/components/TableGrid';
import { rotationOf, tableLayout } from '@/features/tracker/layout';
import { colors, spacing } from '@/features/tracker/liveGameTheme';
import { useReducedMotion } from '@/features/tracker/parts';

const KNOT = require('@/assets/images/knot.png');

/** A deck that comes with the player instead of being picked (event draft decks) */
export type FixedDeck = Pick<PlayerSlot, 'deckId' | 'deckName' | 'commanderName' | 'commanderImageUrl'>;

/**
 * Event matches (all optional; casual games pass none): only the table's
 * players, no guests, deck choices reported as they're made, and draft decks
 * assigned with the player instead of picked.
 */
export interface AssignmentEventOptions {
  allowedPlayerIds: string[];
  onDeckSelected?: (playerId: string, deckId: string) => void;
  fixedDeck?: (player: Player) => FixedDeck;
}

type Phase =
  | { type: 'grid' }
  | { type: 'player'; position: number }
  | { type: 'guest'; position: number }
  | { type: 'deck'; position: number; player: Player };

export function AssignmentStep({
  playerCount,
  facing = 'across',
  initialPlayers,
  onComplete,
  onBack,
  event,
}: {
  playerCount: number;
  /** Which way the seats face. Across (the default) is the table as it has always been */
  facing?: Facing;
  /** The table's slots in position order, filled or empty */
  initialPlayers: PlayerSlot[];
  onComplete: (players: PlayerSlot[]) => void;
  onBack: () => void;
  event?: AssignmentEventOptions;
}) {
  const reduced = useReducedMotion();
  const menu = useRadialMenu();
  const menuShown = menu.state === 'open' || menu.state === 'closing';
  // Every slot the table has for this facing, whatever it was handed
  const [slots, setSlots] = useState(() => tableSlots(playerCount, facing, initialPlayers));
  const [phase, setPhase] = useState<Phase>({ type: 'grid' });
  const table = tableLayout(playerCount, facing);
  const pod = usePodData(true);
  const allowedPlayerIds = event?.allowedPlayerIds;
  const players = useMemo(
    () => (allowedPlayerIds ? pod.players.filter((p) => allowedPlayerIds.includes(p.id)) : pod.players),
    [pod.players, allowedPlayerIds],
  );

  const filled = slots.filter((s) => s.playerId !== null).length;
  const ready = filled >= playerCount;
  const assignedDeckIds = slots.flatMap((s) => (s.deckId ? [s.deckId] : []));

  const setSlot = useCallback((slot: PlayerSlot) => {
    setSlots((prev) => prev.map((s) => (s.position === slot.position ? slot : s)));
    setPhase({ type: 'grid' });
  }, []);

  const openSlot = (position: number) => {
    const slot = slots[position - 1];
    if (!slot.playerId && ready) return; // the spare seat of an odd count stays empty
    setPhase({ type: 'player', position });
  };

  const onDeckSelected = event?.onDeckSelected;
  const selectDeck = useCallback(
    (position: number, player: Player, deck: Deck, owner?: Player) => {
      onDeckSelected?.(player.id, deck.id);
      setSlot({
        position,
        playerId: player.id,
        playerName: player.name,
        deckId: deck.id,
        deckName: deck.name,
        commanderName: deck.commander,
        commanderImageUrl: deck.commander_image_url || '',
        isGuest: false,
        killMessages: player.kill_messages,
        dice: seatDice(player, deck),
        borrowedFromPlayerId: owner?.id ?? null,
        borrowedFromPlayerName: owner?.name ?? null,
      });
    },
    [setSlot, onDeckSelected],
  );

  const fixedDeck = event?.fixedDeck;
  const selectPlayer = (position: number, player: Player) => {
    if (!fixedDeck) {
      setPhase({ type: 'deck', position, player });
      return;
    }
    setSlot({
      position,
      playerId: player.id,
      playerName: player.name,
      isGuest: false,
      killMessages: player.kill_messages,
      dice: player.dice,
      ...fixedDeck(player),
    });
  };

  const deckPhase = phase.type === 'deck' ? phase : null;
  const onPickDeck = useCallback(
    (deck: Deck) => deckPhase && selectDeck(deckPhase.position, deckPhase.player, deck),
    [deckPhase, selectDeck],
  );

  return (
    <View style={styles.screen}>
      <TableGrid
        table={table}
        gap={spacing.md}
        renderSeat={({ position, rotation }) => {
          const slot = slots[position - 1];
          // Facing across, the web turns each line of a far seat round where it stands, so the
          // lines run from the middle of the table out: the same here
          const flipped = table.facing === 'across' && rotation === 180;
          const taken = !!slot.playerId;
          const off = !taken && ready;
          const seat = getSeatColor(position);
          return (
            <Animated.View
              style={styles.fill}
              entering={reduced ? undefined : FadeInDown.duration(400).delay((position - 1) * 100)}
            >
              <Pressable
                onPress={() => openSlot(position)}
                disabled={off}
                accessibilityRole="button"
                accessibilityLabel={taken ? slot.playerName : `Seat ${position}`}
                accessibilityState={{ disabled: off }}
                style={({ pressed }) => [
                  styles.slot,
                  { backgroundImage: `radial-gradient(circle at top left, ${seat.primary} 0%, ${seat.mid} 50%, ${seat.dark} 100%)` },
                  !taken && styles.empty,
                  off && styles.off,
                  pressed && styles.pressed,
                ]}
              >
                {!taken && <View style={[styles.shade, off && styles.shadeOff]} pointerEvents="none" />}
                <View style={[styles.content, flipped && styles.flipped]} pointerEvents="none">
                  {taken ? (
                    <>
                      <Text style={styles.name} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
                        {slot.playerName}
                      </Text>
                      <Text style={styles.deck} numberOfLines={1}>
                        {slot.isGuest ? 'Guest' : slot.deckName}
                      </Text>
                      {slot.borrowedFromPlayerName ? (
                        <Text style={styles.borrowed} numberOfLines={1}>
                          Borrowed from {slot.borrowedFromPlayerName}
                        </Text>
                      ) : null}
                    </>
                  ) : (
                    <>
                      <Text style={styles.plus}>+</Text>
                      <Text style={styles.add}>Tap to add player</Text>
                    </>
                  )}
                </View>
              </Pressable>
            </Animated.View>
          );
        }}
      />

      <BackMenu
        state={menu.state}
        onDismiss={menu.close}
        onBack={() => {
          menu.close();
          onBack();
        }}
      />

      {/* The knot opens the menu; once every seat is taken it is GO */}
      <CenterButton
        label={ready ? 'Start game' : menuShown ? 'Close menu' : 'Menu'}
        tone={ready ? 'ready' : 'default'}
        turn={menu.turn}
        onPress={ready ? () => onComplete(slots) : menu.toggle}
      >
        {ready ? (
          <Text style={styles.go}>GO</Text>
        ) : menuShown ? (
          <X color={colors.text} size={32} />
        ) : (
          <Image source={KNOT} style={styles.knot} contentFit="contain" />
        )}
      </CenterButton>

      {phase.type === 'player' && (
        <PlayerPicker
          seat={phase.position}
          rotation={rotationOf(table, phase.position)}
          players={players}
          loading={pod.loading}
          failed={pod.failed}
          onRetry={pod.refetch}
          assigned={slots}
          onSelect={(player) => selectPlayer(phase.position, player)}
          onGuest={event ? undefined : () => setPhase({ type: 'guest', position: phase.position })}
          onBack={() => setPhase({ type: 'grid' })}
        />
      )}

      {phase.type === 'guest' && (
        <GuestNameForm
          onBack={() => setPhase({ type: 'player', position: phase.position })}
          onCreated={(guest) =>
            setSlot({
              position: phase.position,
              playerId: guest.id,
              playerName: guest.name,
              deckId: null,
              deckName: 'Guest Deck',
              commanderName: 'Unknown Commander',
              commanderImageUrl: '',
              isGuest: true,
            })
          }
        />
      )}

      {phase.type === 'deck' && (
        <DeckPicker
          seat={phase.position}
          rotation={rotationOf(table, phase.position)}
          player={phase.player}
          decks={pod.decks}
          players={pod.players}
          loading={pod.loading}
          assignedDeckIds={assignedDeckIds}
          onSelect={onPickDeck}
          onBorrow={(deck, owner) => selectDeck(phase.position, phase.player, deck, owner)}
          onDeckCreated={pod.addDeck}
          onBack={() => setPhase({ type: 'player', position: phase.position })}
        />
      )}
    </View>
  );
}

// The web's .player-slot (index.css): its seat's gradient, darkened while the seat is empty
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#000' },
  fill: { flex: 1 },
  slot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    overflow: 'hidden',
    borderRadius: 16,
  },
  empty: { opacity: 0.5 },
  off: { opacity: 0.2 },
  pressed: { transform: [{ scale: 0.98 }], filter: [{ brightness: 1.15 }] },
  shade: { ...FILL, backgroundColor: 'rgba(0, 0, 0, 0.5)' },
  shadeOff: { backgroundColor: 'rgba(0, 0, 0, 0.8)' },
  content: { width: '100%', alignItems: 'center' },
  flipped: { flexDirection: 'column-reverse' },
  name: {
    maxWidth: '100%',
    marginBottom: 4,
    color: colors.text,
    fontSize: 26,
    lineHeight: 39,
    fontWeight: '800',
    textShadowColor: 'rgba(0, 0, 0, 0.4)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 6,
  },
  deck: {
    maxWidth: '100%',
    color: colors.text,
    opacity: 0.85,
    fontSize: 13,
    lineHeight: 19.5,
    textShadowColor: 'rgba(0, 0, 0, 0.4)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  borrowed: { maxWidth: '100%', color: 'rgba(251, 191, 36, 0.8)', fontSize: 10, lineHeight: 15 },
  plus: { marginBottom: 8, color: colors.text, opacity: 0.8, fontSize: 48, lineHeight: 48 },
  add: { color: colors.text, opacity: 0.9, fontSize: 14, lineHeight: 20, fontWeight: '600' },
  knot: { width: 56, height: 56 },
  go: {
    color: colors.text,
    fontSize: 32,
    lineHeight: 40,
    fontWeight: '900',
    letterSpacing: 2,
    textShadowColor: 'rgba(0, 0, 0, 0.5)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 8,
  },
});
