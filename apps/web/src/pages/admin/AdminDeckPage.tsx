import { adminDeckFigures, bracketTag } from '@podpal/core';
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import ArtSelectorModal from '../../components/ArtSelectorModal';
import CommanderAutocomplete from '../../components/CommanderAutocomplete';
import { useBack } from '../../components/events/useBack';
import { apiDetail } from '../../components/home/apiDetail';
import { forgetBracket } from '../../components/me/caches';
import { routes } from '../../routes';
import { deckApi, decklistApi, type Deck } from '../../services/api';
import {
  ArtThumb,
  Avatar,
  avatarSrc,
  Button,
  EmptyState,
  Field,
  Figures,
  Group,
  Icon,
  IconButton,
  IdentityBar,
  LoadFailed,
  Loading,
  ManaPips,
  Row,
  showToast,
  Switch,
  TextField,
} from '../../ui';
import { isHidden, useAdmin } from './adminStore';
import { AdminNavbar } from './parts';

/** What the Decklist row says: "B4 · 100 cards", or nothing for a deck without a list. */
function useListLabel(deckId: string | undefined): string | null {
  const [label, setLabel] = useState<{ id: string; text: string | null } | null>(null);
  useEffect(() => {
    if (!deckId) return;
    let stale = false;
    decklistApi
      .get(deckId)
      .then(async (list) => {
        if (!list) return { id: deckId, text: null };
        const cards = `${list.card_count} cards`;
        try {
          const bracket = await decklistApi.bracket(deckId);
          return { id: deckId, text: `${bracketTag(bracket.bracket)} · ${cards}` };
        } catch {
          return { id: deckId, text: cards };
        }
      })
      .then((found) => {
        if (!stale) setLabel(found);
      })
      .catch(() => {
        if (!stale) setLabel({ id: deckId, text: null });
      });
    return () => {
      stale = true;
    };
  }, [deckId]);
  return label && label.id === deckId ? label.text : null;
}

/**
 * A deck: its art, games, wins and win rate, the name and commander, the owner, its list and
 * Retired. Delete deck only for a deck with no games.
 */
export function AdminDeckPage() {
  const { deckId } = useParams<{ deckId: string }>();
  const navigate = useNavigate();
  const back = useBack(routes.admin('decks'));
  const { data, failed, hidden, reload, patch, remove } = useAdmin(['decks', 'counts', 'players', 'pods', 'games']);
  const deck = (data.decks ?? []).find((one) => one.id === deckId) ?? null;

  if (!deck || isHidden(hidden, 'deck', deck.id)) {
    const navbar = <AdminNavbar leading={<IconButton icon="back" label="Back" variant="plain" onClick={back} />} title="Edit deck" />;
    if (failed.has('decks')) {
      return (
        <>
          {navbar}
          <LoadFailed className="mt-10" onRetry={() => reload(['decks'])} />
        </>
      );
    }
    return (
      <>
        {navbar}
        {data.decks ? <EmptyState className="mt-4" icon="deck" title="Deck not found" /> : <Loading className="mt-10" />}
      </>
    );
  }

  return (
    <DeckEditor
      key={deck.id}
      deck={deck}
      back={back}
      onSaved={(saved) => patch((now) => ({ ...now, decks: now.decks?.map((one) => (one.id === saved.id ? { ...one, ...saved } : one)) }))}
      onDelete={() => {
        const id = deck.id!;
        remove('deck', id, () => deckApi.delete(id).then(() => forgetBracket(id)));
        navigate(routes.admin('decks'), { replace: true });
      }}
    />
  );
}

interface DeckEditorProps {
  deck: Deck;
  back: () => void;
  onSaved: (deck: Deck) => void;
  onDelete: () => void;
}

function DeckEditor({ deck, back, onSaved, onDelete }: DeckEditorProps) {
  const { data } = useAdmin();
  const [name, setName] = useState(deck.name);
  const [commander, setCommander] = useState(deck.commander);
  const [art, setArt] = useState(deck.commander_image_url ?? '');
  const [colors, setColors] = useState<string[]>(deck.colors ?? []);
  const [retired, setRetired] = useState(Boolean(deck.disabled));
  const [saving, setSaving] = useState(false);
  const [choosingArt, setChoosingArt] = useState(false);
  const listLabel = useListLabel(deck.id);

  const owner = (data.players ?? []).find((player) => player.id === deck.player_id) ?? null;
  const figures = adminDeckFigures(deck.id ?? '', data.games ?? []);
  const played = data.counts?.[deck.id ?? ''] ?? figures.games;

  const save = async () => {
    if (!deck.id || saving || !name.trim() || !commander.trim()) return;
    setSaving(true);
    try {
      const saved = await deckApi.update(deck.id, {
        name: name.trim(),
        player_id: deck.player_id,
        commander: commander.trim(),
        commander_image_url: art,
        colors,
        disabled: retired,
      });
      onSaved(saved);
      showToast('Deck saved');
      back();
    } catch (error) {
      console.error('Error saving deck:', error);
      showToast(apiDetail(error) ?? "Couldn't save the deck");
      setSaving(false);
    }
  };

  return (
    <>
      <AdminNavbar
        leading={<IconButton icon="back" label="Back" variant="plain" onClick={back} />}
        title="Edit deck"
        action={
          <Button size="s" onClick={save} disabled={saving || !name.trim() || !commander.trim()}>
            Save
          </Button>
        }
      />

      <div className="admin-banner">
        <ArtThumb src={art || null} className="absolute inset-0 h-full w-full rounded-none" />
        <IdentityBar colors={colors} flush className="admin-banner__bar" />
        <IconButton icon="edit" label="Change art" variant="scrim" size="s" className="admin-banner__edit" onClick={() => setChoosingArt(true)} />
      </div>

      <Figures
        className="mt-[18px]"
        columns={3}
        items={[
          { key: 'games', value: figures.games, label: 'Games' },
          { key: 'wins', value: figures.wins, label: 'Wins' },
          { key: 'rate', value: figures.winRate, label: 'Win rate' },
        ]}
      />

      <div className="admin-fields">
        <TextField label="Name" value={name} onChange={(event) => setName(event.target.value)} disabled={saving} autoComplete="off" />
        <Field label="Commander">
          <CommanderAutocomplete
            value={commander}
            onChange={(picked, image, identity) => {
              setCommander(picked);
              if (image) setArt(image);
              if (identity) setColors(identity);
            }}
            disabled={saving}
            trailing={colors.length > 0 ? <ManaPips colors={colors} size={17} /> : null}
          />
        </Field>
      </div>

      <Group className="mt-[22px]">
        <Row
          className="admin-setting"
          leading={<Avatar name={owner?.name ?? '?'} src={avatarSrc(owner?.custom_avatar, owner?.picture)} size="s" decorative />}
          title="Owner"
          value={owner?.name}
          chevron
          to={routes.player(deck.player_id)}
        />
        <Row
          className="admin-setting"
          leading={<Icon name="list" size={20} className="admin-lead admin-lead--wide" />}
          title="Decklist"
          value={listLabel ?? undefined}
          chevron
          to={deck.id ? routes.deck(deck.id) : undefined}
        />
        <Row className="admin-setting" leading={<Icon name="pause" size={20} className="admin-lead admin-lead--wide" />}>
          <Switch label="Retired" checked={retired} onChange={setRetired} disabled={saving} className="admin-switch" />
        </Row>
      </Group>

      {played === 0 && (
        <button type="button" className="admin-danger mt-[22px]" onClick={onDelete}>
          Delete deck
        </button>
      )}

      {choosingArt && commander && (
        <ArtSelectorModal commanderName={commander} currentImageUrl={art} onSelect={setArt} onClose={() => setChoosingArt(false)} />
      )}
    </>
  );
}
