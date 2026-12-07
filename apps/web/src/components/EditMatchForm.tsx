import { useState, type FormEvent } from 'react';

import type { CreateMatchRequest, Deck, Match, Player } from '../services/api';
import { Avatar, Button, Chip, Section, Sheet, TextField, avatarSrc } from '../ui';
import { Select } from './me/Select';

interface EditMatchFormProps {
  onSubmit: (match: Partial<CreateMatchRequest>) => Promise<void>;
  onCancel: () => void;
  players: Player[];
  decks: Deck[];
  initialData: Match;
}

const MIN_PLAYERS = 3;
const MAX_PLAYERS = 6;

/** Admin: who played a recorded game, with which decks, who won, and when. */
function EditMatchForm({ onSubmit, onCancel, players, decks, initialData }: EditMatchFormProps) {
  const [selected, setSelected] = useState<string[]>(() => initialData.players.map((seat) => seat.player_id));
  const [deckOf, setDeckOf] = useState<Record<string, string>>(() =>
    Object.fromEntries(initialData.players.map((seat) => [seat.player_id, seat.deck_id])),
  );
  const [winnerId, setWinnerId] = useState(initialData.winner_player_id);
  const [matchDate, setMatchDate] = useState(initialData.match_date.split('T')[0]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

  const toggle = (playerId: string) => {
    if (selected.includes(playerId)) {
      setSelected(selected.filter((id) => id !== playerId));
      setDeckOf((before) => Object.fromEntries(Object.entries(before).filter(([id]) => id !== playerId)));
      if (winnerId === playerId) setWinnerId('');
    } else if (selected.length < MAX_PLAYERS) {
      setSelected([...selected, playerId]);
    }
  };

  const person = (playerId: string) => players.find((player) => player.id === playerId);
  const decksOf = (playerId: string) => decks.filter((deck) => deck.player_id === playerId && !deck.disabled);

  const enough = selected.length >= MIN_PLAYERS;
  const valid = enough && selected.length <= MAX_PLAYERS && selected.every((id) => deckOf[id]) && Boolean(winnerId) && selected.includes(winnerId);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!valid) {
      setError('Choose the players, their decks and the winner');
      return;
    }
    setError('');
    setIsSubmitting(true);
    try {
      await onSubmit({
        player_deck_pairs: selected.map((playerId) => ({ player_id: playerId, deck_id: deckOf[playerId] })),
        winner_player_id: winnerId,
        winner_deck_id: deckOf[winnerId],
        match_date: matchDate,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the game');
      setIsSubmitting(false);
    }
  };

  return (
    <Sheet open onClose={onCancel} title="Edit game">
      <form onSubmit={submit} noValidate>
        <Section title="Players" aside={`${selected.length} of ${MAX_PLAYERS}`} className="mt-2">
          <div className="flex flex-wrap gap-2">
            {[...players]
              .sort((a, b) => a.name.localeCompare(b.name))
              .map((player) => (
                <Chip key={player.id} on={selected.includes(player.id!)} onClick={() => toggle(player.id!)}>
                  {player.name}
                </Chip>
              ))}
          </div>
        </Section>

        {enough && (
          <Section title="Decks">
            <div className="flex flex-col gap-3.5">
              {selected.map((playerId) => {
                const player = person(playerId);
                const name = player?.name ?? '';
                return (
                  <div key={playerId}>
                    <div className="mb-1.5 flex items-center gap-2">
                      <Avatar name={name} src={avatarSrc(player?.custom_avatar, player?.picture)} size="s" decorative />
                      <span className="min-w-0 flex-1 truncate type-title">{name}</span>
                      <Chip icon={winnerId === playerId ? 'crown' : undefined} on={winnerId === playerId} onClick={() => setWinnerId(playerId)}>
                        Winner
                      </Chip>
                    </div>
                    <Select
                      aria-label={`${name}'s deck`}
                      value={deckOf[playerId] || ''}
                      onChange={(event) => setDeckOf({ ...deckOf, [playerId]: event.target.value })}
                      disabled={isSubmitting}
                    >
                      <option value="">Choose a deck</option>
                      {decksOf(playerId).map((deck) => (
                        <option key={deck.id} value={deck.id}>
                          {deck.name} ({deck.commander})
                        </option>
                      ))}
                    </Select>
                  </div>
                );
              })}
            </div>
          </Section>
        )}

        {enough && (
          <TextField
            fieldClassName="mt-6"
            className="me-date"
            label="Date"
            type="date"
            value={matchDate}
            onChange={(event) => setMatchDate(event.target.value)}
            disabled={isSubmitting}
          />
        )}

        {error && (
          <p className="mt-3.5 type-body-s text-signal-loss" role="alert">
            {error}
          </p>
        )}

        <Button type="submit" block className="mt-5" disabled={!valid || isSubmitting}>
          Save
        </Button>
      </form>
    </Sheet>
  );
}

export default EditMatchForm;
