/** Change a recorded game: who played, with which deck, who won, and the day. Two to six players. */
import type { MatchResponse, UpdateMatchRequest } from '@podpal/api-client';
import { decksGetAllDecksOptions, playersGetAllPlayersOptions } from '@podpal/api-client/query';
import { buildMatchEdit, gameWinner, parseDay } from '@podpal/core';
import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { LoadingBlock } from '@/features/events/parts';
import { makeStyles } from '@/theme';
import { Avatar, avatarSrc, Button, Chip, EmptyState, Field, Sheet, Text, TextField } from '@/ui';

const MIN_PLAYERS = 2;
const MAX_PLAYERS = 6;

interface Choice {
  id: string;
  name: string;
  photo: string[];
}

export interface GameEditSheetProps {
  /** The recorded game to change. */
  match: MatchResponse;
  onClose: () => void;
  /**
   * Called with only what changed (`buildMatchEdit`); an empty object when nothing did. Rejects
   * with the reason when the game could not be saved: the sheet stays open and shows it.
   */
  onSubmit: (edit: UpdateMatchRequest) => Promise<void>;
}

export function GameEditSheet({ match, onClose, onSubmit }: GameEditSheetProps) {
  const styles = useStyles();
  const players = useQuery(playersGetAllPlayersOptions());
  const decks = useQuery(decksGetAllDecksOptions());

  const [selected, setSelected] = useState<string[]>(() => match.players.map((seat) => seat.player_id));
  const [deckOf, setDeckOf] = useState<Record<string, string>>(() => Object.fromEntries(match.players.map((seat) => [seat.player_id, seat.deck_id])));
  const [winnerId, setWinnerId] = useState(() => gameWinner(match)?.player_id ?? '');
  const [matchDate, setMatchDate] = useState(() => match.match_date.slice(0, 10));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // The pod's players by name, then anyone in the game who has since left the list
  const choices = useMemo<Choice[]>(() => {
    const listed = (players.data ?? [])
      .map((player) => ({ id: player.id, name: player.name, photo: avatarSrc(player.custom_avatar, player.picture) }))
      .sort((a, b) => a.name.localeCompare(b.name));
    const known = new Set(listed.map((choice) => choice.id));
    const recorded = match.players
      .filter((seat) => !known.has(seat.player_id))
      .map((seat) => ({ id: seat.player_id, name: seat.player_name, photo: [] }));
    return [...listed, ...recorded];
  }, [players.data, match]);

  /** A player's decks that can be played, and the deck recorded for them even if it no longer can. */
  const decksFor = (playerId: string): { id: string; name: string }[] => {
    const own = (decks.data ?? [])
      .filter((deck) => deck.player_id === playerId && !deck.disabled)
      .map((deck) => ({ id: deck.id, name: deck.name }));
    const seat = match.players.find((candidate) => candidate.player_id === playerId);
    if (seat && !own.some((deck) => deck.id === seat.deck_id)) own.unshift({ id: seat.deck_id, name: seat.deck_name });
    return own;
  };

  const full = selected.length >= MAX_PLAYERS;

  const togglePlayer = (playerId: string) => {
    if (selected.includes(playerId)) {
      setSelected(selected.filter((id) => id !== playerId));
      setDeckOf(({ [playerId]: _dropped, ...rest }) => rest);
      if (winnerId === playerId) setWinnerId('');
    } else if (!full) {
      setSelected([...selected, playerId]);
    }
  };

  const dateValid = /^\d{4}-\d{2}-\d{2}$/.test(matchDate) && parseDay(matchDate) !== null;
  const valid =
    selected.length >= MIN_PLAYERS && selected.length <= MAX_PLAYERS && selected.every((id) => deckOf[id]) && selected.includes(winnerId) && dateValid;

  const save = async () => {
    if (!valid || submitting) return;
    setError('');
    setSubmitting(true);
    const pairs = selected.map((player_id) => ({ player_id, deck_id: deckOf[player_id] }));
    try {
      await onSubmit(buildMatchEdit(match, { pairs, winner_player_id: winnerId, match_date: matchDate }) as UpdateMatchRequest);
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : 'Could not save the game');
      setSubmitting(false);
    }
  };

  const nameOf = (playerId: string) => choices.find((choice) => choice.id === playerId)?.name ?? '';
  const photoOf = (playerId: string) => choices.find((choice) => choice.id === playerId)?.photo ?? [];
  const loading = players.isPending || decks.isPending;

  return (
    <Sheet open onClose={onClose} title="Edit game" contentStyle={styles.form}>
      {loading ? (
        <LoadingBlock />
      ) : choices.length === 0 ? (
        <EmptyState icon="users" title="No players yet" />
      ) : (
        <Field label="Players">
          <View style={styles.players}>
            {choices.map((choice) => {
              const on = selected.includes(choice.id);
              return (
                <Chip key={choice.id} on={on} disabled={submitting || (!on && full)} onPress={() => togglePlayer(choice.id)}>
                  {choice.name}
                </Chip>
              );
            })}
          </View>
        </Field>
      )}

      {!loading && selected.length >= MIN_PLAYERS ? (
        <Field label="Decks and winner">
          <View style={styles.seats}>
            {selected.map((playerId) => {
              const options = decksFor(playerId);
              const won = winnerId === playerId;
              return (
                <View key={playerId} style={styles.seat}>
                  <View style={styles.who}>
                    <Avatar name={nameOf(playerId)} src={photoOf(playerId)} size="s" decorative />
                    <Text variant="title" numberOfLines={1} style={styles.name}>
                      {nameOf(playerId)}
                    </Text>
                    <Chip variant={won ? 'accent' : 'default'} icon="crown" disabled={submitting} onPress={() => setWinnerId(playerId)}>
                      Winner
                    </Chip>
                  </View>
                  {options.length === 0 ? (
                    <Text variant="bodyS" color="textTertiary">
                      No decks
                    </Text>
                  ) : (
                    <View style={styles.players} accessibilityRole="radiogroup" accessibilityLabel={`${nameOf(playerId)}'s deck`}>
                      {options.map((deck) => (
                        <Chip
                          key={deck.id}
                          on={deckOf[playerId] === deck.id}
                          disabled={submitting}
                          onPress={() => setDeckOf({ ...deckOf, [playerId]: deck.id })}
                        >
                          {deck.name}
                        </Chip>
                      ))}
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        </Field>
      ) : null}

      {!loading && selected.length >= MIN_PLAYERS ? (
        <TextField
          label="Date"
          value={matchDate}
          onChangeText={setMatchDate}
          placeholder="2026-12-04"
          keyboardType="numbers-and-punctuation"
          autoCorrect={false}
          maxLength={10}
          invalid={!dateValid}
          editable={!submitting}
        />
      ) : null}

      {error ? (
        <Text variant="bodyS" color="signalLoss" accessibilityRole="alert">
          {error}
        </Text>
      ) : null}

      <View style={styles.actions}>
        <Button variant="secondary" onPress={onClose} disabled={submitting} style={styles.action}>
          Cancel
        </Button>
        <Button onPress={() => void save()} disabled={!valid} loading={submitting} style={styles.action}>
          Save
        </Button>
      </View>
    </Sheet>
  );
}

const useStyles = makeStyles(({ space }) => ({
  form: { gap: space[5], paddingTop: space[2] },
  players: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  seats: { gap: space[4] },
  seat: { gap: space[2] },
  who: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  name: { flex: 1, minWidth: 0 },
  actions: { flexDirection: 'row', gap: space[3] },
  action: { flex: 1 },
}));
