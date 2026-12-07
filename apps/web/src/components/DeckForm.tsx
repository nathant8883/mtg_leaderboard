import { suggestDeckName } from '@podpal/core';
import { isAxiosError } from 'axios';
import { useEffect, useRef, useState, type FormEvent } from 'react';

import { useAuth } from '../contexts/AuthContext';
import { deckApi, decklistApi, type Deck, type Decklist, type Player } from '../services/api';
import { ArtThumb, Button, Field, Input, ManaPips, Segmented, Sheet, TextField } from '../ui';
import ArtSelectorModal from './ArtSelectorModal';
import CommanderAutocomplete from './CommanderAutocomplete';
import { forgetBracket } from './me/caches';
import { useConfirm } from './me/ConfirmSheet';
import { Select } from './me/Select';

interface DeckFormProps {
  open: boolean;
  onClose: () => void;
  /** The deck to edit. Without one the sheet adds a deck. */
  deck?: Deck | null;
  /** Games the deck has played. One that has played cannot be deleted, only disabled. Unknown offers no delete. */
  gamesPlayed?: number | null;
  /** Whether the deck has a list linked, when that is known: false saves asking for one. */
  hasList?: boolean;
  /** Admin: the deck's owner can be chosen, from these. */
  players?: Player[];
  showPlayerSelector?: boolean;
  /** Whether back closes the sheet. False when its address opened it, where back already leaves. */
  closeOnBack?: boolean;
  /** A deck was added or saved, or its list changed. */
  onChanged?: () => void;
  /** The deck was deleted. Without it, `onChanged` and `onClose` are called. */
  onDeleted?: () => void;
}

const SOURCE_NAMES: Record<string, string> = { moxfield: 'Moxfield', manabox: 'ManaBox' };

function detailOf(err: unknown, fallback: string): string {
  const detail = isAxiosError(err) ? err.response?.data?.detail : null;
  return typeof detail === 'string' ? detail : fallback;
}

type FormProps = Omit<DeckFormProps, 'open' | 'closeOnBack'>;

/** The fields of the sheet. Mounted fresh each time the sheet opens, so it starts from the deck it is given. */
function DeckFields({ onClose, deck, gamesPlayed, hasList, players = [], showPlayerSelector = false, onChanged, onDeleted }: FormProps) {
  const { currentPlayer } = useAuth();
  const { confirm, sheet: confirmSheet } = useConfirm();
  // A deck added here is edited from then on: pressing the button again does not add it twice
  const [saved, setSaved] = useState<Deck | null>(deck ?? null);
  const [name, setName] = useState(deck?.name ?? '');
  // The name follows the commander until it is typed over
  const [nameIsOwn, setNameIsOwn] = useState(Boolean(deck?.name));
  const [playerId, setPlayerId] = useState(deck?.player_id ?? '');
  const [commander, setCommander] = useState(deck?.commander ?? '');
  const [art, setArt] = useState(deck?.commander_image_url ?? '');
  const [colors, setColors] = useState<string[]>(deck?.colors ?? []);
  const [disabled, setDisabled] = useState(deck?.disabled ?? false);
  const [link, setLink] = useState('');
  const [decklist, setDecklist] = useState<Decklist | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [nameError, setNameError] = useState('');
  const [linkError, setLinkError] = useState('');
  const [choosingArt, setChoosingArt] = useState(false);
  const search = useRef<HTMLDivElement>(null);

  const editing = saved != null;
  // The list belongs to the deck's owner; the admin panel edits other people's decks without it
  const ownsList = !showPlayerSelector && (!saved || saved.player_id === currentPlayer?.id);
  const deckId = saved?.id;

  // Adding starts in the search
  useEffect(() => {
    if (!deck) search.current?.querySelector('input')?.focus({ preventScroll: true });
  }, [deck]);

  // The list of the deck the sheet opened on; a deck added here has none yet
  const mayHaveList = deck != null && hasList !== false;
  useEffect(() => {
    if (!deckId || !ownsList || !mayHaveList) return;
    let stale = false;
    decklistApi
      .get(deckId)
      .then((data) => {
        if (stale || !data) return;
        setDecklist(data);
        setLink((typed) => typed || data.url);
      })
      .catch(() => {
        // Offline: the link field starts empty
      });
    return () => {
      stale = true;
    };
  }, [deckId, ownsList, mayHaveList]);

  const pickCommander = (commanderName: string, imageUrl?: string, colorIdentity?: string[]) => {
    setCommander(commanderName);
    if (imageUrl) setArt(imageUrl);
    if (colorIdentity) setColors(colorIdentity);
    if (!nameIsOwn) setName(suggestDeckName(commanderName));
  };

  const listChanged = (next: Decklist | null) => {
    setDecklist(next);
    if (deckId) forgetBracket(deckId);
    onChanged?.();
  };

  /** Links the address in the field, unless it is already the deck's list. False when the link failed. */
  const saveLink = async (id: string): Promise<boolean> => {
    const address = link.trim();
    if (!ownsList || !address || address === decklist?.url) return true;
    try {
      const next = await decklistApi.link(id, address);
      setDecklist(next);
      setLink(next.url);
      forgetBracket(id);
      return true;
    } catch (err) {
      setLinkError(detailOf(err, 'Could not link the list'));
      return false;
    }
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setError('');
    setNameError('');
    setLinkError('');

    if (!commander.trim()) {
      setError('Choose a commander');
      return;
    }
    if (!name.trim()) {
      setNameError('Name the deck');
      return;
    }
    if (showPlayerSelector && !playerId) {
      setError('Choose a player');
      return;
    }

    setBusy('save');
    try {
      const fields = { name: name.trim(), commander: commander.trim(), commander_image_url: art, colors, disabled };
      let target: Deck;
      if (saved?.id) {
        target = await deckApi.update(saved.id, fields);
      } else {
        // Your own deck needs no owner; the admin panel names one
        const owner = showPlayerSelector && playerId ? { player_id: playerId } : {};
        target = await deckApi.create({ ...fields, ...owner } as Omit<Deck, 'id' | 'created_at'>);
      }
      setSaved(target);
      const linked = target.id ? await saveLink(target.id) : true;
      onChanged?.();
      if (linked) onClose();
    } catch (err) {
      setError(detailOf(err, 'Could not save the deck'));
    } finally {
      setBusy(null);
    }
  };

  /** Refresh, show or hide, unlink: each acts at once, as on the deck's page. */
  const runOnList = async (label: string, action: () => Promise<Decklist | null>) => {
    if (busy) return;
    setBusy(label);
    setLinkError('');
    try {
      const next = await action();
      listChanged(next);
      if (!next) setLink('');
    } catch (err) {
      setLinkError(detailOf(err, 'Something went wrong'));
    } finally {
      setBusy(null);
    }
  };

  const unlink = async () => {
    if (!deckId) return;
    if (!(await confirm({ title: `Unlink the list from ${saved?.name ?? name}?`, action: 'Unlink' }))) return;
    await runOnList('unlink', async () => {
      await decklistApi.unlink(deckId);
      return null;
    });
  };

  const remove = async () => {
    if (!deckId || busy) return;
    if (!(await confirm({ title: `Delete ${saved?.name ?? name}?`, action: 'Delete' }))) return;
    setBusy('delete');
    setError('');
    try {
      await deckApi.delete(deckId);
      forgetBracket(deckId);
      if (onDeleted) {
        onDeleted();
      } else {
        onChanged?.();
        onClose();
      }
    } catch (err) {
      setError(detailOf(err, 'Could not delete the deck'));
      setBusy(null);
    }
  };

  const chosen = Boolean(commander);
  const working = busy != null;
  // What went wrong with the link just now, or the last time the list was refreshed
  const listError = linkError || decklist?.last_error || '';

  return (
    <form onSubmit={submit} noValidate>
      <div ref={search}>
        {/* The field is for searching: once a commander is chosen it empties, and the row under it shows who */}
        <CommanderAutocomplete key={commander} value="" onChange={pickCommander} disabled={working} inline />
      </div>

      {chosen && (
        <div className="mt-3.5 flex items-center gap-3">
          <ArtThumb src={art || null} width={64} height={46} />
          <div className="min-w-0 flex-1">
            <div className="truncate font-display text-[16px] leading-5 font-bold">{commander}</div>
            {colors.length > 0 && <ManaPips colors={colors} className="mt-1" />}
          </div>
          <Button variant="secondary" size="s" onClick={() => setChoosingArt(true)} disabled={working}>
            Art
          </Button>
        </div>
      )}

      {chosen && (
        <TextField
          fieldClassName="mt-3.5"
          label="Name"
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            setNameIsOwn(true);
          }}
          error={nameError || undefined}
          disabled={working}
          autoComplete="off"
        />
      )}

      {showPlayerSelector && (
        <Field className="mt-3.5" label="Player" htmlFor="deck-form-player">
          <Select id="deck-form-player" value={playerId} onChange={(event) => {
              setPlayerId(event.target.value);
              setError('');
            }}
            disabled={working || editing}
          >
            <option value="">Choose</option>
            {players.map((player) => (
              <option key={player.id} value={player.id}>
                {player.name}
              </option>
            ))}
          </Select>
        </Field>
      )}

      {ownsList && (
        <div className="mt-3.5">
          {decklist && <div className="mb-1.5 type-label text-text-secondary">{SOURCE_NAMES[decklist.source] ?? 'List'}</div>}
          <Input
            icon="link"
            type="url"
            inputMode="url"
            placeholder="moxfield.com/decks/…"
            aria-label="Moxfield or ManaBox link"
            aria-describedby={listError ? 'deck-form-link-error' : undefined}
            value={link}
            onChange={(event) => setLink(event.target.value)}
            invalid={Boolean(linkError)}
            disabled={working}
            autoComplete="off"
          />
          {listError && (
            <p id="deck-form-link-error" className="mt-1.5 type-caption text-signal-loss" role="alert">
              {listError}
            </p>
          )}
        </div>
      )}

      {ownsList && decklist && (
        <div className="mt-2 flex items-center gap-2">
          <Segmented
            className="flex-1"
            label="List"
            options={[
              { value: 'shown', label: 'Shown' },
              { value: 'hidden', label: 'Hidden' },
            ]}
            value={decklist.visibility}
            onChange={(visibility) => deckId && runOnList('visibility', () => decklistApi.setVisibility(deckId, visibility))}
          />
          <Button variant="secondary" size="s" onClick={() => deckId && runOnList('refresh', () => decklistApi.refresh(deckId))} disabled={working}>
            Refresh
          </Button>
          <Button variant="danger" size="s" onClick={unlink} disabled={working}>
            Unlink
          </Button>
        </div>
      )}

      {(editing || showPlayerSelector) && chosen && (
        <Field className="mt-3.5" label="Status">
          <Segmented
            label="Status"
            options={[
              { value: 'active', label: 'Active' },
              { value: 'disabled', label: 'Disabled' },
            ]}
            value={disabled ? 'disabled' : 'active'}
            onChange={(value) => setDisabled(value === 'disabled')}
          />
        </Field>
      )}

      {error && (
        <p className="mt-3.5 type-body-s text-signal-loss" role="alert">
          {error}
        </p>
      )}

      {chosen && (
        <Button type="submit" block className="mt-5" disabled={working}>
          {editing ? 'Save' : 'Add deck'}
        </Button>
      )}

      {editing && gamesPlayed === 0 && (
        <Button variant="danger" block className="mt-3" onClick={remove} disabled={working}>
          Delete
        </Button>
      )}

      {choosingArt && commander && (
        <ArtSelectorModal commanderName={commander} currentImageUrl={art} onSelect={setArt} onClose={() => setChoosingArt(false)} />
      )}
      {confirmSheet}
    </form>
  );
}

/**
 * Adds a deck or edits one, in a sheet: the commander search, the deck's name, its Moxfield or
 * ManaBox link, and for a deck that exists its art, its list's controls, its status and delete.
 */
function DeckForm({ open, closeOnBack, ...form }: DeckFormProps) {
  // Each opening starts the fields afresh
  const [opening, setOpening] = useState(0);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setOpening((count) => count + 1);
  }

  // While it slides away the sheet keeps the deck it was opened on, and what was known about it
  const now = { deck: form.deck ?? null, gamesPlayed: form.gamesPlayed, hasList: form.hasList };
  const [held, setHeld] = useState(now);
  if (open && (held.deck?.id !== now.deck?.id || held.gamesPlayed !== now.gamesPlayed || held.hasList !== now.hasList)) setHeld(now);
  const shown = open ? now : held;

  return (
    <Sheet open={open} onClose={form.onClose} closeOnBack={closeOnBack} label={shown.deck ? 'Edit deck' : 'Add deck'} className="me-deck-sheet">
      <DeckFields key={`${shown.deck?.id ?? 'new'}:${opening}`} {...form} {...shown} />
    </Sheet>
  );
}

export default DeckForm;
