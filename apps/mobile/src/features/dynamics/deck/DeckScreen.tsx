import { deckFigures, type DeckBracket as Bracket, type Decklist, type DecklistVisibility } from '@podpal/core';
import { playersGetPlayerDetailOptions } from '@podpal/api-client/query';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Share } from 'react-native';

import { apiErrorMessage } from '@/features/manage/apiError';
import { DECK_ENDPOINTS, invalidateEndpoints } from '@/features/manage/queries';
import { useSeason } from '@/features/stats/season';
import { useAuth } from '@/lib/auth/AuthProvider';
import { API_URL } from '@/lib/config';
import { makeStyles } from '@/theme';
import { ArtHero, Button, EmptyState, Figures, IconButton, LoadFailed, LoadingBlock, ManaPips, Screen, Segmented, Text, TopBar } from '@/ui';

import { STATS_KEY } from '../games';
import { STATE_GAP } from '../parts';
import { BracketTicks, DeckBracket } from './DeckBracket';
import { DeckCards } from './DeckCards';
import { DeckCurve } from './DeckCurve';
import { DeckGames } from './DeckGames';
import { DeckHistory } from './DeckHistory';
import { DeckListSheet, type ListSheetFace } from './DeckListSheet';
import { DECK_PAGE_KEY, deckPageKeys, fetchBracket, fetchDeck, fetchList, linkList, refreshList, setListVisibility, unlinkList } from './requests';

const DECK_TABS = ['list', 'stats', 'bracket', 'history'] as const;
type DeckTab = (typeof DECK_TABS)[number];
const TAB_LABELS: Record<DeckTab, string> = { list: 'List', stats: 'Stats', bracket: 'Bracket', history: 'History' };

/** What the list endpoints of other screens are called: a deck tile's bracket, a list count. */
const LIST_ENDPOINTS = ['decklistsGetDecklist', 'decklistsGetBracket', 'decklistsGetStats', 'decklistsListVersions'] as const;

/**
 * A deck: its commander's art, figures, and its list in four tabs (List, Stats, Bracket,
 * History), with the tab in the address (`?tab=`). A list hidden from this player leaves Stats
 * and Bracket; a deck with no list shows its games, and its owner the way to link one.
 */
export function DeckScreen() {
  const styles = useStyles();
  const params = useLocalSearchParams<{ deckId: string; tab?: string }>();
  const deckId = params.deckId ?? '';
  const { player } = useAuth();
  const { seasonParam } = useSeason();
  const queryClient = useQueryClient();

  const deck = useQuery({ queryKey: deckPageKeys.deck(deckId), queryFn: () => fetchDeck(deckId) });
  const ownerId = deck.data?.player_id;
  const isOwner = !!ownerId && ownerId === player?.id;

  // Games, wins and losses come with the owner's decks, counted over the chosen season
  const owner = useQuery({ ...playersGetPlayerDetailOptions({ path: { player_id: ownerId ?? '' }, query: { season: seasonParam } }), enabled: !!ownerId });
  const record = owner.data?.decks.find((entry) => entry.deck_id === deckId);

  const list = useQuery({ queryKey: deckPageKeys.list(deckId), queryFn: () => fetchList(deckId) });
  // The bracket answers for a hidden list too, without its cards; null means no list at all
  const bracket = useQuery({ queryKey: deckPageKeys.bracket(deckId), queryFn: () => fetchBracket(deckId) });
  const decklist = list.data ?? null;

  // The owner's list controls
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetFace, setSheetFace] = useState<ListSheetFace>('controls');
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const openSheet = (face: ListSheetFace) => {
    setSheetFace(face);
    setProblem(null);
    setSheetOpen(true);
  };

  /** Runs one of the owner's changes to the list. Null when it worked, otherwise what to say. */
  const change = async (label: string, action: () => Promise<Decklist | null>): Promise<string | null> => {
    setBusy(label);
    setProblem(null);
    try {
      const next = await action();
      queryClient.setQueryData<Decklist | null>(deckPageKeys.list(deckId), next);
      if (next) {
        // What is read from the list is asked for again
        for (const key of [deckPageKeys.bracket(deckId), deckPageKeys.stats(deckId), deckPageKeys.versions(deckId)]) {
          void queryClient.invalidateQueries({ queryKey: key });
        }
      } else {
        queryClient.setQueryData<Bracket | null>(deckPageKeys.bracket(deckId), null);
        queryClient.removeQueries({ queryKey: deckPageKeys.stats(deckId) });
        queryClient.removeQueries({ queryKey: deckPageKeys.versions(deckId) });
      }
      // Deck tiles elsewhere say whether a deck has a list, and its bracket
      void invalidateEndpoints(queryClient, [...DECK_ENDPOINTS, ...LIST_ENDPOINTS]);
      return null;
    } catch (error) {
      return apiErrorMessage(error, 'Something went wrong');
    } finally {
      setBusy(null);
    }
  };

  // The page has no tab bar, so even before the deck is in there is a way back
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const retryAll = () => {
    void deck.refetch();
    void list.refetch();
    void bracket.refetch();
  };

  if (!deckId || deck.data === null) {
    return (
      <Screen>
        <TopBar onBack={leave} />
        <EmptyState icon="deck" title="Deck not found" style={styles.state}>
          <Button size="s" href="/">
            Home
          </Button>
        </EmptyState>
      </Screen>
    );
  }
  if (!deck.data) {
    return (
      <Screen>
        <TopBar onBack={leave} />
        {deck.isError ? <LoadFailed style={STATE_GAP} onRetry={retryAll} /> : <LoadingBlock />}
      </Screen>
    );
  }
  const found = deck.data;

  const back = () => (router.canGoBack() ? router.back() : router.replace({ pathname: '/players/[playerId]', params: { playerId: found.player_id } }));

  const share = () => {
    // The link goes in `message` alone: iOS would show `url` and `message` twice
    Share.share({ message: `${API_URL}/decks/${deckId}` }, { subject: found.name }).catch(() => {});
  };

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: [DECK_PAGE_KEY, deckId] }),
        queryClient.invalidateQueries({ queryKey: [STATS_KEY] }),
        owner.refetch(),
      ]);
    } finally {
      setRefreshing(false);
    }
  };

  // Which tabs there are: all four for a list this player can open, Stats and Bracket for one
  // that is hidden from them, none for a deck with no list
  const listed = decklist != null;
  const listLoading = list.data === undefined && !list.isError;
  const listFailed = list.data === undefined && list.isError;
  const bracketLoading = bracket.data === undefined && !bracket.isError;
  const bracketFailed = bracket.data === undefined && bracket.isError;
  const hidden = !listed && !listLoading && !listFailed && bracket.data != null;
  const settled = listed || (!listLoading && !bracketLoading);
  const tabs: DeckTab[] = listed ? [...DECK_TABS] : hidden ? ['stats', 'bracket'] : [];
  const wanted = DECK_TABS.find((value) => value === params.tab) ?? 'list';
  const tab: DeckTab | undefined = tabs.includes(wanted) ? wanted : tabs[0];

  const figures = deckFigures(record, bracket.data?.bracket).map((figure) => ({
    key: figure.key,
    label: figure.label,
    // Until the record is in, a dash holds each figure's place
    value: figure.key !== 'bracket' && !record ? '—' : figure.value,
    extra: figure.key === 'bracket' && bracket.data ? <BracketTicks bracket={bracket.data.bracket} /> : undefined,
  }));

  // What went wrong with a change is said in the sheet it was made from
  const link = async (url: string) => {
    const failed = await change('link', () => linkList(deckId, url));
    if (!failed) {
      setSheetOpen(false);
      router.setParams({ tab: 'list' });
    }
    return failed;
  };
  const refresh = async () => setProblem(await change('refresh', () => refreshList(deckId)));
  const setVisibility = async (visibility: DecklistVisibility) => {
    if (!decklist || decklist.visibility === visibility) return;
    setProblem(await change('visibility', () => setListVisibility(deckId, visibility)));
  };
  const unlink = async () => {
    const failed = await change('unlink', () => unlinkList(deckId));
    setProblem(failed);
    if (!failed) setSheetOpen(false);
  };

  // The stats tab, and a deck with no tabs at all, open under the tall art with the commander's
  // name and the figures; the list, bracket and history get the short art so the cards come sooner
  const failedList = listFailed || (!listed && bracketFailed);
  // Until the list is in, the owner's record of the deck says which it will be, so the art does not jump
  const expectsTabs = !record || record.has_decklist || record.has_deck_stats;
  const full = settled ? failedList || !tab || tab === 'stats' : wanted === 'stats' || !expectsTabs;

  return (
    <Screen edges={['left', 'right']} refreshing={refreshing} onRefresh={() => void onRefresh()}>
      <ArtHero
        art={found.commander_image_url}
        height={full ? 300 : 220}
        onBack={back}
        actions={
          <>
            <IconButton icon="share" label="Share" variant="scrim" onPress={share} />
            {isOwner ? <IconButton icon="edit" label="Edit deck" variant="scrim" href={{ pathname: '/deck/[deckId]/edit', params: { deckId } }} /> : null}
          </>
        }
        title={found.name}
        sub={
          <>
            <ManaPips colors={found.colors} />
            {full ? (
              <Text variant="bodyS" color="textSecondary" numberOfLines={1} style={styles.commander}>
                {found.commander}
              </Text>
            ) : null}
          </>
        }
      />
      {full ? <Figures style={styles.figures} items={figures} /> : null}

      {!settled ? (
        <LoadingBlock />
      ) : failedList ? (
        <LoadFailed style={STATE_GAP}
          onRetry={() => {
            void list.refetch();
            void bracket.refetch();
          }}
        />
      ) : tab ? (
        <>
          {/* Tabs are one page: moving between them leaves a single entry for back */}
          <Segmented
            style={full ? styles.tabsFull : styles.tabs}
            kind="tabs"
            options={tabs.map((value) => ({ value, label: TAB_LABELS[value] }))}
            value={tab}
            onChange={(next) => router.setParams({ tab: next })}
            label="Deck"
          />
          {tab === 'list' && decklist ? <DeckCards decklist={decklist} isOwner={isOwner} onManage={() => openSheet('controls')} /> : null}
          {tab === 'stats' ? <DeckCurve deckId={deckId} /> : null}
          {tab === 'bracket' ? (
            bracket.data ? (
              <DeckBracket bracket={bracket.data} cards={decklist?.cards} sourceUrl={decklist?.url} />
            ) : bracketLoading ? (
              <LoadingBlock />
            ) : (
              <LoadFailed style={STATE_GAP} onRetry={() => void bracket.refetch()} />
            )
          ) : null}
          {tab === 'history' ? <DeckHistory deckId={deckId} /> : null}
        </>
      ) : (
        <>
          {isOwner ? (
            <EmptyState icon="list" title="No list linked" style={styles.state}>
              <Button size="s" onPress={() => openSheet('link')}>
                Link a list
              </Button>
            </EmptyState>
          ) : null}
          <DeckGames deckId={deckId} ownerId={found.player_id} showEmpty={!isOwner} />
        </>
      )}

      {isOwner ? (
        <DeckListSheet
          open={sheetOpen}
          onClose={() => setSheetOpen(false)}
          start={sheetFace}
          decklist={decklist}
          busy={busy}
          problem={problem}
          onLink={link}
          onRefresh={() => void refresh()}
          onVisibility={(visibility) => void setVisibility(visibility)}
          onUnlink={() => void unlink()}
        />
      ) : null}
    </Screen>
  );
}

const useStyles = makeStyles(({ space }) => ({
  state: { marginTop: space[5] },
  commander: { flexShrink: 1 },
  figures: { marginTop: 18 },
  tabs: { marginTop: space[4] },
  tabsFull: { marginTop: space[5] },
}));
