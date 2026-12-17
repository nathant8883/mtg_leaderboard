import { profileFavorites, profileFigures, winRateOf } from '@podpal/core';
import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';

import DeckForm from '../components/DeckForm';
import { DECK_PARAM, ME_TABS, NEW_DECK, meAddress, type MeTab } from '../components/me/addresses';
import { ProfileBadges } from '../components/me/ProfileBadges';
import { ProfileGames } from '../components/me/ProfileGames';
import { ProfileRivals } from '../components/me/ProfileRivals';
import { ProfileStyle } from '../components/me/ProfileStyle';
import PendingDeckReview from '../components/PendingDeckReview';
import ProfileEditModal from '../components/ProfileEditModal';
import SeasonSelector from '../components/SeasonSelector';
import { useAuth } from '../contexts/AuthContext';
import { usePendingDecks } from '../contexts/PendingDecksContext';
import { usePod } from '../contexts/PodContext';
import { useSeason } from '../contexts/SeasonContext';
import { routes, tabFrom } from '../routes';
import { deckApi, playerApi, podDynamicsApi, powerApi, type Deck, type DeckMatchCounts, type PlayerDeckStats, type PlayerDetail } from '../services/api';
import { podKey } from '../services/queryCache';
import { AddDeckTile, Avatar, DeckGrid, DeckTile, Figures, IconButton, Segmented, TopBar, avatarSrc, showToast } from '../ui';
import { NotFound } from './NotFound';
import { FavoriteFigures } from '../components/FavoriteFigures';

const TAB_LABELS: Record<MeTab, string> = { decks: 'Decks', games: 'Games', rivals: 'Rivals', style: 'Style' };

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

/**
 * Your own profile, the Me tab: your figures, your badges, then your decks, games and rivals.
 * With no pod there are no seasons, games, rivals or style to show (each is the pod's): your
 * all-time figures, badges and decks.
 */
function Profile() {
  const navigate = useNavigate();
  const location = useLocation();
  const { currentPlayer, refreshPlayer } = useAuth();
  const { currentPod, loading: podLoading } = usePod();
  const { selected: chosenSeason } = useSeason();
  const pending = usePendingDecks();
  const [listStamp, setListStamp] = useState(0);
  const [editingProfile, setEditingProfile] = useState(false);

  const playerId = currentPlayer!.id;
  const podId = currentPod?.id;
  const podless = !currentPod && !podLoading;
  const season = podless ? 'all' : chosenSeason;
  const tab = podless ? 'decks' : tabFrom(location.search, ME_TABS);
  const deckParam = new URLSearchParams(location.search).get(DECK_PARAM);

  const detailQuery = useQuery({
    queryKey: podKey(podId, 'player', playerId, 'detail', season),
    queryFn: () => playerApi.getDetail(playerId, season),
  });
  const detail: PlayerDetail | null = detailQuery.data ?? null;
  // Games each deck has ever played: the figures on the page are the season's. Unknown: no deck is offered for deletion
  const countsQuery = useQuery({ queryKey: podKey(podId, 'deck-match-counts'), queryFn: () => deckApi.getMatchCounts() });
  const everPlayed: DeckMatchCounts | null = countsQuery.data ?? null;

  const { refetch: refetchDetail } = detailQuery;
  const { refetch: refetchCounts } = countsQuery;
  const load = useCallback(async () => {
    await Promise.all([refetchCounts(), refetchDetail()]);
  }, [refetchCounts, refetchDetail]);

  // Outside a season the figures are all time, and so is the Elo
  const seasonal = detail?.season != null;
  const eloQuery = useQuery({
    queryKey: podKey(podId, 'elo-history', playerId, 'all'),
    queryFn: () => podDynamicsApi.getEloHistory(playerId, 'all'),
    enabled: detail != null && !seasonal && !podless,
  });
  const allTimeElo = eloQuery.data && eloQuery.data.games_rated > 0 ? eloQuery.data.current_elo : null;

  // A deck waiting to be kept shows in its review, not among the decks
  const decks = useMemo(() => {
    const waiting = new Set(pending.pendingDecks.map((deck) => deck.id));
    return (detail?.decks ?? []).filter((deck) => !waiting.has(deck.deck_id));
  }, [detail, pending.pendingDecks]);
  const powerQuery = useQuery({
    queryKey: podKey(podId, 'power-rankings', 'all', listStamp),
    queryFn: () => powerApi.rankings('all'),
    staleTime: 0,
  });
  const powers = useMemo(
    () => Object.fromEntries((powerQuery.data?.decks ?? []).map((deck) => [deck.deck_id, deck.power])),
    [powerQuery.data],
  );

  // The deck sheet is opened by the address: ?deck=new adds, ?deck=<id> edits one of yours
  const editingStats = deckParam && deckParam !== NEW_DECK ? (decks.find((deck) => deck.deck_id === deckParam) ?? null) : null;
  const editing = useMemo(() => (editingStats ? asDeck(editingStats, playerId) : null), [editingStats, playerId]);
  const sheetOpen = deckParam === NEW_DECK || editing != null;
  // Judged on the server's answer, not a saved one that may predate the deck
  const unknownDeck = deckParam != null && deckParam !== NEW_DECK && detail != null && !detailQuery.isFetching && editing == null;

  const here = useCallback((next: { tab?: MeTab; deck?: string } = {}) => meAddress({ tab, ...next }), [tab]);

  // A deck that is not yours, or is gone: just the profile
  useEffect(() => {
    if (unknownDeck) navigate(here(), { replace: true });
  }, [unknownDeck, navigate, here]);

  // Back to where the sheet was opened from; opened cold, to the profile under it
  const closeDeckSheet = () => (location.key === 'default' ? navigate(here(), { replace: true }) : navigate(-1));

  // The decks first, then their power again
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
  // Elo is the pod's
  const figures = profileFigures(
    detail
      ? { elo: seasonal ? detail.season_elo : allTimeElo, wins: detail.wins, games: detail.total_games }
      : {},
  ).filter((figure) => !podless || figure.key !== 'elo');
  const favorites = profileFavorites({ color: detail?.favorite_single_color, identity: detail?.favorite_color_combo });

  return (
    <>
      <TopBar leading={podless ? null : <SeasonSelector />} actions={<IconButton icon="sliders" label="Settings" variant="plain" to={routes.settings()} />} />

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
      {favorites.length > 0 && <FavoriteFigures className="mt-4" favorites={favorites} />}

      <ProfileBadges playerId={playerId} className="mt-6" />

      {podless ? null : (
        <Segmented
          className="mt-[26px]"
          kind="tabs"
          label="Show"
          idBase="me"
          options={ME_TABS.map((value) => ({ value, label: TAB_LABELS[value] }))}
          value={tab}
          onChange={(next) => navigate(meAddress({ tab: next }), { replace: true })}
        />
      )}

      <div
        className={podless ? 'mt-[26px]' : 'mt-3.5'}
        {...(podless ? {} : { role: 'tabpanel', id: `me-panel-${tab}`, 'aria-labelledby': `me-tab-${tab}` })}
      >
        {tab === 'decks' && (
          <>
            <AddDeckTile bar className="mb-4" onClick={() => navigate(here({ deck: NEW_DECK }))} />
            <PendingDeckReview
              className="mt-0 mb-6"
              pendingDecks={pending.pendingDecks}
              onAccept={keepPending}
              onDelete={deletePending}
              isLoading={pending.loading}
            />
            <DeckGrid>
              {decks.map((deck) => (
                <DeckTile
                  key={deck.deck_id}
                  large
                  name={deck.deck_name}
                  sub={deck.commander}
                  art={deck.commander_image_url}
                  colors={deck.colors}
                  commander={deck.commander}
                  winRate={winRateOf(deck.wins, deck.games_played)}
                  wins={deck.wins}
                  losses={deck.losses}
                  power={powers[deck.deck_id]}
                  off={deck.disabled ? 'Disabled' : undefined}
                  to={routes.deck(deck.deck_id)}
                  corner={<IconButton icon="edit" label={`Edit ${deck.deck_name}`} variant="scrim" size="s" iconSize={16} to={here({ deck: deck.deck_id })} />}
                />
              ))}
            </DeckGrid>
          </>
        )}
        {tab === 'games' && <ProfileGames playerId={playerId} />}
        {tab === 'rivals' && <ProfileRivals playerId={playerId} playerName={name} playerPhoto={photo} />}
        {tab === 'style' && (
          <ProfileStyle playerId={playerId} onCommanders={() => navigate(meAddress({ tab: 'decks' }), { replace: true })} className="mt-5" />
        )}
      </div>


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
