import { profileFigures, winRateOf } from '@podpal/core';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';

import DeckForm from '../components/DeckForm';
import { DECK_PARAM, ME_TABS, NEW_DECK, meAddress, type MeTab } from '../components/me/addresses';
import { useBrackets } from '../components/me/caches';
import { ProfileBadges } from '../components/me/ProfileBadges';
import { ProfileGames } from '../components/me/ProfileGames';
import { ProfileRivals } from '../components/me/ProfileRivals';
import PendingDeckReview from '../components/PendingDeckReview';
import ProfileEditModal from '../components/ProfileEditModal';
import SeasonSelector from '../components/SeasonSelector';
import { useAuth } from '../contexts/AuthContext';
import { usePendingDecks } from '../contexts/PendingDecksContext';
import { usePod } from '../contexts/PodContext';
import { useSeason } from '../contexts/SeasonContext';
import { routes, tabFrom } from '../routes';
import { deckApi, playerApi, podDynamicsApi, type Deck, type DeckMatchCounts, type PlayerDeckStats, type PlayerDetail } from '../services/api';
import { AddDeckTile, ArtThumb, Avatar, Chip, DeckGrid, DeckTile, Figures, Group, IconButton, Row, Segmented, Sheet, TopBar, avatarSrc, showToast } from '../ui';
import { NotFound } from './NotFound';

const TAB_LABELS: Record<MeTab, string> = { decks: 'Decks', games: 'Games', rivals: 'Rivals' };

function asDeck(stats: PlayerDeckStats, playerId: string): Deck {
  return {
    id: stats.deck_id,
    name: stats.deck_name,
    player_id: playerId,
    commander: stats.commander,
    commander_image_url: stats.commander_image_url,
    colors: stats.colors,
    disabled: stats.disabled,
  };
}

/** Your own profile, the Me tab: your figures, your badges, then your decks, games and rivals. */
function Profile() {
  const navigate = useNavigate();
  const location = useLocation();
  const { currentPlayer, refreshPlayer } = useAuth();
  const { currentPod, loading: podLoading } = usePod();
  const { selected: season } = useSeason();
  const pending = usePendingDecks();
  const [detail, setDetail] = useState<PlayerDetail | null>(null);
  const [allTimeElo, setAllTimeElo] = useState<number | null>(null);
  // Games each deck has ever played: the figures on the page are the season's
  const [everPlayed, setEverPlayed] = useState<DeckMatchCounts | null>(null);
  const [listStamp, setListStamp] = useState(0);
  const [managing, setManaging] = useState(false);
  const [editingProfile, setEditingProfile] = useState(false);

  const playerId = currentPlayer!.id;
  const tab = tabFrom(location.search, ME_TABS);
  const deckParam = new URLSearchParams(location.search).get(DECK_PARAM);

  const load = useCallback(async () => {
    deckApi
      .getMatchCounts()
      .then(setEverPlayed)
      .catch(() => {
        // Unknown: no deck is offered for deletion
      });
    try {
      setDetail(await playerApi.getDetail(playerId, season));
    } catch (err) {
      console.error('Error loading profile:', err);
    }
  }, [playerId, season]);

  useEffect(() => {
    load();
    window.addEventListener('podSwitched', load);
    window.addEventListener('refreshMatches', load);
    return () => {
      window.removeEventListener('podSwitched', load);
      window.removeEventListener('refreshMatches', load);
    };
  }, [load]);

  // Outside a season the figures are all time, and so is the Elo
  const seasonal = detail?.season != null;
  useEffect(() => {
    if (!detail || seasonal) return;
    let stale = false;
    podDynamicsApi
      .getEloHistory(playerId, 'all')
      .then((history) => {
        if (!stale) setAllTimeElo(history.games_rated > 0 ? history.current_elo : null);
      })
      .catch(() => {
        if (!stale) setAllTimeElo(null);
      });
    return () => {
      stale = true;
    };
  }, [detail, seasonal, playerId]);

  const decks = useMemo(() => detail?.decks ?? [], [detail]);
  const listed = useMemo(() => decks.filter((deck) => deck.has_deck_stats).map((deck) => deck.deck_id), [decks]);
  const brackets = useBrackets(listed, listStamp);

  // The deck sheet is opened by the address: ?deck=new adds, ?deck=<id> edits one of yours
  const editingStats = deckParam && deckParam !== NEW_DECK ? (decks.find((deck) => deck.deck_id === deckParam) ?? null) : null;
  const editing = useMemo(() => (editingStats ? asDeck(editingStats, playerId) : null), [editingStats, playerId]);
  const sheetOpen = deckParam === NEW_DECK || editing != null;
  const unknownDeck = deckParam != null && deckParam !== NEW_DECK && detail != null && editing == null;

  const here = useCallback((next: { tab?: MeTab; deck?: string } = {}) => meAddress({ tab, ...next }), [tab]);

  // A deck that is not yours, or is gone: just the profile
  useEffect(() => {
    if (unknownDeck) navigate(here(), { replace: true });
  }, [unknownDeck, navigate, here]);

  if (!currentPod && !podLoading) return <Navigate to={routes.home()} replace />;

  // Back to where the sheet was opened from; opened cold, to the profile under it
  const closeDeckSheet = () => (location.key === 'default' ? navigate(here(), { replace: true }) : navigate(-1));

  // The decks first, so a deck that lost its list is no longer asked for its bracket
  const decksChanged = async () => {
    await load();
    setListStamp((stamp) => stamp + 1);
  };

  const keepPending = async (deckId: string) => {
    try {
      await deckApi.accept(deckId);
      await Promise.all([pending.refresh(), load()]);
    } catch (err) {
      console.error('Error accepting deck:', err);
      showToast('Could not keep the deck');
    }
  };

  const deletePending = async (deckId: string) => {
    try {
      await deckApi.delete(deckId);
      await pending.refresh();
    } catch (err) {
      console.error('Error deleting deck:', err);
      showToast('Could not delete the deck');
    }
  };

  const name = detail?.player_name ?? currentPlayer!.name;
  const photo = avatarSrc(detail?.custom_avatar ?? currentPlayer!.custom_avatar, detail?.picture ?? currentPlayer!.picture);
  const figures = profileFigures(
    detail
      ? { elo: seasonal ? detail.season_elo : allTimeElo, wins: detail.wins, games: detail.total_games }
      : {},
  );

  return (
    <>
      <TopBar leading={<SeasonSelector />} actions={<IconButton icon="sliders" label="Settings" variant="plain" to={routes.settings()} />} />

      <div className="mt-2 flex items-center gap-4">
        <button type="button" className="me-face" aria-label="Edit profile" onClick={() => setEditingProfile(true)}>
          <Avatar name={name} src={photo} size="l" me decorative />
        </button>
        <div className="min-w-0">
          <h1 className="truncate type-display-l">{name}</h1>
          {currentPod && <div className="mt-0.5 truncate type-body-s text-text-secondary">{currentPod.name}</div>}
        </div>
      </div>

      <Figures className="mt-5" items={figures.map((figure) => ({ key: figure.key, value: figure.value, label: figure.label }))} />

      <ProfileBadges playerId={playerId} className="mt-6" />

      <Segmented
        className="mt-[26px]"
        kind="tabs"
        label="Show"
        idBase="me"
        options={ME_TABS.map((value) => ({ value, label: TAB_LABELS[value] }))}
        value={tab}
        onChange={(next) => navigate(meAddress({ tab: next }), { replace: true })}
      />

      <div className="mt-3.5" role="tabpanel" id={`me-panel-${tab}`} aria-labelledby={`me-tab-${tab}`}>
        {tab === 'decks' && (
          <>
            <PendingDeckReview
              className="mt-0 mb-6"
              pendingDecks={pending.pendingDecks}
              onAccept={keepPending}
              onDelete={deletePending}
              isLoading={pending.loading}
            />
            <DeckGrid>
              {decks.map((deck) => (
                <div key={deck.deck_id} className="relative min-w-0">
                  <DeckTile
                    large
                    name={deck.deck_name}
                    sub={deck.commander}
                    art={deck.commander_image_url}
                    colors={deck.colors}
                    commander={deck.commander}
                    winRate={winRateOf(deck.wins, deck.games_played)}
                    wins={deck.wins}
                    losses={deck.losses}
                    bracket={brackets[deck.deck_id]}
                    className={deck.disabled ? 'opacity-55 grayscale' : undefined}
                    to={routes.deck(deck.deck_id)}
                  />
                  {deck.disabled && <Chip className="pointer-events-none absolute top-2 left-2 z-[3]">Disabled</Chip>}
                </div>
              ))}
              <AddDeckTile onClick={() => navigate(here({ deck: NEW_DECK }))} />
            </DeckGrid>
            {decks.length > 0 && (
              <Group className="mt-4">
                <Row plain title="Edit decks" chevron onClick={() => setManaging(true)} />
              </Group>
            )}
          </>
        )}
        {tab === 'games' && <ProfileGames playerId={playerId} />}
        {tab === 'rivals' && <ProfileRivals playerId={playerId} playerName={name} playerPhoto={photo} />}
      </div>

      <Sheet open={managing} onClose={() => setManaging(false)} title="Decks">
        {decks.map((deck) => (
          <Row
            key={deck.deck_id}
            card
            className="px-0"
            leading={<ArtThumb src={deck.commander_image_url} />}
            title={deck.deck_name}
            sub={deck.commander}
            value={deck.disabled ? 'Disabled' : undefined}
            chevron
            onClick={() => {
              // The list gives way to the deck's sheet: its place in history becomes the sheet's
              setManaging(false);
              navigate(here({ deck: deck.deck_id }), { replace: true });
            }}
          />
        ))}
      </Sheet>

      <DeckForm
        open={sheetOpen}
        closeOnBack={false}
        deck={editing}
        gamesPlayed={editing?.id && everPlayed ? (everPlayed[editing.id] ?? 0) : undefined}
        hasList={editingStats?.has_deck_stats}
        onClose={closeDeckSheet}
        onChanged={decksChanged}
        onDeleted={() => {
          decksChanged();
          navigate(here(), { replace: true });
        }}
      />

      {editingProfile && (
        <ProfileEditModal
          currentName={currentPlayer!.name}
          currentPicture={currentPlayer!.picture}
          currentCustomAvatar={currentPlayer!.custom_avatar}
          currentKillMessages={currentPlayer!.kill_messages}
          onClose={() => setEditingProfile(false)}
          onSuccess={async () => {
            await refreshPlayer();
            await load();
          }}
        />
      )}
    </>
  );
}

/** `/me`. A guest has no profile: Me is their settings. */
export function MePage() {
  const { currentPlayer, isGuest } = useAuth();
  const rest = useParams()['*'];

  if (isGuest || !currentPlayer) return <Navigate to={routes.settings()} replace />;
  if (rest) return <NotFound />;

  return <Profile key={currentPlayer.id} />;
}
