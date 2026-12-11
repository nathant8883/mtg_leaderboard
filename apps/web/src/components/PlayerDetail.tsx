import { bestDeck, headToHead, profileFavorites, rarityForPlace, winRateOf, type HeadToHeadRecord } from '@podpal/core';
import { isAxiosError } from 'axios';
import { useCallback, useEffect, useState } from 'react';
import { Navigate, useParams } from 'react-router-dom';

import { useAuth } from '../contexts/AuthContext';
import { usePod } from '../contexts/PodContext';
import { useSeason } from '../contexts/SeasonContext';
import { routes } from '../routes';
import { playerApi, podDynamicsApi, type PlayerDetail as PlayerDetailType } from '../services/api';
import { ArtHero, Avatar, avatarSrc, Button, DeckRail, DeckTile, EmptyState, HeadToHead, IconFigures, LoadFailed } from '../ui';
import { FavoriteFigures } from './FavoriteFigures';
import { ProfileBadges } from './me/ProfileBadges';
import { ProfileStyle } from './me/ProfileStyle';
import SeasonSelector from './SeasonSelector';

/** Another player's page: their best deck's art, their figures, you against them, their decks and badges. */
function PlayerDetail() {
  const { playerId } = useParams<{ playerId: string }>();
  const { currentPlayer, isGuest } = useAuth();
  const { currentPod, loading: podLoading } = usePod();
  const { selected: season } = useSeason();
  const [detail, setDetail] = useState<PlayerDetailType | null>(null);
  // 'missing' when there is no such player, 'failed' when the request did not get through
  const [problem, setProblem] = useState<'missing' | 'failed' | null>(null);
  const [allTimeElo, setAllTimeElo] = useState<number | null>(null);
  const [versus, setVersus] = useState<HeadToHeadRecord | null>(null);

  const me = !isGuest && currentPlayer ? currentPlayer : null;
  const myId = me?.id;

  const load = useCallback(async () => {
    if (!playerId) return;
    try {
      setDetail(await playerApi.getDetail(playerId, season));
      setProblem(null);
    } catch (err) {
      console.error('Error loading player:', err);
      setProblem(isAxiosError(err) && err.response ? 'missing' : 'failed');
    }
  }, [playerId, season]);

  useEffect(() => {
    load();
    window.addEventListener('podSwitched', load);
    return () => window.removeEventListener('podSwitched', load);
  }, [load]);

  // Outside a season the figures are all time, and so is the Elo
  const loaded = detail?.player_id === playerId ? detail : null;
  const seasonal = loaded?.season != null;
  useEffect(() => {
    if (!loaded || seasonal || !playerId) return;
    let stale = false;
    setAllTimeElo(null);
    podDynamicsApi
      .getEloHistory(playerId, 'all')
      .then((history) => {
        if (!stale) setAllTimeElo(history.games_rated > 0 ? history.current_elo : null);
      })
      .catch(() => {
        // No figure is drawn
      });
    return () => {
      stale = true;
    };
  }, [loaded, seasonal, playerId]);

  // You against them, from the matchups Stats draws its rivals from
  useEffect(() => {
    if (!myId || !playerId || myId === playerId) {
      setVersus(null);
      return;
    }
    let stale = false;
    setVersus(null);
    podDynamicsApi
      .getMatchups(season)
      .then((data) => {
        if (!stale) setVersus(headToHead(data.matchups, myId, playerId));
      })
      .catch(() => {
        // The bar is left out
      });
    return () => {
      stale = true;
    };
  }, [myId, playerId, season]);

  // Signed in without a pod: there is nobody to look at
  if (me && !currentPod && !podLoading) return <Navigate to={routes.home()} replace />;

  if (!loaded) {
    if (!problem) return null;
    if (problem === 'failed') return <LoadFailed onRetry={load} className="mt-16" />;
    return (
      <EmptyState icon="profile" title="Player not found" className="mt-16">
        <Button size="s" to={routes.home()}>
          Home
        </Button>
      </EmptyState>
    );
  }

  const name = loaded.player_name;
  const photo = avatarSrc(loaded.custom_avatar, loaded.picture);
  const hero = bestDeck(loaded.decks);
  const elo = seasonal ? loaded.season_elo : allTimeElo;
  const figures = [
    ...(elo != null ? [{ key: 'elo', value: Math.round(elo), word: 'Elo' }] : []),
    { key: 'wins', value: loaded.wins, word: loaded.wins === 1 ? 'win' : 'wins' },
    { key: 'games', value: loaded.total_games, word: loaded.total_games === 1 ? 'game' : 'games' },
  ];
  const favorites = profileFavorites({ color: loaded.favorite_single_color, identity: loaded.favorite_color_combo });

  return (
    <>
      <ArtHero art={hero?.commander_image_url} height={190} veiled actions={<SeasonSelector />} />

      <div className="relative z-[2] -mt-11">
        <Avatar
          name={name}
          src={photo}
          size="l"
          ring={loaded.rank != null && loaded.rank <= 3 ? rarityForPlace(loaded.rank) : undefined}
          className="shadow-[0_0_0_4px_var(--color-bg-canvas)]"
          decorative
        />
        <h1 className="mt-2.5 type-display-l">{name}</h1>
        <IconFigures className="mt-3" items={figures} />
        {favorites.length > 0 && <FavoriteFigures className="mt-4" favorites={favorites} />}
      </div>

      {me && versus && (
        <section className="mt-[22px]">
          <h2 className="mb-3 type-display-s">You vs {name}</h2>
          <HeadToHead
            className="mt-[26px]"
            left={{ name: me.name, src: avatarSrc(me.custom_avatar, me.picture), me: true, wins: versus.mine }}
            right={{ name, src: photo, wins: versus.theirs }}
          />
        </section>
      )}

      {loaded.decks.length > 0 && (
        <DeckRail className="mt-[22px]">
          {loaded.decks.map((deck) => (
            <DeckTile
              key={deck.deck_id}
              name={deck.deck_name}
              sub={deck.commander}
              art={deck.commander_image_url}
              colors={deck.colors}
              commander={deck.commander}
              winRate={winRateOf(deck.wins, deck.games_played)}
              wins={deck.wins}
              losses={deck.losses}
              className={deck.disabled ? 'opacity-55 grayscale' : undefined}
              to={isGuest ? undefined : routes.deck(deck.deck_id)}
            />
          ))}
        </DeckRail>
      )}

      <section className="mt-[30px]">
        <h2 className="mb-3 type-display-s">Style</h2>
        <ProfileStyle playerId={loaded.player_id} playerName={name} viewerId={me?.id} />
      </section>

      <ProfileBadges playerId={loaded.player_id} />
    </>
  );
}

export default PlayerDetail;
