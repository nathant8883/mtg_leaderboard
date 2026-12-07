import { buildMatchEdit, gameWinner, toLocalDateString, type Game } from '@podpal/core';
import { useId, useMemo, useState, type FormEvent } from 'react';

import type { CreateMatchRequest, Deck, Player } from '../services/api';
import { Avatar, Button, Chip, EmptyState, Field, Icon, Sheet, TextField, avatarSrc } from '../ui';

const MIN_PLAYERS = 2;
const MAX_PLAYERS = 6;

interface MatchFormBase {
  onCancel: () => void;
  /** The pod's players and decks to choose from. */
  players: Player[];
  decks: Deck[];
}

interface RecordProps extends MatchFormBase {
  match?: undefined;
  /** Rejects with the reason when the game could not be recorded; the form stays open and shows it. */
  onSubmit: (match: CreateMatchRequest) => Promise<void>;
}

interface EditProps extends MatchFormBase {
  /** The recorded game to change. */
  match: Game;
  /** Called with only what changed (`buildMatchEdit`); an empty object when nothing did. */
  onSubmit: (edit: Partial<CreateMatchRequest>) => Promise<void>;
}

type MatchFormProps = RecordProps | EditProps;

interface Choice {
  id: string;
  name: string;
  photo: string | null;
}

/**
 * Record a finished game, or with `match` change a recorded one: who played, with which deck,
 * who won, and the day. Two to six players.
 */
function MatchForm(props: MatchFormProps) {
  const { onCancel, players, decks, match } = props;
  const formId = useId();

  const [selected, setSelected] = useState<string[]>(() => match?.players.map((seat) => seat.player_id) ?? []);
  const [deckOf, setDeckOf] = useState<Record<string, string>>(() =>
    Object.fromEntries((match?.players ?? []).flatMap((seat) => (seat.deck_id ? [[seat.player_id, seat.deck_id]] : []))),
  );
  const [winnerId, setWinnerId] = useState(() => (match ? (gameWinner(match)?.player_id ?? '') : ''));
  const [matchDate, setMatchDate] = useState(() => (match ? match.match_date.slice(0, 10) : toLocalDateString()));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // The pod's players by name, then anyone in the game being edited who has since left the list
  const choices = useMemo<Choice[]>(() => {
    const listed = players
      .filter((player): player is Player & { id: string } => Boolean(player.id))
      .map((player) => ({ id: player.id, name: player.name, photo: avatarSrc(player.custom_avatar, player.picture) }))
      .sort((a, b) => a.name.localeCompare(b.name));
    const known = new Set(listed.map((choice) => choice.id));
    const recorded = (match?.players ?? [])
      .filter((seat) => !known.has(seat.player_id))
      .map((seat) => ({ id: seat.player_id, name: seat.player_name, photo: null }));
    return [...listed, ...recorded];
  }, [players, match]);

  /** A player's decks that can be played, and the deck recorded for them even if it no longer can. */
  const decksFor = (playerId: string): { id: string; label: string }[] => {
    const own = decks
      .filter((deck) => deck.player_id === playerId && !deck.disabled && deck.id)
      .map((deck) => ({ id: deck.id!, label: `${deck.name} (${deck.commander})${deck.is_quick_deck ? ', quick deck' : ''}` }));
    const seat = match?.players.find((candidate) => candidate.player_id === playerId);
    if (seat?.deck_id && !own.some((deck) => deck.id === seat.deck_id)) {
      own.unshift({ id: seat.deck_id, label: seat.deck_name ?? 'Recorded deck' });
    }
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
      if (props.match) {
        await props.onSubmit(buildMatchEdit(props.match, { pairs, winner_player_id: winnerId, match_date: matchDate }));
      } else {
        await props.onSubmit({
          player_deck_pairs: pairs,
          winner_player_id: winnerId,
          winner_deck_id: deckOf[winnerId],
          match_date: matchDate,
        });
      }
    } catch (err) {
      // An edit's caller says why the server refused; recording has one way to fail from here
      setError(match ? (err instanceof Error && err.message ? err.message : 'Could not save the game') : 'Could not record the game');
      setSubmitting(false);
    }
  };

  const nameOf = (playerId: string) => choices.find((choice) => choice.id === playerId)?.name ?? '';
  const photoOf = (playerId: string) => choices.find((choice) => choice.id === playerId)?.photo ?? null;

  return (
    <Sheet open onClose={onCancel} title={match ? 'Edit game' : 'Record a game'}>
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
                    <div className="games-select">
                      <select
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
                      </select>
                      <Icon name="chevron" size={18} />
                    </div>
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
            {match ? 'Save' : 'Record game'}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}

export default MatchForm;
