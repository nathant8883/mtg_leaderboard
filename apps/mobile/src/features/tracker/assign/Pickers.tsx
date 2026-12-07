/** Player, guest, deck, borrow and quick-deck pickers for one seat */
import type { CommanderCard } from '@podpal/api-client';
import type { PlayerSlot, SeatRotation } from '@podpal/core';
import { legacyColors as colors, legacyFontSizes as fontSizes, legacyRadii as radii, legacySpacing as spacing } from '@podpal/tokens';
import { Image } from 'expo-image';
import { ArrowLeftRight, Plus } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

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
  ColorPips,
  DeckTile,
  PickerLoading,
  PickerMessage,
  PickerScreen,
  PlayerTile,
  TileGrid,
} from '@/features/tracker/assign/pickerParts';
import { Overlay, PillButton, Title, trackerColors } from '@/features/tracker/components/primitives';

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
    <PickerScreen seat={seat} rotation={rotation} title={`Player ${seat}`} onBack={onBack} action={onGuest ? { label: '+ Guest', onPress: onGuest } : undefined}>
      {loading ? (
        <PickerLoading />
      ) : failed && players.length === 0 ? (
        <PickerMessage text="Couldn't load players">
          <PillButton label="Retry" onPress={onRetry} />
        </PickerMessage>
      ) : players.length === 0 ? (
        <PickerMessage text="No players in this pod" />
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

export function GuestNameForm({
  rotation,
  onCreated,
  onBack,
}: {
  rotation: SeatRotation;
  onCreated: (guest: { id: string; name: string }) => void;
  onBack: () => void;
}) {
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async () => {
    const trimmed = name.trim();
    if (!trimmed || busy) return;
    setBusy(true);
    setError('');
    try {
      const guest = await createGuest(trimmed);
      onCreated({ id: guest.id, name: guest.name });
    } catch (e) {
      setError(errorMessage(e, 'Could not add guest'));
      setBusy(false);
    }
  };

  return (
    <Overlay rotation={rotation} onDismiss={onBack}>
      <Title>Guest</Title>
      <TextInput
        value={name}
        onChangeText={setName}
        placeholder="Name"
        placeholderTextColor={colors.textFaint}
        autoFocus
        returnKeyType="done"
        onSubmitEditing={() => void submit()}
        style={styles.input}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <View style={styles.row}>
        <PillButton label="Back" onPress={onBack} style={styles.grow} />
        <PillButton label="Add" tone="primary" onPress={() => void submit()} disabled={!name.trim() || busy} style={styles.grow} />
      </View>
    </Overlay>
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
  const [mode, setMode] = useState<'decks' | 'quick' | 'borrow'>('decks');
  const ownDecks = useMemo(() => decks.filter((d) => d.player_id === player.id), [decks, player.id]);

  // A single deck is picked automatically, as on web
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
        seat={seat}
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
      <PickerScreen seat={seat} rotation={rotation} title={player.name} onBack={onBack}>
        {loading ? (
          <PickerLoading />
        ) : (
          <TileGrid>
            {ownDecks.map((deck) => (
              <DeckTile key={deck.id} deck={deck} onPress={() => onSelect(deck)} />
            ))}
            <ActionTile label="Quick Add" icon={<Plus color={colors.textBody} size={28} />} onPress={() => setMode('quick')} />
            <ActionTile label="Borrow" icon={<ArrowLeftRight color={colors.textBody} size={28} />} onPress={() => setMode('borrow')} />
          </TileGrid>
        )}
      </PickerScreen>
      {mode === 'quick' && (
        <QuickDeckForm
          rotation={rotation}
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
  seat,
  rotation,
  borrowerId,
  decks,
  players,
  assignedDeckIds,
  onSelect,
  onBack,
}: SeatProps & {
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
      <PickerScreen key={owner.id} seat={seat} rotation={rotation} title={`${owner.name}'s Decks`} onBack={() => setOwner(null)}>
        <TileGrid>
          {ownerDecks.map((deck) => (
            <DeckTile key={deck.id} deck={deck} disabled={assignedDeckIds.includes(deck.id)} onPress={() => onSelect(deck, owner)} />
          ))}
        </TileGrid>
      </PickerScreen>
    );
  }

  return (
    <PickerScreen key="owners" seat={seat} rotation={rotation} title="Borrow a Deck" onBack={onBack}>
      {owners.length === 0 ? (
        <PickerMessage text="No decks to borrow" />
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

function QuickDeckForm({
  rotation,
  player,
  onCreated,
  onCancel,
}: {
  rotation: SeatRotation;
  player: { id: string; name: string };
  onCreated: (deck: Deck) => void;
  onCancel: () => void;
}) {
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

  const submit = async () => {
    if (!name.trim() || !query.trim() || busy) return;
    setBusy(true);
    setError('');
    try {
      onCreated(await createQuickDeck(player.id, name.trim(), (commander?.name ?? query).trim()));
    } catch (e) {
      setError(errorMessage(e, 'Could not create deck'));
      setBusy(false);
    }
  };

  const showResults = !commander && query.trim().length >= 2;

  return (
    <Overlay rotation={rotation} onDismiss={onCancel} panelStyle={styles.quickPanel}>
      <Title>Quick Add · {player.name}</Title>
      <View style={styles.row}>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Deck name"
          placeholderTextColor={colors.textFaint}
          autoFocus
          style={[styles.input, styles.grow]}
        />
        <TextInput
          value={query}
          onChangeText={(text) => {
            setQuery(text);
            setCommander(null);
          }}
          placeholder="Commander"
          placeholderTextColor={colors.textFaint}
          autoCorrect={false}
          style={[styles.input, styles.grow]}
        />
      </View>
      {showResults && (
        <ScrollView style={styles.results} keyboardShouldPersistTaps="handled">
          {searching && results.length === 0 ? <ActivityIndicator color={colors.primary} /> : null}
          {results.map((card) => (
            <Pressable
              key={card.name}
              onPress={() => {
                setCommander(card);
                setQuery(card.name);
                setResults([]);
              }}
              accessibilityRole="button"
              style={({ pressed }) => [styles.result, pressed && styles.resultPressed]}
            >
              <Image source={card.image_small} style={styles.resultImg} contentFit="cover" />
              <Text style={styles.resultName} numberOfLines={1}>
                {card.name}
              </Text>
              <ColorPips colors={card.color_identity} size={12} />
            </Pressable>
          ))}
        </ScrollView>
      )}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <View style={styles.row}>
        <PillButton label="Cancel" onPress={onCancel} style={styles.grow} />
        <PillButton
          label="Create"
          tone="primary"
          onPress={() => void submit()}
          disabled={!name.trim() || !query.trim() || busy}
          style={styles.grow}
        />
      </View>
    </Overlay>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.md },
  // minWidth: a text field in a row gives way in a form turned to a short side
  grow: { flex: 1, minWidth: 0 },
  input: {
    minHeight: 48,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.md,
    backgroundColor: trackerColors.raised,
    borderWidth: 1,
    borderColor: trackerColors.raisedBorder,
    color: colors.text,
    fontSize: fontSizes.md,
  },
  error: { color: colors.danger, fontSize: fontSizes.sm },
  quickPanel: { maxWidth: 640 },
  results: { maxHeight: 160 },
  result: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xs, paddingHorizontal: spacing.sm, borderRadius: radii.sm },
  resultPressed: { backgroundColor: trackerColors.raised },
  resultImg: { width: 40, height: 30, borderRadius: 4 },
  resultName: { flex: 1, color: colors.text, fontSize: fontSizes.sm },
});
