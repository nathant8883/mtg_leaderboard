import { deckFigures, type DeckBracket as Bracket, type Decklist, type DecklistVisibility } from '@podpal/core';
import { isAxiosError } from 'axios';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';

import { announceDecklistChange, editDeckAddress } from '../components/deck/addresses';
import { BracketTicks, DeckBracket } from '../components/deck/DeckBracket';
import { DeckCards } from '../components/deck/DeckCards';
import { DeckCurve } from '../components/deck/DeckCurve';
import { DeckGames } from '../components/deck/DeckGames';
import { DeckHistory } from '../components/deck/DeckHistory';
import { DeckListSheet, type ListSheetFace } from '../components/deck/DeckListSheet';
import { useLoad } from '../components/pod-dynamics/useLoad';
import { useAuth } from '../contexts/AuthContext';
import { useSeason } from '../contexts/SeasonContext';
import { DECK_TABS, routes, tabFrom, type DeckTab } from '../routes';
import { deckApi, decklistApi, playerApi } from '../services/api';
import { ArtHero, Button, EmptyState, Figures, IconButton, LoadFailed, Loading, ManaPips, Segmented, showToast, TopBar } from '../ui';
import { NotFound } from './NotFound';

const TAB_LABELS: Record<DeckTab, string> = { list: 'List', stats: 'Stats', bracket: 'Bracket', history: 'History' };

/** A request the server answered "no such thing" to, as against one that did not get through. */
function isMissing(error: unknown): boolean {
  const status = isAxiosError(error) ? error.response?.status : undefined;
  return status === 404 || status === 422;
}

function detailOf(error: unknown): string {
  const detail = isAxiosError(error) ? error.response?.data?.detail : null;
  return typeof detail === 'string' ? detail : 'Something went wrong';
}

type ListState = { status: 'loading' | 'failed' } | { status: 'ready'; decklist: Decklist | null };

/**
 * A deck: its commander's art, figures, and its list in four tabs (List, Stats, Bracket,
 * History), with the tab in the address (`?tab=`). A list hidden from this player leaves Stats
 * and Bracket; a deck with no list shows its games, and its owner the way to link one.
 */
export function DeckPage() {
  const { deckId = '' } = useParams<{ deckId: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const { currentPlayer } = useAuth();
  const { selected: season } = useSeason();
  // Opened by its address, with no page of the app behind it to go back to
  const cold = useRef(location.key === 'default');

  const deck = useLoad(() => deckApi.getById(deckId).catch((error) => (isMissing(error) ? null : Promise.reject(error))), [deckId]);
  const ownerId = deck.data?.player_id;
  const isOwner = Boolean(ownerId) && ownerId === currentPlayer?.id;

  // Games, wins and losses come with the owner's decks, counted over the chosen season
  const owner = useLoad(() => (ownerId ? playerApi.getDetail(ownerId, season) : Promise.resolve(null)), [ownerId, season]);
  const record = owner.data?.decks.find((entry) => entry.deck_id === deckId);

  // The list; `stamp` moves when the owner changes it, so what is read from it is asked for again
  const [list, setList] = useState<ListState>({ status: 'loading' });
  const [stamp, setStamp] = useState(0);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let stale = false;
    setList({ status: 'loading' });
    decklistApi.get(deckId).then(
      (decklist) => {
        if (!stale) setList({ status: 'ready', decklist });
      },
      (error) => {
        console.error('Error loading the list:', error);
        if (!stale) setList({ status: 'failed' });
      },
    );
    return () => {
      stale = true;
    };
  }, [deckId, attempt]);
  const decklist = list.status === 'ready' ? list.decklist : null;

  // The bracket answers for a hidden list too, without its cards; "no such thing" means no list at all
  const bracket = useLoad<Bracket | null>(
    () => decklistApi.bracket(deckId).catch((error) => (isMissing(error) ? null : Promise.reject(error))),
    [deckId, stamp, attempt],
  );

  // The owner's list controls
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetFace, setSheetFace] = useState<ListSheetFace>('controls');
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const openSheet = (face: ListSheetFace) => {
    setSheetFace(face);
    setProblem(null);
    setSheetOpen(true);
  };

  /** Runs one of the owner's changes to the list. Null when it worked, otherwise what to say. */
  const change = useCallback(
    async (label: string, action: () => Promise<Decklist | null>): Promise<string | null> => {
      setBusy(label);
      setProblem(null);
      try {
        const next = await action();
        setList({ status: 'ready', decklist: next });
        setStamp((count) => count + 1);
        announceDecklistChange(deckId);
        return null;
      } catch (error) {
        return detailOf(error);
      } finally {
        setBusy(null);
      }
    },
    [deckId],
  );

  if (!deckId || (!deck.loading && !deck.failed && !deck.data)) return <NotFound />;
  // The page has no tab bar, so even before the deck is in there is a way back
  const leave = () => (cold.current ? navigate(routes.home(), { replace: true }) : navigate(-1));
  if (deck.loading) {
    return (
      <>
        <TopBar onBack={leave} />
        <Loading className="min-h-0 py-10" />
      </>
    );
  }
  if (deck.failed || !deck.data) {
    return (
      <>
        <TopBar onBack={leave} />
        <LoadFailed
          // The list and the bracket were asked for at the same moment and failed with it
          onRetry={() => {
            deck.retry();
            setAttempt((count) => count + 1);
          }}
          className="mt-5"
        />
      </>
    );
  }
  const found = deck.data;

  const back = () => (cold.current ? navigate(routes.player(found.player_id), { replace: true }) : navigate(-1));

  const share = async () => {
    const url = `${window.location.origin}${routes.deck(deckId)}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: found.name, url });
      } catch {
        // Closed without sharing
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      showToast('Link copied');
    } catch {
      showToast("Couldn't copy the link");
    }
  };

  // Which tabs there are: all four for a list this player can open, Stats and Bracket for one
  // that is hidden from them, none for a deck with no list
  const listed = decklist != null;
  const hidden = !listed && list.status === 'ready' && bracket.data != null;
  const settled = listed || (list.status !== 'loading' && !bracket.loading);
  const tabs: DeckTab[] = listed ? [...DECK_TABS] : hidden ? ['stats', 'bracket'] : [];
  const wanted = tabFrom(location.search, DECK_TABS);
  const tab: DeckTab | undefined = tabs.includes(wanted) ? wanted : tabs[0];
  const version = decklist?.version ?? stamp;

  const figures = deckFigures(record, bracket.data?.bracket).map((figure) => ({
    key: figure.key,
    label: figure.label,
    // Until the record is in, a dash holds each figure's place
    value: figure.key !== 'bracket' && !record ? '—' : figure.value,
    extra: figure.key === 'bracket' && bracket.data ? <BracketTicks bracket={bracket.data.bracket} /> : undefined,
  }));

  // What went wrong with a change is said in the sheet it was made from
  const link = async (url: string) => {
    const failed = await change('link', () => decklistApi.link(deckId, url));
    if (!failed) {
      setSheetOpen(false);
      navigate(routes.deck(deckId), { replace: true });
    }
    return failed;
  };
  const refresh = async () => setProblem(await change('refresh', () => decklistApi.refresh(deckId)));
  const setVisibility = async (visibility: DecklistVisibility) => {
    if (!decklist || decklist.visibility === visibility) return;
    setProblem(await change('visibility', () => decklistApi.setVisibility(deckId, visibility)));
  };
  const unlink = async () => {
    const failed = await change('unlink', async () => {
      await decklistApi.unlink(deckId);
      return null;
    });
    setProblem(failed);
    if (!failed) setSheetOpen(false);
  };

  // The stats tab, and a deck with no tabs at all, open under the tall art with the commander's
  // name and the figures; the list, bracket and history get the short art so the cards come sooner
  const failedList = list.status === 'failed' || (!listed && bracket.failed);
  // Until the list is in, the owner's record of the deck says which it will be, so the art does not jump
  const expectsTabs = !record || Boolean(record.has_decklist || record.has_deck_stats);
  const full = settled ? failedList || !tab || tab === 'stats' : wanted === 'stats' || !expectsTabs;

  return (
    <>
      <ArtHero
        art={found.commander_image_url}
        height={full ? 300 : 220}
        onBack={back}
        actions={
          <>
            <IconButton icon="share" label="Share" variant="scrim" onClick={share} />
            {isOwner ? <IconButton icon="edit" label="Edit deck" variant="scrim" to={editDeckAddress(deckId)} /> : null}
          </>
        }
        title={found.name}
        sub={
          <>
            <ManaPips colors={found.colors} />
            {full ? found.commander : null}
          </>
        }
      />
      {full ? <Figures className="mt-[18px]" items={figures} /> : null}

      {!settled ? (
        <Loading className="min-h-0 py-10" />
      ) : list.status === 'failed' || (!listed && bracket.failed) ? (
        <LoadFailed onRetry={() => setAttempt((count) => count + 1)} className="mt-5" />
      ) : tab ? (
        <>
          <Segmented
            className={full ? 'mt-5' : 'mt-4'}
            kind="tabs"
            options={tabs.map((value) => ({ value, label: TAB_LABELS[value] }))}
            value={tab}
            // Tabs are one page: moving between them leaves a single entry for back
            onChange={(next) => navigate(routes.deck(deckId, next), { replace: true })}
            label="Deck"
            idBase="deck"
          />
          <div role="tabpanel" id={`deck-panel-${tab}`} aria-labelledby={`deck-tab-${tab}`}>
            {tab === 'list' && decklist ? <DeckCards decklist={decklist} isOwner={isOwner} onManage={() => openSheet('controls')} /> : null}
            {tab === 'stats' ? <DeckCurve deckId={deckId} version={version} /> : null}
            {tab === 'bracket' ? (
              bracket.loading ? (
                <Loading className="min-h-0 py-10" />
              ) : bracket.data ? (
                <DeckBracket bracket={bracket.data} cards={decklist?.cards} sourceUrl={decklist?.url} />
              ) : (
                <LoadFailed onRetry={bracket.retry} className="mt-5" />
              )
            ) : null}
            {tab === 'history' ? <DeckHistory deckId={deckId} version={version} /> : null}
          </div>
        </>
      ) : (
        <>
          {isOwner ? (
            <EmptyState icon="list" title="No list linked" className="mt-5">
              <Button size="s" onClick={() => openSheet('link')}>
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
          onRefresh={refresh}
          onVisibility={setVisibility}
          onUnlink={unlink}
        />
      ) : null}
    </>
  );
}
