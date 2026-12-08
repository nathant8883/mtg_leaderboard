/** A seat of the game being edited: who sat there and with which deck, their own or borrowed. */
import type { DeckResponse } from '@podpal/api-client';
import { playersGetPlayerDetailOptions } from '@podpal/api-client/query';
import type { AdminSeat } from '@podpal/core';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { DangerRow } from '@/features/admin/parts';
import { makeStyles, useTheme } from '@/theme';
import { ArtThumb, Avatar, Button, Group, Icon, Press, Row, Segmented, Sheet, Text } from '@/ui';

export interface SeatPerson {
  id: string;
  name: string;
  photo: readonly string[];
}

export interface SeatSheetProps {
  /** The seat's index; the number of seats to add one. Null when closed. */
  index: number | null;
  /** The seat as it stands; null for a new one. */
  seat: AdminSeat | null;
  people: readonly SeatPerson[];
  decks: readonly DeckResponse[];
  /** Players in the other seats: a new seat is for someone else. */
  seated: readonly string[];
  onClose: () => void;
  onDone: (seat: AdminSeat) => void;
  onRemove: () => void;
}

type Source = 'own' | 'borrowed';

/** A deck as the sheet lists it. */
type SeatDeck = Pick<DeckResponse, 'id' | 'name' | 'player_id' | 'commander_image_url' | 'disabled'>;

interface Opened {
  index: number;
  seat: AdminSeat | null;
}

export function SeatSheet({ index, seat, people, decks, seated, onClose, onDone, onRemove }: SeatSheetProps) {
  const styles = useStyles();
  const { colors } = useTheme();
  // What it was opened on: kept while it slides away
  const [opened, setOpened] = useState<Opened | null>(null);
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [deckId, setDeckId] = useState<string | null>(null);
  const [source, setSource] = useState<Source>('own');
  const [wasOpen, setWasOpen] = useState(false);
  if ((index != null) !== wasOpen) setWasOpen(index != null);
  if (index != null && (!wasOpen || opened == null || opened.index !== index || opened.seat !== seat)) {
    // Each opening starts from the seat as it stands
    setOpened({ index, seat });
    setPlayerId(seat?.player_id ?? null);
    setDeckId(seat?.deck_id || null);
    setSource(seat?.borrowed_from_player_id ? 'borrowed' : 'own');
  }

  const current = opened?.seat ?? null;
  const isNew = opened != null && current == null;
  const names = new Map(people.map((one) => [one.id, one.name]));
  if (current?.borrowed_from_player_id && current.borrowed_from_player_name) names.set(current.borrowed_from_player_id, current.borrowed_from_player_name);
  const ownerName = (id: string) => names.get(id) ?? '';
  // A new seat is for someone not at the table yet
  const choices = isNew ? people.filter((one) => !seated.includes(one.id)) : people;
  const person = people.find((one) => one.id === playerId) ?? null;

  // Decks that can be played, and the one the seat has even if it is retired or not in this pod
  const known: SeatDeck[] = [...decks];
  if (current?.deck_id && !decks.some((deck) => deck.id === current.deck_id)) {
    known.push({
      id: current.deck_id,
      name: current.deck_name,
      player_id: current.borrowed_from_player_id ?? current.player_id,
      commander_image_url: current.commander_image_url ?? null,
      disabled: false,
    });
  }
  // A player of another pod: their decks are not in the list, so they are asked for
  const hasOwn = known.some((deck) => deck.player_id === playerId);
  const theirs = useQuery({
    ...playersGetPlayerDetailOptions({ path: { player_id: playerId ?? '' } }),
    enabled: index != null && !!playerId && !hasOwn,
  });
  if (playerId && !hasOwn) {
    for (const deck of theirs.data?.decks ?? []) {
      if (!known.some((one) => one.id === deck.deck_id)) {
        known.push({ id: deck.deck_id, name: deck.deck_name, player_id: playerId, commander_image_url: deck.commander_image_url, disabled: deck.disabled });
      }
    }
  }
  const playable = known.filter((deck) => !deck.disabled || deck.id === deckId || deck.id === current?.deck_id);
  const own = playable.filter((deck) => deck.player_id === playerId).sort((a, b) => a.name.localeCompare(b.name));
  // Borrowed from someone at hand: the players in the rail
  const borrowed = playable
    .filter((deck) => deck.player_id !== playerId && (names.has(deck.player_id) || deck.id === deckId))
    .sort((a, b) => ownerName(a.player_id).localeCompare(ownerName(b.player_id)) || a.name.localeCompare(b.name));
  const listed = source === 'own' ? own : borrowed;

  const choosePlayer = (id: string) => {
    if (id === playerId) return;
    setPlayerId(id);
    // Back to who sat there: their deck comes back too
    if (current && id === current.player_id) {
      setDeckId(current.deck_id || null);
      setSource(current.borrowed_from_player_id ? 'borrowed' : 'own');
      return;
    }
    // A borrowed deck stays with the seat unless it is the new player's own
    const kept = known.find((deck) => deck.id === deckId);
    if (source === 'borrowed' && kept && kept.player_id !== id) return;
    const theirs = playable.filter((deck) => deck.player_id === id);
    setSource('own');
    setDeckId(theirs.length === 1 ? theirs[0].id : null);
  };

  const done = () => {
    if (!person) {
      onClose();
      return;
    }
    const deck = known.find((one) => one.id === deckId);
    const lender = deck && deck.player_id !== person.id ? deck.player_id : null;
    onDone({
      player_id: person.id,
      player_name: person.name,
      deck_id: deck?.id ?? '',
      deck_name: deck?.name ?? '',
      commander_image_url: deck?.commander_image_url ?? null,
      borrowed_from_player_id: lender,
      borrowed_from_player_name: lender ? ownerName(lender) || null : null,
    });
  };

  return (
    <Sheet
      open={index != null}
      onClose={onClose}
      title={opened ? `Seat ${opened.index + 1}` : 'Seat'}
      action={
        <Button size="s" style={styles.done} onPress={done}>
          Done
        </Button>
      }
    >
      <View style={styles.body}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.rail}
          contentContainerStyle={styles.railContent}
          accessibilityLabel="Player"
        >
          {choices.map((one) => {
            const on = one.id === playerId;
            return (
              <Press key={one.id} label={one.name} state={{ selected: on }} onPress={() => choosePlayer(one.id)} style={styles.pick}>
                <View style={[styles.ring, on && { borderColor: colors.accent }]}>
                  <Avatar name={one.name} src={one.photo} decorative />
                </View>
                <Text style={[styles.pickName, { color: on ? colors.textPrimary : colors.textSecondary }]} numberOfLines={1}>
                  {one.name}
                </Text>
              </Press>
            );
          })}
        </ScrollView>

        {person ? (
          <>
            <Segmented
              options={[
                { value: 'own', label: `${person.name}'s decks` },
                { value: 'borrowed', label: 'Borrowed' },
              ]}
              value={source}
              onChange={setSource}
              label="Decks"
              style={styles.source}
            />
            {listed.length > 0 ? (
              <Group style={styles.group}>
                {listed.map((deck) => (
                  <Row
                    key={deck.id}
                    leading={<ArtThumb src={deck.commander_image_url} />}
                    title={deck.name}
                    sub={source === 'borrowed' ? ownerName(deck.player_id) : undefined}
                    trailing={deck.id === deckId ? <Icon name="check" size={22} color={colors.accent} /> : undefined}
                    onPress={() => setDeckId(deck.id)}
                    accessibilityLabel={deck.name}
                  />
                ))}
              </Group>
            ) : null}
          </>
        ) : null}

        {isNew || !opened ? null : (
          <DangerRow onPress={onRemove} style={[styles.group, styles.remove]}>
            Remove from game
          </DangerRow>
        )}
      </View>
    </Sheet>
  );
}

const useStyles = makeStyles(({ colors, radius, space, type }) => ({
  body: { paddingBottom: space[2] },
  done: { minWidth: 64 },
  rail: { marginHorizontal: -space.gutter, flexGrow: 0 },
  railContent: { gap: 14, paddingHorizontal: space.gutter, paddingVertical: 2 },
  pick: { width: 56, alignItems: 'center', gap: 6 },
  pickName: { fontFamily: type.body.fontFamily, fontSize: 12, lineHeight: 15 },
  ring: { padding: 2, borderRadius: radius.full, borderWidth: 2, borderColor: 'transparent' },
  source: { marginTop: space[5] },
  group: { marginTop: space[3], backgroundColor: colors.bgRaised },
  remove: { marginTop: 14 },
}));
