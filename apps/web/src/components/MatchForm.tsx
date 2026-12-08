import { toLocalDateString } from '@podpal/core';
import { useId, useMemo, useState, type FormEvent } from 'react';

import type { CreateMatchRequest, Deck, Player } from '../services/api';
import { Avatar, avatarSrc, Button, Chip, EmptyState, Field, Select, Sheet, TextField } from '../ui';

const MIN_PLAYERS = 2;
const MAX_PLAYERS = 6;

interface MatchFormProps {
  onCancel: () => void;
  /** The pod's players and decks to choose from. */
  players: Player[];
  decks: Deck[];
  /** Rejects with the reason when the game could not be recorded; the form stays open and shows it. */
  onSubmit: (match: CreateMatchRequest) => Promise<void>;
}

interface Choice {
  id: string;
  name: string;
  photo: string | null;
}

/**
 * Record a finished game: who played, with which deck, who won, and the day. Two to six
 * players. (A recorded game is edited on the admin's Edit game page.)
 */
function MatchForm({ onCancel, players, decks, onSubmit }: MatchFormProps) {
  const formId = useId();

  const [selected, setSelected] = useState<string[]>([]);
  const [deckOf, setDeckOf] = useState<Record<string, string>>({});
  const [winnerId, setWinnerId] = useState('');
  const [matchDate, setMatchDate] = useState(() => toLocalDateString());
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // The pod's players by name
  const choices = useMemo<Choice[]>(
    () =>
      players
        .filter((player): player is Player & { id: string } => Boolean(player.id))
        .map((player) => ({ id: player.id, name: player.name, photo: avatarSrc(player.custom_avatar, player.picture) }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [players],
  );

  /** A player's decks that can be played. */
  const decksFor = (playerId: string): { id: string; label: string }[] =>
    decks
      .filter((deck) => deck.player_id === playerId && !deck.disabled && deck.id)
      .map((deck) => ({ id: deck.id!, label: `${deck.name} (${deck.commander})${deck.is_quick_deck ? ', quick deck' : ''}` }));

  const full = selected.length >= MAX_PLAYERS;

  const togglePlayer = (playerId: string) => {
    if (selected.includes(playerId)) {
      setSelected(selected.filter((id) => id !== playerId));
      setDeckOf((before) => Object.fromEntries(Object.entries(before).filter(([id]) => id !== playerId)));
      if (winnerId === playerId) setWinnerId('');
    } else if (!full) {
      setSelected([...selected, playerId]);
    }
  };

  const valid =
    selected.length >= MIN_PLAYERS &&
    selected.length <= MAX_PLAYERS &&
    selected.every((id) => deckOf[id]) &&
    selected.includes(winnerId) &&
    Boolean(matchDate);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!valid || submitting) return;

    setError('');
    setSubmitting(true);
    const pairs = selected.map((player_id) => ({ player_id, deck_id: deckOf[player_id] }));
    try {
      await onSubmit({
        player_deck_pairs: pairs,
        winner_player_id: winnerId,
        winner_deck_id: deckOf[winnerId],
        match_date: matchDate,
      });
    } catch {
      setError('Could not record the game');
      setSubmitting(false);
    }
  };

  const nameOf = (playerId: string) => choices.find((choice) => choice.id === playerId)?.name ?? '';
  const photoOf = (playerId: string) => choices.find((choice) => choice.id === playerId)?.photo ?? null;

  return (
    <Sheet open onClose={onCancel} title="Record a game">
      <form onSubmit={handleSubmit} className="games-form">
        {choices.length === 0 ? (
          <EmptyState icon="users" title="No players yet" />
        ) : (
          <Field label="Players">
            <div className="games-form__players">
              {choices.map((choice) => {
                const on = selected.includes(choice.id);
                return (
                  <Chip
                    key={choice.id}
                    className="h-9 pl-1.5 pr-3"
                    on={on}
                    disabled={submitting || (!on && full)}
                    onClick={() => togglePlayer(choice.id)}
                  >
                    <Avatar name={choice.name} src={choice.photo} size={24} decorative />
                    {choice.name}
                  </Chip>
                );
              })}
            </div>
          </Field>
        )}

        {selected.length >= MIN_PLAYERS && (
          <Field label="Decks and winner">
            <div className="games-form__seats">
              {selected.map((playerId) => {
                const options = decksFor(playerId);
                const selectId = `${formId}-deck-${playerId}`;
                const won = winnerId === playerId;
                return (
                  <div key={playerId} className="games-form__seat">
                    <div className="games-form__who">
                      <Avatar name={nameOf(playerId)} src={photoOf(playerId)} size="s" decorative />
                      <label htmlFor={selectId} className="games-form__name">
                        {nameOf(playerId)}
                      </label>
                      <Chip
                        className="h-9 px-3"
                        variant={won ? 'accent' : 'default'}
                        icon="crown"
                        aria-pressed={won}
                        disabled={submitting}
                        onClick={() => setWinnerId(playerId)}
                      >
                        Winner
                      </Chip>
                    </div>
                    <Select
                      id={selectId}
                      value={deckOf[playerId] ?? ''}
                      onChange={(event) => setDeckOf({ ...deckOf, [playerId]: event.target.value })}
                      disabled={submitting || options.length === 0}
                    >
                      <option value="">{options.length === 0 ? 'No decks' : 'Deck'}</option>
                      {options.map((deck) => (
                        <option key={deck.id} value={deck.id}>
                          {deck.label}
                        </option>
                      ))}
                    </Select>
                  </div>
                );
              })}
            </div>
          </Field>
        )}

        {selected.length >= MIN_PLAYERS && (
          <TextField
            label="Date"
            type="date"
            value={matchDate}
            onChange={(event) => setMatchDate(event.target.value)}
            disabled={submitting}
          />
        )}

        {error && (
          <p className="type-body-s text-signal-loss" role="alert">
            {error}
          </p>
        )}

        <div className="games-form__actions">
          <Button variant="secondary" onClick={onCancel} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" disabled={!valid || submitting}>
            Record game
          </Button>
        </div>
      </form>
    </Sheet>
  );
}

export default MatchForm;
