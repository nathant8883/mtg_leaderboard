/**
 * Edit deck, from Admin's Decks: the art, its games, wins and win rate, the name, the commander,
 * the owner, the decklist and Retired. A deck with no games can be deleted. `deckId` "new" adds one.
 */
import { decksDeleteDeck, type AdminDeck, type CommanderCard } from '@podpal/api-client';
import { adminDeckFigures, bracketTag, countLabel, suggestDeckName } from '@podpal/core';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useAdminDecks, useAdminPlayers, useAdminTotals, useDeckGameCounts } from '@/features/admin/adminData';
import { DangerRow, LeadIcon, NavBar, SettingValue } from '@/features/admin/parts';
import { holdDelete } from '@/features/admin/pendingDeletes';
import { deckPageKeys, fetchBracket, fetchList } from '@/features/dynamics/deck/requests';
import { apiErrorMessage } from '@/features/manage/apiError';
import { ArtSelector } from '@/features/manage/decks/ArtSelector';
import { cardArt, CommanderSearch } from '@/features/manage/decks/CommanderSearch';
import { needsArtReapply } from '@/features/manage/decks/deckLogic';
import { useCreateDeck, useUpdateDeck } from '@/features/manage/decks/deckMutations';
import { useAuth } from '@/lib/auth/AuthProvider';
import { makeStyles, useTheme } from '@/theme';
import {
  Art,
  Avatar,
  avatarSrc,
  EmptyState,
  Field,
  Figures,
  Group,
  Icon,
  IconButton,
  IdentityBar,
  Input,
  LoadFailed,
  Loading,
  ManaPips,
  Press,
  Row,
  Screen,
  Sheet,
  showToast,
  Switch,
  TextField,
} from '@/ui';

function leave() {
  if (router.canGoBack()) router.back();
  else router.replace({ pathname: '/all-pods', params: { tab: 'decks' } });
}

export function DeckEditScreen({ deckId }: { deckId: string }) {
  const styles = useStyles();
  const decks = useAdminDecks();
  const { player } = useAuth();
  const isNew = deckId === 'new';
  const deck = decks.data?.find((one) => one.id === deckId);

  if (isNew) return <DeckEditor deck={null} defaultOwner={player?.id ?? ''} />;
  if (deck) return <DeckEditor key={deck.id} deck={deck} defaultOwner={deck.player_id} />;
  return (
    <Screen header={<NavBar leading="back" onLeading={leave} title="Edit deck" />}>
      {decks.isPending ? (
        <Loading />
      ) : decks.isError ? (
        <LoadFailed onRetry={() => void decks.refetch()} />
      ) : (
        <EmptyState icon="deck" title="Deck not found" style={styles.empty} />
      )}
    </Screen>
  );
}

function DeckEditor({ deck, defaultOwner }: { deck: AdminDeck | null; defaultOwner: string }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const totals = useAdminTotals();
  const counts = useDeckGameCounts();
  const players = useAdminPlayers();
  const create = useCreateDeck();
  const update = useUpdateDeck();

  const [name, setName] = useState(deck?.name ?? '');
  const [commander, setCommander] = useState(deck?.commander ?? '');
  const [art, setArt] = useState(deck?.commander_image_url ?? '');
  const [colorsOf, setColorsOf] = useState<string[]>(deck?.colors ?? []);
  const [retired, setRetired] = useState(deck?.disabled ?? false);
  const [owner, setOwner] = useState(defaultOwner);
  const [searching, setSearching] = useState(!deck);
  const [choosingOwner, setChoosingOwner] = useState(false);
  const [choosingArt, setChoosingArt] = useState(false);
  const [saving, setSaving] = useState(false);

  const list = useQuery({ queryKey: deckPageKeys.list(deck?.id ?? ''), queryFn: () => fetchList(deck!.id), enabled: !!deck });
  const bracket = useQuery({ queryKey: deckPageKeys.bracket(deck?.id ?? ''), queryFn: () => fetchBracket(deck!.id), enabled: !!deck });

  const { player: me } = useAuth();
  // Someone else's deck: to look at, not change. Only a superuser gives a deck a new owner.
  const locked = deck != null && !deck.can_edit;
  const ownerChangeable = !deck || (!locked && Boolean(me?.is_superuser));
  const ownerPlayer = (players.data ?? []).find((one) => one.id === owner);
  const figures = deck ? adminDeckFigures(totals.data?.decks[deck.id]) : null;
  const played = deck && counts.data ? (counts.data[deck.id] ?? 0) : null;
  const listValue = [bracketTag(bracket.data?.bracket), list.data ? countLabel(list.data.card_count, 'card') : ''].filter(Boolean).join(' · ');

  const pick = (card: CommanderCard) => {
    setCommander(card.name);
    setArt(cardArt(card));
    setColorsOf(card.color_identity);
    if (!name.trim()) setName(suggestDeckName(card.name));
    setSearching(false);
  };

  const ready = name.trim().length > 0 && commander.trim().length > 0;

  const save = async () => {
    if (saving || !ready || locked) return;
    setSaving(true);
    const body = {
      name: name.trim(),
      commander: commander.trim(),
      commander_image_url: art || null,
      colors: colorsOf,
      disabled: retired,
      // A new owner only when it changed
      ...(deck && owner && owner !== deck.player_id ? { player_id: owner } : {}),
    };
    try {
      if (deck) {
        const saved = await update.mutateAsync({ path: { deck_id: deck.id }, body });
        // A new commander brings its own art: the art chosen here is sent again
        if (needsArtReapply(body, deck, saved)) await update.mutateAsync({ path: { deck_id: deck.id }, body: { ...body, colors: saved.colors } });
      } else {
        await create.mutateAsync({ body: { ...body, player_id: owner || null } });
      }
      showToast('Deck saved');
      leave();
    } catch (problem) {
      showToast(apiErrorMessage(problem, "Couldn't save the deck"));
      setSaving(false);
    }
  };

  const remove = () => {
    if (!deck) return;
    const id = deck.id;
    leave();
    holdDelete('deck', id, 'Deck deleted', () => decksDeleteDeck({ path: { deck_id: id }, throwOnError: true }), "Couldn't delete the deck");
  };

  return (
    <Screen
      header={
        locked ? (
          <NavBar leading="back" onLeading={leave} title="Deck" />
        ) : (
          <NavBar leading="back" onLeading={leave} title={deck ? 'Edit deck' : 'New deck'} action="Save" onAction={() => void save()} actionDisabled={!ready} actionBusy={saving} />
        )
      }
      scrollProps={{ keyboardShouldPersistTaps: 'handled' }}
    >
      {art ? (
        <View style={styles.banner}>
          <Art src={art} position={{ top: '28%', left: '50%' }} style={styles.bannerArt} label={commander || undefined}>
            <IdentityBar colors={colorsOf} flush height={4} style={styles.identity} />
          </Art>
          {commander.trim() && !locked ? (
            <IconButton icon="edit" label="Change art" variant="scrim" size="s" style={styles.changeArt} onPress={() => setChoosingArt(true)} />
          ) : null}
        </View>
      ) : null}

      {figures ? (
        <Figures
          style={styles.figures}
          columns={3}
          items={[
            { key: 'games', value: figures.games, label: 'Games' },
            { key: 'wins', value: figures.wins, label: 'Wins' },
            { key: 'rate', value: figures.winRate, label: 'Win rate' },
          ]}
        />
      ) : null}

      <View style={styles.fields}>
        <TextField
          label="Name"
          value={name}
          onChangeText={setName}
          autoCorrect={false}
          editable={!locked}
        />
        <Field label="Commander">
          {searching && !locked ? (
            <CommanderSearch onSelect={pick} autoFocus={!!deck} />
          ) : (
            <Press onPress={() => setSearching(true)} label={`Commander, ${commander}`} disabled={locked}>
              <View pointerEvents="none">
                <Input
                  icon="search"
                  accessibilityLabel="Commander"
                  value={commander}
                  editable={false}
                  trailing={colorsOf.length > 0 ? <ManaPips colors={colorsOf} size={18} /> : undefined}
                />
              </View>
            </Press>
          )}
        </Field>
      </View>

      <Group style={styles.group}>
        <Row
          leading={<Avatar name={ownerPlayer?.name ?? ' '} src={ownerPlayer ? avatarSrc(ownerPlayer.custom_avatar, ownerPlayer.picture) : null} size="s" decorative />}
          title="Owner"
          trailing={<SettingValue>{ownerPlayer?.name}</SettingValue>}
          chevron={ownerChangeable}
          onPress={ownerChangeable ? () => setChoosingOwner(true) : undefined}
        />
        {deck ? (
          <Row
            leading={<LeadIcon name="list" width={28} />}
            title="Decklist"
            trailing={<SettingValue>{listValue}</SettingValue>}
            chevron
            href={{ pathname: '/deck/[deckId]', params: { deckId: deck.id, tab: 'list' } }}
          />
        ) : null}
        <Row leading={<LeadIcon name="pause" width={28} />}>
          <Switch label="Retired" checked={retired} onChange={setRetired} disabled={locked} />
        </Row>
      </Group>

      {deck && played === 0 && !locked ? (
        <DangerRow onPress={remove} style={styles.delete}>
          Delete deck
        </DangerRow>
      ) : null}

      <ArtSelector commander={commander.trim()} currentImageUrl={art} visible={choosingArt} onSelect={setArt} onClose={() => setChoosingArt(false)} />

      <Sheet open={choosingOwner} onClose={() => setChoosingOwner(false)} title="Owner">
        <Group plain>
          {(players.data ?? [])
            .filter((one) => !one.is_guest)
            .sort((a, b) => a.name.localeCompare(b.name))
            .map((one) => (
              <Row
                key={one.id}
                flush
                leading={<Avatar name={one.name} src={avatarSrc(one.custom_avatar, one.picture)} size="s" decorative />}
                title={one.name}
                trailing={one.id === owner ? <Icon name="check" size={22} color={colors.accent} /> : undefined}
                onPress={() => {
                  setOwner(one.id);
                  setChoosingOwner(false);
                }}
              />
            ))}
        </Group>
      </Sheet>
    </Screen>
  );
}

const useStyles = makeStyles(({ radius, space }) => ({
  empty: { marginTop: space[4] },
  banner: { height: 172, borderRadius: radius.md, marginTop: 6, overflow: 'hidden' },
  bannerArt: { flex: 1 },
  identity: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  changeArt: { position: 'absolute', right: 10, bottom: 14 },
  figures: { marginTop: 18 },
  fields: { gap: space[4], marginTop: 22 },
  group: { marginTop: 22 },
  delete: { marginTop: 22 },
}));
