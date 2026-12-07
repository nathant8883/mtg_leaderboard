/** Seat assignment on the table grid (port of web's PlayerAssignment) */
import { getSeatColor, tableSlots, type Facing, type PlayerSlot } from '@podpal/core';
import { legacyColors as colors, legacyFontSizes as fontSizes, legacySpacing as spacing } from '@podpal/tokens';
import { ArrowLeft, Plus } from 'lucide-react-native';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { usePodData, type Deck, type Player } from '@/features/tracker/assign/podData';
import { DeckPicker, GuestNameForm, PlayerPicker } from '@/features/tracker/assign/Pickers';
import { CenterButton } from '@/features/tracker/components/CenterButton';
import { FILL, trackerColors } from '@/features/tracker/components/primitives';
import { SeatBackground } from '@/features/tracker/components/SeatBackground';
import { TableGrid } from '@/features/tracker/components/TableGrid';
import { rotationOf, tableLayout } from '@/features/tracker/layout';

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
      <TableGrid
        table={table}
        renderSeat={({ position }) => {
          const slot = slots[position - 1];
          const disabled = !slot.playerId && ready;
          return (
            <Pressable
              onPress={() => openSlot(position)}
              disabled={disabled}
              accessibilityRole="button"
              accessibilityLabel={slot.playerId ? slot.playerName : `Seat ${position}`}
              style={[styles.slot, disabled && styles.slotDisabled]}
            >
              {slot.playerId ? (
                <SeatBackground position={position} />
              ) : (
                <View style={[styles.emptyBorder, { borderColor: getSeatColor(position).primary }]} />
              )}
              {slot.playerId ? (
                <View style={styles.slotContent}>
                  <Text style={styles.slotName} numberOfLines={1}>
                    {slot.playerName}
                  </Text>
                  <Text style={styles.slotDeck} numberOfLines={1}>
                    {slot.deckName}
                  </Text>
                  {slot.borrowedFromPlayerName ? (
                    <Text style={styles.borrowed} numberOfLines={1}>
                      Borrowed from {slot.borrowedFromPlayerName}
                    </Text>
                  ) : null}
                  {slot.isGuest ? <Text style={styles.guest}>Guest</Text> : null}
                </View>
              ) : (
                <Plus color={colors.text} size={48} opacity={disabled ? 0.3 : 0.8} />
              )}
            </Pressable>
          );
        }}
      />

      <CenterButton
        label={ready ? 'Start game' : 'Back'}
        tone={ready ? 'ready' : 'default'}
        onPress={() => (ready ? onComplete(slots) : onBack())}
      >
        {ready ? <Text style={styles.go}>GO</Text> : <ArrowLeft color={colors.text} size={30} />}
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

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#000' },
  slot: { flex: 1, borderRadius: 16, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  slotDisabled: { opacity: 0.4 },
  emptyBorder: {
    ...FILL,
    borderRadius: 16,
    borderWidth: 2,
    borderStyle: 'dashed',
    backgroundColor: trackerColors.panel,
  },
  slotContent: { alignItems: 'center', paddingHorizontal: spacing.lg, gap: 2 },
  slotName: { color: colors.text, fontSize: 26, fontWeight: '800', textShadowColor: 'rgba(0,0,0,0.4)', textShadowRadius: 6 },
  slotDeck: { color: colors.text, fontSize: fontSizes.sm, opacity: 0.85 },
  borrowed: { color: trackerColors.amber, fontSize: fontSizes.xs },
  guest: {
    color: colors.text,
    fontSize: 11,
    marginTop: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: 'rgba(0,0,0,0.3)',
    overflow: 'hidden',
  },
  go: { color: colors.text, fontSize: 24, fontWeight: '900' },
});
