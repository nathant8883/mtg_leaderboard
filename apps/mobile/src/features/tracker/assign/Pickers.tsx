/** Player, guest, deck, borrow and quick-deck pickers for one seat */
import type { CommanderCard } from '@podpal/api-client';
import type { PlayerSlot, SeatRotation } from '@podpal/core';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, View, type TextInput } from 'react-native';

import {
  createGuest,
  createQuickDeck,
  errorMessage,
  searchCommanders,
  type Deck,
  type Player,
} from '@/features/tracker/assign/podData';
import {
  ActionTile,
  DeckTile,
  FormScreen,
  PickerLoading,
  PickerMessage,
  PickerScreen,
  PlayerTile,
  TileGrid,
} from '@/features/tracker/assign/pickerParts';
import { usePortrait } from '@/features/tracker/orientation';
import { Answers, Tap } from '@/features/tracker/parts';
import { makeStyles, useTheme } from '@/theme';
import { ArtThumb, Button, EmptyState, ManaPips, Text, TextField } from '@/ui';

interface SeatProps {
  seat: number;
  /** How far the seat is turned: its pickers and forms face the same way */
  rotation: SeatRotation;
}

export function PlayerPicker({
  seat,
  rotation,
  players,
  loading,
  failed,
  onRetry,
  assigned,
  onSelect,
  onGuest,
  onBack,
}: SeatProps & {
  players: Player[];
  loading: boolean;
  failed: boolean;
  onRetry: () => void;
  assigned: PlayerSlot[];
  onSelect: (player: Player) => void;
  /** Omitted when guests can't play (event matches) */
  onGuest?: () => void;
  onBack: () => void;
}) {
  const seatOf = useMemo(() => {
    const map = new Map<string, number>();
    assigned.forEach((slot) => slot.playerId && map.set(slot.playerId, slot.position));
    return map;
  }, [assigned]);

  return (
    <PickerScreen rotation={rotation} title={`Seat ${seat}`} onBack={onBack} action={onGuest ? { label: 'Guest', onPress: onGuest } : undefined}>
      {loading ? (
        <PickerLoading />
      ) : failed && players.length === 0 ? (
        <PickerMessage>
          <Text variant="displayS">Couldn&apos;t load players</Text>
          <Button size="s" onPress={onRetry}>
            Retry
          </Button>
        </PickerMessage>
      ) : players.length === 0 ? (
        <PickerMessage>
          <EmptyState icon="users" title="No players">
            {onGuest ? (
              <Button size="s" icon="plus" onPress={onGuest}>
                Guest
              </Button>
            ) : null}
          </EmptyState>
        </PickerMessage>
      ) : (
        <TileGrid>
          {players.map((player) => {
            const takenSeat = seatOf.get(player.id);
            return (
              <PlayerTile
                key={player.id}
                player={player}
                takenSeat={takenSeat !== seat ? takenSeat : undefined}
                onPress={() => onSelect(player)}
              />
            );
          })}
        </TileGrid>
      )}
    </PickerScreen>
  );
}

/** A guest's name, typed with the phone upright */
export function GuestNameForm({
  onCreated,
  onBack,
}: {
  onCreated: (guest: { id: string; name: string }) => void;
  onBack: () => void;
}) {
  const styles = useStyles();
  const { ready, leave } = usePortrait();
  const field = useRef<ComponentRef<typeof TextInput>>(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (ready) field.current?.focus();
  }, [ready]);

  const back = () => leave(onBack);
  const submit = async () => {
    const trimmed = name.trim();
    if (!trimmed || busy) return;
    setBusy(true);
    setError('');
    try {
      const guest = await createGuest(trimmed);
      leave(() => onCreated({ id: guest.id, name: guest.name }));
    } catch (e) {
      setError(errorMessage(e, "Couldn't add the guest"));
      setBusy(false);
    }
  };

  return (
    <FormScreen title="Guest" onBack={back}>
      <TextField
        ref={field}
        label="Name"
        value={name}
        onChangeText={setName}
        error={error || null}
        autoCorrect={false}
        disableFullscreenUI
        returnKeyType="done"
        onSubmitEditing={() => void submit()}
      />
      <Answers>
        <Button variant="secondary" onPress={back} style={styles.grow}>
          Back
        </Button>
        <Button onPress={() => void submit()} disabled={!name.trim() || busy} style={styles.grow}>
          Continue
        </Button>
      </Answers>
    </FormScreen>
  );
}

export function DeckPicker({
  seat,
  rotation,
  player,
  decks,
  players,
  loading,
  assignedDeckIds,
  onSelect,
  onBorrow,
  onDeckCreated,
  onBack,
}: SeatProps & {
  player: { id: string; name: string };
  decks: Deck[];
  players: Player[];
  loading: boolean;
  assignedDeckIds: string[];
  onSelect: (deck: Deck) => void;
  onBorrow: (deck: Deck, owner: Player) => void;
  onDeckCreated: (deck: Deck) => void;
  onBack: () => void;
}) {
  const styles = useStyles();
  const [mode, setMode] = useState<'decks' | 'quick' | 'borrow'>('decks');
  const ownDecks = useMemo(() => decks.filter((d) => d.player_id === player.id), [decks, player.id]);

  // A single deck is picked automatically
  const autoPicked = useRef(false);
  useEffect(() => {
    if (loading || autoPicked.current || ownDecks.length !== 1) return;
    autoPicked.current = true;
    const timer = setTimeout(() => onSelect(ownDecks[0]), 200);
    return () => clearTimeout(timer);
  }, [loading, ownDecks, onSelect]);

  if (mode === 'borrow') {
    return (
      <BorrowPicker
        rotation={rotation}
        borrowerId={player.id}
        decks={decks}
        players={players}
        assignedDeckIds={assignedDeckIds}
        onSelect={onBorrow}
        onBack={() => setMode('decks')}
      />
    );
  }

  return (
    <>
      <PickerScreen key={`deck-${seat}`} rotation={rotation} title={`${player.name}'s deck`} onBack={onBack}>
        {loading ? (
          <PickerLoading />
        ) : ownDecks.length === 0 ? (
          <PickerMessage>
            <EmptyState icon="deck" title="No decks">
              <View style={styles.row}>
                <Button size="s" icon="plus" onPress={() => setMode('quick')}>
                  Quick add
                </Button>
                <Button size="s" variant="secondary" icon="users" onPress={() => setMode('borrow')}>
                  Borrow
                </Button>
              </View>
            </EmptyState>
          </PickerMessage>
        ) : (
          <TileGrid>
            {ownDecks.map((deck) => (
              <DeckTile key={deck.id} deck={deck} onPress={() => onSelect(deck)} />
            ))}
            <ActionTile label="Quick add" icon="plus" onPress={() => setMode('quick')} />
            <ActionTile label="Borrow" icon="users" onPress={() => setMode('borrow')} />
          </TileGrid>
        )}
      </PickerScreen>
      {mode === 'quick' && (
        <QuickDeckForm
          player={player}
          onCreated={(deck) => {
            onDeckCreated(deck);
            onSelect(deck);
          }}
          onCancel={() => setMode('decks')}
        />
      )}
    </>
  );
}

function BorrowPicker({
  rotation,
  borrowerId,
  decks,
  players,
  assignedDeckIds,
  onSelect,
  onBack,
}: Pick<SeatProps, 'rotation'> & {
  borrowerId: string;
  decks: Deck[];
  players: Player[];
  assignedDeckIds: string[];
  onSelect: (deck: Deck, owner: Player) => void;
  onBack: () => void;
}) {
  const [owner, setOwner] = useState<Player | null>(null);

  const owners = useMemo(() => {
    const byOwner = new Map<string, Deck[]>();
    for (const deck of decks) {
      if (deck.player_id === borrowerId) continue;
      byOwner.set(deck.player_id, [...(byOwner.get(deck.player_id) ?? []), deck]);
    }
    return players
      .filter((p) => byOwner.has(p.id))
      .map((p) => ({ player: p, decks: byOwner.get(p.id)! }))
      .sort((a, b) => a.player.name.localeCompare(b.player.name));
  }, [decks, players, borrowerId]);

  if (owner) {
    const ownerDecks = owners.find((o) => o.player.id === owner.id)?.decks ?? [];
    return (
      <PickerScreen key={owner.id} rotation={rotation} title={`${owner.name}'s decks`} onBack={() => setOwner(null)}>
        <TileGrid>
          {ownerDecks.map((deck) => (
            <DeckTile key={deck.id} deck={deck} disabled={assignedDeckIds.includes(deck.id)} onPress={() => onSelect(deck, owner)} />
          ))}
        </TileGrid>
      </PickerScreen>
    );
  }

  return (
    <PickerScreen key="owners" rotation={rotation} title="Borrow from" onBack={onBack}>
      {owners.length === 0 ? (
        <PickerMessage>
          <EmptyState icon="deck" title="No decks to borrow" />
        </PickerMessage>
      ) : (
        <TileGrid>
          {owners.map(({ player }) => (
            <PlayerTile key={player.id} player={player} onPress={() => setOwner(player)} />
          ))}
        </TileGrid>
      )}
    </PickerScreen>
  );
}

const SEARCH_DEBOUNCE_MS = 300;

/** A deck made on the spot: its name and commander, typed with the phone upright */
function QuickDeckForm({
  player,
  onCreated,
  onCancel,
}: {
  player: { id: string; name: string };
  onCreated: (deck: Deck) => void;
  onCancel: () => void;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { ready, leave } = usePortrait();
  const field = useRef<ComponentRef<typeof TextInput>>(null);
  const [name, setName] = useState('');
  const [query, setQuery] = useState('');
  const [commander, setCommander] = useState<CommanderCard | null>(null);
  const [results, setResults] = useState<CommanderCard[]>([]);
  const [searching, setSearching] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Debounced commander search; a newer query discards older results
  useEffect(() => {
    const q = query.trim();
    if (commander?.name === query || q.length < 2) return;
    let stale = false;
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const found = await searchCommanders(q);
        if (!stale) setResults(found.slice(0, 8));
      } catch {
        if (!stale) setResults([]);
      } finally {
        if (!stale) setSearching(false);
      }
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [query, commander]);

  useEffect(() => {
    if (ready) field.current?.focus();
  }, [ready]);

  const cancel = () => leave(onCancel);
  const submit = async () => {
    if (!name.trim() || !query.trim() || busy) return;
    setBusy(true);
    setError('');
    try {
      const deck = await createQuickDeck(player.id, name.trim(), (commander?.name ?? query).trim());
      leave(() => onCreated(deck));
    } catch (e) {
      setError(errorMessage(e, "Couldn't create the deck"));
      setBusy(false);
    }
  };

  const showResults = !commander && query.trim().length >= 2;

  return (
    <FormScreen title={`Deck for ${player.name}`} onBack={cancel}>
      <TextField
        ref={field}
        label="Deck name"
        value={name}
        onChangeText={setName}
        disableFullscreenUI
        returnKeyType="next"
      />
      <TextField
        label="Commander"
        value={query}
        onChangeText={(text) => {
          setQuery(text);
          setCommander(null);
        }}
        autoCorrect={false}
        disableFullscreenUI
      />
      {showResults && (
        <View>
          {searching && results.length === 0 ? <ActivityIndicator color={colors.textSecondary} /> : null}
          {results.map((card) => (
            <Tap
              key={card.name}
              onPress={() => {
                setCommander(card);
                setQuery(card.name);
                setResults([]);
              }}
              accessibilityLabel={card.name}
              style={styles.result}
            >
              <ArtThumb src={card.image_small} width={40} height={30} />
              <Text variant="bodyS" numberOfLines={1} style={styles.resultName}>
                {card.name}
              </Text>
              <ManaPips colors={card.color_identity} size={12} />
            </Tap>
          ))}
        </View>
      )}
      {error ? (
        <Text variant="bodyS" color="signalLoss" accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
      <Answers>
        <Button variant="secondary" onPress={cancel} style={styles.grow}>
          Cancel
        </Button>
        <Button onPress={() => void submit()} disabled={!name.trim() || !query.trim() || busy} style={styles.grow}>
          Create
        </Button>
      </Answers>
    </FormScreen>
  );
}

const useStyles = makeStyles(({ space }) => ({
  row: { flexDirection: 'row', gap: space[2] },
  grow: { flex: 1, minWidth: 0 },
  result: { flexDirection: 'row', alignItems: 'center', gap: space[3], paddingVertical: space[1], paddingHorizontal: space[2] },
  resultName: { flex: 1, minWidth: 0 },
}));
