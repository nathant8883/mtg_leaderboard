import type { AdminSeat } from '@podpal/core';
import { useEffect, useState } from 'react';

import { playerApi, type Deck } from '../../services/api';
import { ArtThumb, Avatar, Button, Group, Icon, Row, Segmented, Sheet } from '../../ui';

/** Someone who can take the seat. */
export interface SeatCandidate {
  id: string;
  name: string;
  src: string | null;
}

/** A deck as the seat sheet lists it. */
type SeatDeck = Pick<Deck, 'id' | 'name' | 'player_id' | 'commander_image_url' | 'disabled'>;

type Side = 'own' | 'borrowed';

export interface AdminSeatSheetProps {
  open: boolean;
  /** "Seat 3" */
  title: string;
  /** Who sits there now; null for a new seat. */
  seat: AdminSeat | null;
  candidates: readonly SeatCandidate[];
  decks: readonly Deck[];
  onClose: () => void;
  /** Done: the seat as it was left. */
  onDone: (seat: AdminSeat) => void;
  /** Remove from game; absent for a new seat. */
  onRemove?: () => void;
}

/** A seat in a sheet: the player from a rail of faces, then one of their decks or one they borrowed. */
export function AdminSeatSheet(props: AdminSeatSheetProps) {
  const { open } = props;
  const [opening, setOpening] = useState(0);
  const [wasOpen, setWasOpen] = useState(open);
  const [held, setHeld] = useState(props);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setOpening((count) => count + 1);
      setHeld(props);
    }
  }
  const shown = open ? props : held;
  return (
    <Sheet open={open} onClose={props.onClose} label={shown.title}>
      <SeatFields key={opening} {...shown} />
    </Sheet>
  );
}

function SeatFields({ title, seat, candidates, decks, onClose, onDone, onRemove }: AdminSeatSheetProps) {
  const [playerId, setPlayerId] = useState(seat?.player_id ?? '');
  const [deckId, setDeckId] = useState(seat?.deck_id ?? '');
  const [side, setSide] = useState<Side>(seat?.borrowed_from_player_id ? 'borrowed' : 'own');
  // Decks fetched for a player whose decks are not in the list (a player of another pod)
  const [extra, setExtra] = useState<Record<string, SeatDeck[]>>({});

  const names = new Map(candidates.map((one) => [one.id, one.name]));
  if (seat) {
    names.set(seat.player_id, seat.player_name);
    if (seat.borrowed_from_player_id && seat.borrowed_from_player_name) names.set(seat.borrowed_from_player_id, seat.borrowed_from_player_name);
  }
  const rail = seat && !candidates.some((one) => one.id === seat.player_id) ? [{ id: seat.player_id, name: seat.player_name, src: null }, ...candidates] : candidates;
  const player = rail.find((one) => one.id === playerId) ?? null;

  const known: SeatDeck[] = [...decks, ...Object.values(extra).flat()];
  // The seat's own deck, even when it is not in the lists
  if (seat?.deck_id && !known.some((deck) => deck.id === seat.deck_id)) {
    known.push({
      id: seat.deck_id,
      name: seat.deck_name,
      player_id: seat.borrowed_from_player_id ?? seat.player_id,
      commander_image_url: seat.commander_image_url ?? undefined,
    });
  }
  const unique = [...new Map(known.map((deck) => [deck.id, deck])).values()];

  const hasOwn = unique.some((deck) => deck.player_id === playerId);
  useEffect(() => {
    if (!playerId || hasOwn || extra[playerId]) return;
    let stale = false;
    playerApi
      .getDetail(playerId)
      .then((detail) => {
        if (stale) return;
        setExtra((now) => ({
          ...now,
          [playerId]: detail.decks.map((deck) => ({
            id: deck.deck_id,
            name: deck.deck_name,
            player_id: playerId,
            commander_image_url: deck.commander_image_url,
            disabled: deck.disabled,
          })),
        }));
      })
      .catch(() => {
        if (!stale) setExtra((now) => ({ ...now, [playerId]: [] }));
      });
    return () => {
      stale = true;
    };
  }, [playerId, hasOwn, extra]);

  const shown = unique
    .filter((deck) =>
      side === 'own'
        ? deck.player_id === playerId && (!deck.disabled || deck.id === deckId)
        : deck.player_id !== playerId && (names.has(deck.player_id) || deck.id === deckId) && (!deck.disabled || deck.id === deckId),
    )
    .sort((a, b) =>
      side === 'own'
        ? a.name.localeCompare(b.name)
        : (names.get(a.player_id) ?? '').localeCompare(names.get(b.player_id) ?? '') || a.name.localeCompare(b.name),
    );

  const pickPlayer = (id: string) => {
    if (id === playerId) return;
    setPlayerId(id);
    // Back to who sat there: their deck comes back too
    if (seat && id === seat.player_id) {
      setDeckId(seat.deck_id);
      setSide(seat.borrowed_from_player_id ? 'borrowed' : 'own');
      return;
    }
    // A borrowed deck stays with the seat unless it is the new player's own
    const kept = unique.find((deck) => deck.id === deckId);
    if (side === 'borrowed' && kept && kept.player_id !== id) return;
    const theirs = unique.filter((deck) => deck.player_id === id && !deck.disabled);
    setSide('own');
    setDeckId(theirs.length === 1 && theirs[0].id ? theirs[0].id : '');
  };

  const done = () => {
    const deck = unique.find((one) => one.id === deckId);
    if (player) {
      const lender = deck && deck.player_id !== player.id ? deck.player_id : null;
      onDone({
        player_id: player.id,
        player_name: player.name,
        deck_id: deck?.id ?? '',
        deck_name: deck?.name ?? '',
        commander_image_url: deck?.commander_image_url ?? null,
        borrowed_from_player_id: lender,
        borrowed_from_player_name: lender ? (names.get(lender) ?? null) : null,
      });
    }
    onClose();
  };

  return (
    <>
      <div className="admin-sheet-head">
        <h2 className="admin-sheet-head__title">{title}</h2>
        <Button size="s" onClick={done}>
          Done
        </Button>
      </div>

      <div className="admin-rail" role="radiogroup" aria-label="Player">
        {rail.map((one) => (
          <button
            key={one.id}
            type="button"
            role="radio"
            aria-checked={one.id === playerId}
            className={one.id === playerId ? 'admin-rail__p admin-rail__p--on' : 'admin-rail__p'}
            onClick={() => pickPlayer(one.id)}
          >
            <Avatar name={one.name} src={one.src} decorative />
            <span className="admin-rail__name">{one.name}</span>
          </button>
        ))}
      </div>

      {player && (
        <>
          <Segmented
            className="mt-5"
            label="Decks"
            options={[
              { value: 'own', label: `${player.name}'s decks` },
              { value: 'borrowed', label: 'Borrowed' },
            ]}
            value={side}
            onChange={setSide}
          />
          {shown.length > 0 && (
            <Group className="admin-sheet-group mt-3" role="radiogroup" aria-label="Deck">
              {shown.map((deck) => (
                <Row
                  key={deck.id}
                  role="radio"
                  aria-checked={deck.id === deckId}
                  className="admin-row"
                  leading={<ArtThumb src={deck.commander_image_url} />}
                  title={deck.name}
                  sub={side === 'borrowed' ? names.get(deck.player_id) : undefined}
                  trailing={deck.id === deckId ? <Icon name="check" size={22} className="admin-ok" /> : undefined}
                  onClick={() => deck.id && setDeckId(deck.id)}
                />
              ))}
            </Group>
          )}
        </>
      )}

      {onRemove && (
        <button
          type="button"
          className="admin-danger admin-danger--sheet mt-3.5"
          onClick={() => {
            onRemove();
            onClose();
          }}
        >
          Remove from game
        </button>
      )}
    </>
  );
}
