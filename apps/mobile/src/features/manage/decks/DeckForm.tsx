/**
 * Adds a deck or edits one, in a sheet: the commander search, the deck's name, its Moxfield,
 * ManaBox or Archidekt link, and for a deck that exists its art, its list's controls, its status and delete.
 */
import type { CommanderCard } from '@podpal/api-client';
import { decklistsGetDecklistOptions } from '@podpal/api-client/query';
import { suggestDeckName, type Decklist } from '@podpal/core';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useWindowDimensions, View } from 'react-native';

import { apiErrorMessage } from '@/features/manage/apiError';
import { confirmDestructive } from '@/features/manage/confirm';
import { ArtSelector } from '@/features/manage/decks/ArtSelector';
import { cardArt, CommanderSearch } from '@/features/manage/decks/CommanderSearch';
import { needsArtReapply } from '@/features/manage/decks/deckLogic';
import {
  useCreateDeck,
  useDeleteDeck,
  useLinkList,
  useListVisibility,
  useRefreshList,
  useUnlinkList,
  useUpdateDeck,
} from '@/features/manage/decks/deckMutations';
import { makeStyles } from '@/theme';
import { ArtThumb, Button, Field, Input, ManaPips, Segmented, Sheet, Text, TextField } from '@/ui';

/** What the sheet needs of a deck it edits */
export interface EditableDeck {
  id: string;
  name: string;
  commander: string;
  commander_image_url: string | null;
  colors: string[];
  disabled: boolean;
}

export interface DeckSheetProps {
  open: boolean;
  onClose: () => void;
  /** The deck to edit. Without one the sheet adds a deck. */
  deck?: EditableDeck | null;
  /** Games the deck has ever played. One that has played cannot be deleted, only disabled. Unknown offers no delete. */
  gamesPlayed?: number | null;
  /** The deck was deleted. Without it, `onClose` is called. */
  onDeleted?: () => void;
}

const SOURCE_NAMES: Record<string, string> = { moxfield: 'Moxfield', manabox: 'ManaBox', archidekt: 'Archidekt' };

const VISIBILITY = [
  { value: 'shown', label: 'Shown' },
  { value: 'hidden', label: 'Hidden' },
] as const;

const STATUS = [
  { value: 'active', label: 'Active' },
  { value: 'disabled', label: 'Disabled' },
] as const;

type FieldsProps = Omit<DeckSheetProps, 'open'>;

/** The fields of the sheet. Mounted fresh each time the sheet opens, so it starts from the deck it is given. */
function DeckFields({ onClose, deck, gamesPlayed, onDeleted }: FieldsProps) {
  const styles = useStyles();
  // A deck added here is edited from then on: pressing the button again does not add it twice
  const [saved, setSaved] = useState<EditableDeck | null>(deck ?? null);
  const [name, setName] = useState(deck?.name ?? '');
  // The name follows the commander until it is typed over
  const [nameIsOwn, setNameIsOwn] = useState(Boolean(deck?.name));
  const [commander, setCommander] = useState(deck?.commander ?? '');
  const [art, setArt] = useState(deck?.commander_image_url ?? '');
  const [colors, setColors] = useState<string[]>(deck?.colors ?? []);
  const [disabled, setDisabled] = useState(deck?.disabled ?? false);
  // Null until it is typed in: the field shows the linked list's address
  const [typedLink, setTypedLink] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [nameError, setNameError] = useState('');
  const [linkError, setLinkError] = useState('');
  const [choosingArt, setChoosingArt] = useState(false);

  const create = useCreateDeck();
  const update = useUpdateDeck();
  const remove = useDeleteDeck();
  const linkList = useLinkList();
  const setVisibility = useListVisibility();
  const refreshList = useRefreshList();
  const unlinkList = useUnlinkList();

  const editing = saved != null;
  const deckId = saved?.id;

  // The deck's list, when it has one (the server answers 404 when it has none)
  const listQuery = useQuery({
    ...decklistsGetDecklistOptions({ path: { deck_id: deckId ?? '' } }),
    enabled: !!deckId,
    retry: false,
    staleTime: 0,
  });
  const decklist = listQuery.isSuccess ? ((listQuery.data as Decklist | null | undefined) ?? null) : null;
  const link = typedLink ?? decklist?.url ?? '';

  const pickCommander = (card: CommanderCard) => {
    setCommander(card.name);
    setArt(cardArt(card));
    setColors(card.color_identity);
    if (!nameIsOwn) setName(suggestDeckName(card.name));
    setError('');
  };

  /** Links the address in the field, unless it is already the deck's list. False when the link failed. */
  const saveLink = async (id: string): Promise<boolean> => {
    const address = link.trim();
    if (!address || address === decklist?.url) return true;
    try {
      await linkList.mutateAsync({ path: { deck_id: id }, body: { url: address } });
      setTypedLink(null);
      return true;
    } catch (e) {
      setLinkError(apiErrorMessage(e, 'Could not link the list'));
      return false;
    }
  };

  const submit = async () => {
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

    setBusy('save');
    try {
      const body = { name: name.trim(), commander: commander.trim(), commander_image_url: art || null, colors, disabled };
      let target: EditableDeck;
      if (saved) {
        target = await update.mutateAsync({ path: { deck_id: saved.id }, body });
        // A new commander brings its own default art: the art chosen here is sent again
        if (needsArtReapply(body, saved, target)) {
          target = await update.mutateAsync({ path: { deck_id: saved.id }, body: { ...body, colors: target.colors } });
        }
      } else {
        target = await create.mutateAsync({ body });
      }
      setSaved(target);
      if (await saveLink(target.id)) onClose();
    } catch (e) {
      setError(apiErrorMessage(e, 'Could not save the deck'));
    } finally {
      setBusy(null);
    }
  };

  /** Refresh, show or hide, unlink: each acts at once, as on the deck's page. */
  const runOnList = async (label: string, action: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(label);
    setLinkError('');
    try {
      await action();
      if (label === 'unlink') setTypedLink('');
    } catch (e) {
      setLinkError(apiErrorMessage(e, 'Something went wrong'));
    } finally {
      setBusy(null);
    }
  };

  const unlink = () => {
    if (!deckId) return;
    confirmDestructive(`Unlink the list from ${saved?.name ?? name}?`, 'Unlink', () => {
      void runOnList('unlink', () => unlinkList.mutateAsync({ path: { deck_id: deckId } }));
    });
  };

  const confirmDelete = () => {
    if (!deckId || busy) return;
    confirmDestructive(`Delete ${saved?.name ?? name}?`, 'Delete', () => {
      setBusy('delete');
      setError('');
      remove.mutate(
        { path: { deck_id: deckId } },
        {
          onSuccess: () => (onDeleted ?? onClose)(),
          onError: (e) => {
            setError(apiErrorMessage(e, 'Could not delete the deck'));
            setBusy(null);
          },
        },
      );
    });
  };

  const chosen = Boolean(commander);
  const working = busy != null;
  // What went wrong with the link just now, or the last time the list was refreshed
  const listError = linkError || decklist?.last_error || '';

  return (
    <View>
      <CommanderSearch onSelect={pickCommander} disabled={working} autoFocus={!deck} />

      {chosen && (
        <View style={styles.chosen}>
          <ArtThumb src={art || null} width={64} height={46} />
          <View style={styles.chosenWords}>
            <Text variant="title" numberOfLines={1} style={styles.commander}>
              {commander}
            </Text>
            {colors.length > 0 && <ManaPips colors={colors} style={styles.pips} />}
          </View>
          <Button variant="secondary" size="s" onPress={() => setChoosingArt(true)} disabled={working}>
            Art
          </Button>
        </View>
      )}

      {chosen && (
        <TextField
          fieldStyle={styles.gap}
          label="Name"
          value={name}
          onChangeText={(value) => {
            setName(value);
            setNameIsOwn(true);
          }}
          error={nameError || null}
          editable={!working}
          autoCorrect={false}
        />
      )}

      <View style={styles.gap}>
        {decklist && (
          <Text variant="label" color="textSecondary" style={styles.source}>
            {SOURCE_NAMES[decklist.source] ?? 'List'}
          </Text>
        )}
        <Input
          icon="link"
          placeholder="moxfield.com/decks/…"
          accessibilityLabel="Moxfield, ManaBox or Archidekt link"
          value={link}
          onChangeText={setTypedLink}
          invalid={Boolean(linkError)}
          editable={!working}
          keyboardType="url"
          autoCapitalize="none"
          autoCorrect={false}
        />
        {!!listError && (
          <Text variant="caption" color="signalLoss" accessibilityRole="alert" style={styles.listError}>
            {listError}
          </Text>
        )}
      </View>

      {decklist && deckId && (
        <View style={styles.listControls}>
          <Segmented
            style={styles.grow}
            label="List"
            options={VISIBILITY}
            value={decklist.visibility}
            onChange={(visibility) =>
              void runOnList('visibility', () => setVisibility.mutateAsync({ path: { deck_id: deckId }, body: { visibility } }))
            }
          />
          <Button
            variant="secondary"
            size="s"
            onPress={() => void runOnList('refresh', () => refreshList.mutateAsync({ path: { deck_id: deckId } }))}
            disabled={working}
          >
            Refresh
          </Button>
          <Button variant="danger" size="s" onPress={unlink} disabled={working}>
            Unlink
          </Button>
        </View>
      )}

      {editing && chosen && (
        <Field label="Status" style={styles.gap}>
          <Segmented label="Status" options={STATUS} value={disabled ? 'disabled' : 'active'} onChange={(value) => setDisabled(value === 'disabled')} />
        </Field>
      )}

      {!!error && (
        <Text variant="bodyS" color="signalLoss" accessibilityRole="alert" style={styles.gap}>
          {error}
        </Text>
      )}

      {chosen && (
        <Button block style={styles.submit} onPress={() => void submit()} loading={busy === 'save'} disabled={working}>
          {editing ? 'Save' : 'Add deck'}
        </Button>
      )}

      {editing && gamesPlayed === 0 && (
        <Button variant="danger" block style={styles.delete} onPress={confirmDelete} loading={busy === 'delete'} disabled={working}>
          Delete
        </Button>
      )}

      <ArtSelector commander={commander.trim()} currentImageUrl={art} visible={choosingArt} onSelect={setArt} onClose={() => setChoosingArt(false)} />
    </View>
  );
}

export function DeckSheet({ open, ...form }: DeckSheetProps) {
  const { height } = useWindowDimensions();
  // Each opening starts the fields afresh
  const [opening, setOpening] = useState(0);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setOpening((count) => count + 1);
  }

  // While it slides away the sheet keeps the deck it was opened on, and what was known about it
  const now = { deck: form.deck ?? null, gamesPlayed: form.gamesPlayed };
  const [held, setHeld] = useState(now);
  if (open && (held.deck?.id !== now.deck?.id || held.gamesPlayed !== now.gamesPlayed)) setHeld(now);
  const shown = open ? now : held;

  return (
    <Sheet
      open={open}
      onClose={form.onClose}
      label={shown.deck ? 'Edit deck' : 'Add deck'}
      testID="deck-sheet"
      // Keeps its height as matches come and go under the search
      contentStyle={{ minHeight: Math.min(560, height * 0.66) }}
    >
      <DeckFields key={`${shown.deck?.id ?? 'new'}:${opening}`} {...form} {...shown} />
    </Sheet>
  );
}

const useStyles = makeStyles(({ space, type }) => ({
  gap: { marginTop: 14 },
  grow: { flex: 1 },
  chosen: { flexDirection: 'row', alignItems: 'center', gap: space[3], marginTop: 14 },
  chosenWords: { flex: 1, minWidth: 0 },
  commander: { fontFamily: type.displayM.fontFamily, fontSize: 16, lineHeight: 20 },
  pips: { marginTop: space[1] },
  source: { marginBottom: 6 },
  listError: { marginTop: 6 },
  listControls: { flexDirection: 'row', alignItems: 'center', gap: space[2], marginTop: space[2] },
  submit: { marginTop: space[5] },
  delete: { marginTop: space[3] },
}));
