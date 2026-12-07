/** Seat assignment: the table as the game will have it, a seat at a time */
import { tableSlots, type Facing, type PlayerSlot } from '@podpal/core';
import { useCallback, useMemo, useState } from 'react';
import { View } from 'react-native';

import { Knot } from '@/features/launch/Knot';
import { usePodData, type Deck, type Player } from '@/features/tracker/assign/podData';
import { DeckPicker, GuestNameForm, PlayerPicker } from '@/features/tracker/assign/Pickers';
import { SeatTable } from '@/features/tracker/assign/SeatTable';
import { rotationOf, tableLayout } from '@/features/tracker/layout';
import { Edge, Tap } from '@/features/tracker/parts';
import { makeStyles, useTheme } from '@/theme';
import { Icon, IconButton, Text } from '@/ui';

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

const HUB = 68;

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
  const styles = useStyles();
  const { colors, radius } = useTheme();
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
      <SeatTable
        table={table}
        renderSeat={({ position }) => {
          const slot = slots[position - 1];
          const taken = !!slot.playerId;
          const off = !taken && ready;
          return (
            <Tap
              onPress={() => openSlot(position)}
              disabled={off}
              accessibilityLabel={taken ? slot.playerName : `Seat ${position}`}
              accessibilityState={{ disabled: off }}
              style={[styles.seat, taken && styles.seatTaken, off && styles.seatOff]}
            >
              <Edge radius={radius.md} />
              {taken ? (
                <>
                  <Text style={styles.name} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
                    {slot.playerName}
                  </Text>
                  <Text variant="bodyS" color="textSecondary" numberOfLines={1}>
                    {slot.isGuest ? 'Guest' : slot.deckName}
                  </Text>
                  {slot.borrowedFromPlayerName ? (
                    <Text variant="caption" color="textTertiary" numberOfLines={1}>
                      Borrowed from {slot.borrowedFromPlayerName}
                    </Text>
                  ) : null}
                </>
              ) : (
                <>
                  <Icon name="plus" size={28} color={colors.textSecondary} />
                  <Text variant="label" color="textSecondary" style={styles.add}>
                    Add player
                  </Text>
                </>
              )}
            </Tap>
          );
        }}
      />

      {/* The middle of the table: back to New game, and GO once every seat is taken */}
      <View style={styles.hub} pointerEvents="box-none">
        <View style={styles.back}>
          <IconButton icon="back" label="Back" size="s" onPress={onBack} style={styles.backButton} />
        </View>
        {ready ? (
          <Tap onPress={() => onComplete(slots)} accessibilityLabel="Start game" style={[styles.disc, styles.go]}>
            <Text style={styles.goWord}>GO</Text>
          </Tap>
        ) : (
          <View style={styles.disc}>
            <Edge radius={radius.full} strong />
            <Knot size={46} />
          </View>
        )}
      </View>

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
          rotation={rotationOf(table, phase.position)}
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

const useStyles = makeStyles(({ colors, radius, space, type }) => ({
  screen: { flex: 1, backgroundColor: colors.bgSunken },
  seat: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    padding: space[4],
    overflow: 'hidden',
    borderRadius: radius.md,
    backgroundColor: colors.bgSurface,
  },
  seatTaken: { backgroundColor: colors.bgRaised },
  seatOff: { opacity: 0.38 },
  name: { maxWidth: '100%', fontFamily: type.displayM.fontFamily, fontSize: 26, lineHeight: 30, color: colors.textPrimary },
  add: { marginTop: space[1] },
  hub: { position: 'absolute', top: '50%', left: '50%', width: HUB, height: HUB, marginTop: -HUB / 2, marginLeft: -HUB / 2, zIndex: 5 },
  // Beside the disc, ringed in the table's colour so it reads as its own button
  back: {
    position: 'absolute',
    right: HUB + space[2],
    top: (HUB - 36 - 6) / 2,
    padding: 3,
    borderRadius: radius.full,
    backgroundColor: colors.bgSunken,
  },
  backButton: { borderRadius: radius.full },
  disc: {
    width: HUB,
    height: HUB,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
    backgroundColor: colors.bgRaised,
    // The table's own colour round it, so the disc sits in a notch of every seat it touches
    outlineWidth: 4,
    outlineStyle: 'solid',
    outlineColor: colors.bgSunken,
  },
  go: { backgroundColor: colors.accent },
  goWord: { fontFamily: type.life.fontFamily, fontSize: 24, lineHeight: 28, letterSpacing: 0.5, color: colors.textInverse },
}));
