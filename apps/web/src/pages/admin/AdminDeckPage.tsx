import { adminDeckFigures, bracketTag, suggestDeckName } from '@podpal/core';
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import ArtSelectorModal from '../../components/ArtSelectorModal';
import CommanderAutocomplete from '../../components/CommanderAutocomplete';
import { useBack } from '../../components/events/useBack';
import { apiDetail } from '../../components/home/apiDetail';
import { forgetBracket } from '../../components/me/caches';
import { useAuth } from '../../contexts/AuthContext';
import { routes } from '../../routes';
import { deckApi, decklistApi, type AdminDeck, type Deck } from '../../services/api';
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
  Sheet,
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
 * Retired. Delete deck only for a deck with no games. Without a deck id, a new deck.
 */
export function AdminDeckPage() {
  const { deckId } = useParams<{ deckId: string }>();
  const navigate = useNavigate();
  const back = useBack(routes.admin('decks'));
  const { currentPlayer } = useAuth();
  const { data, failed, hidden, reload, patch, remove } = useAdmin(['decks', 'counts', 'players', 'pods', 'totals']);
  const deck = deckId ? ((data.decks ?? []).find((one) => one.id === deckId) ?? null) : null;

  if (!deckId) {
    return (
      <DeckEditor
        deck={null}
        defaultOwner={currentPlayer?.id ?? ''}
        back={back}
        onSaved={() => reload(['decks', 'counts'])}
        onDelete={() => undefined}
      />
    );
  }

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
      defaultOwner={deck.player_id}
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
  /** Null for a new deck */
  deck: AdminDeck | null;
  defaultOwner: string;
  back: () => void;
  onSaved: (deck: Deck) => void;
  onDelete: () => void;
}

function DeckEditor({ deck, defaultOwner, back, onSaved, onDelete }: DeckEditorProps) {
  const { data } = useAdmin();
  const { currentPlayer } = useAuth();
  // Someone else's deck: to look at, not change. Only a superuser gives a deck a new owner.
  const locked = deck != null && !deck.can_edit;
  const ownerChangeable = !locked && Boolean(currentPlayer?.is_superuser);
  const [name, setName] = useState(deck?.name ?? '');
  const [commander, setCommander] = useState(deck?.commander ?? '');
  const [art, setArt] = useState(deck?.commander_image_url ?? '');
  const [colors, setColors] = useState<string[]>(deck?.colors ?? []);
  const [retired, setRetired] = useState(Boolean(deck?.disabled));
  const [owner, setOwner] = useState(defaultOwner);
  const [saving, setSaving] = useState(false);
  const [choosingArt, setChoosingArt] = useState(false);
  const [choosingOwner, setChoosingOwner] = useState(false);
  const listLabel = useListLabel(deck?.id);

  const players = (data.players ?? []).filter((player) => !player.is_guest).sort((a, b) => a.name.localeCompare(b.name));
  const ownerPlayer = players.find((player) => player.id === owner) ?? null;
  const figures = deck ? adminDeckFigures(data.totals?.decks[deck.id ?? '']) : null;
  const played = deck ? (data.counts?.[deck.id ?? ''] ?? figures?.games ?? 0) : null;
  const ready = name.trim().length > 0 && commander.trim().length > 0;

  const save = async () => {
    if (saving || !ready || locked) return;
    setSaving(true);
    const body = {
      name: name.trim(),
      commander: commander.trim(),
      commander_image_url: art || undefined,
      colors,
      disabled: retired,
    };
    try {
      let saved: Deck;
      if (deck?.id) {
        // A new owner only when it changed
        const sent = { ...body, ...(owner && owner !== deck.player_id ? { player_id: owner } : {}) };
        saved = await deckApi.update(deck.id, sent);
        // A new commander brings its own art: the art chosen here is sent again
        if (body.commander !== deck.commander && art && saved.commander_image_url !== art) {
          saved = await deckApi.update(deck.id, { ...body, colors: saved.colors });
        }
      } else {
        saved = await deckApi.create({ ...body, player_id: owner });
      }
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
        title={locked ? 'Deck' : deck ? 'Edit deck' : 'New deck'}
        action={
          locked ? undefined : (
            <Button size="s" onClick={save} disabled={saving || !ready}>
              Save
            </Button>
          )
        }
      />

      {art && (
        <div className="admin-banner">
          <ArtThumb src={art} className="absolute inset-0 h-full w-full rounded-none" />
          <IdentityBar colors={colors} flush className="admin-banner__bar" />
          {commander.trim() && !locked && (
            <IconButton icon="edit" label="Change art" variant="scrim" size="s" className="admin-banner__edit" onClick={() => setChoosingArt(true)} />
          )}
        </div>
      )}

      {figures && (
        <Figures
          className="mt-[18px]"
          columns={3}
          items={[
            { key: 'games', value: figures.games, label: 'Games' },
            { key: 'wins', value: figures.wins, label: 'Wins' },
            { key: 'rate', value: figures.winRate, label: 'Win rate' },
          ]}
        />
      )}

      <div className="admin-fields">
        <TextField label="Name" value={name} onChange={(event) => setName(event.target.value)} disabled={saving || locked} autoComplete="off" />
        <Field label="Commander">
          <CommanderAutocomplete
            value={commander}
            onChange={(picked, image, identity) => {
              setCommander(picked);
              if (image) setArt(image);
              if (identity) setColors(identity);
              if (image && !name.trim()) setName(suggestDeckName(picked));
            }}
            disabled={saving || locked}
            trailing={colors.length > 0 ? <ManaPips colors={colors} size={17} /> : null}
          />
        </Field>
      </div>

      <Group className="mt-[22px]">
        <Row
          className="admin-setting"
          leading={<Avatar name={ownerPlayer?.name ?? ' '} src={avatarSrc(ownerPlayer?.custom_avatar, ownerPlayer?.picture)} size="s" decorative />}
          title="Owner"
          value={ownerPlayer?.name}
          chevron={ownerChangeable || !deck}
          onClick={ownerChangeable || !deck ? () => setChoosingOwner(true) : undefined}
        />
        {deck?.id && (
          <Row
            className="admin-setting"
            leading={<Icon name="list" size={20} className="admin-lead admin-lead--wide" />}
            title="Decklist"
            value={listLabel ?? undefined}
            chevron
            to={routes.deck(deck.id)}
          />
        )}
        <Row className="admin-setting" leading={<Icon name="pause" size={20} className="admin-lead admin-lead--wide" />}>
          <Switch label="Retired" checked={retired} onChange={setRetired} disabled={saving || locked} className="admin-switch" />
        </Row>
      </Group>

      {played === 0 && !locked && (
        <button type="button" className="admin-danger mt-[22px]" onClick={onDelete}>
          Delete deck
        </button>
      )}

      {choosingArt && commander && (
        <ArtSelectorModal commanderName={commander} currentImageUrl={art} onSelect={setArt} onClose={() => setChoosingArt(false)} />
      )}

      <Sheet open={choosingOwner} onClose={() => setChoosingOwner(false)} title="Owner">
        {players.map((player) => (
          <Row
            key={player.id}
            flush
            leading={<Avatar name={player.name} src={avatarSrc(player.custom_avatar, player.picture)} size="s" decorative />}
            title={player.name}
            trailing={player.id === owner ? <Icon name="check" size={22} className="admin-ok" /> : undefined}
            onClick={() => {
              if (player.id) setOwner(player.id);
              setChoosingOwner(false);
            }}
          />
        ))}
      </Sheet>
    </>
  );
}
