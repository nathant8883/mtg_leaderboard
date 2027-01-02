import { homeSeasonEvents, homeSeasonLine, pickHomeEvent } from '@podpal/core';
import { useMemo, useState } from 'react';

import { CreatePodModal } from '../components/CreatePodModal';
import { Everyone } from '../components/home/Everyone';
import { HomeDecks } from '../components/home/HomeDecks';
import { HomeEvent } from '../components/home/HomeEvent';
import { HomeGames } from '../components/home/HomeGames';
import { HomeHeader } from '../components/home/HomeHeader';
import { HomePulse } from '../components/home/HomePulse';
import { HomeStandings } from '../components/home/HomeStandings';
import { LastGame } from '../components/home/LastGame';
import { PodsSheet } from '../components/home/PodsSheet';
import { useHomeData, useUnsyncedGames } from '../components/home/useHomeData';
import { HomeNight } from '../components/nights/HomeNight';
import { useNights } from '../components/nights/useNights';
import { useShell } from '../components/MainLayout.context';
import { useAuth } from '../contexts/AuthContext';
import { usePod } from '../contexts/PodContext';
import { useSeason } from '../contexts/SeasonContext';
import { routes } from '../routes';
import { avatarSrc, Button, EmptyState } from '../ui';

/**
 * Home, the Pod tab: the header, the stats strip, the podium, the last game, the games, the
 * top decks and the live or next event. A signed-in player with no pod gets Everyone.
 */
export function Dashboard() {
  const { currentPlayer, isGuest } = useAuth();
  const { currentPod, pendingInvites, loading: podLoading } = usePod();
  const { selected, currentSeason, seasons } = useSeason();
  const { openUnsynced, unsynced } = useShell();
  const [podsOpen, setPodsOpen] = useState(false);
  const [creating, setCreating] = useState(false);

  const me = !isGuest && currentPlayer ? currentPlayer : null;
  const { data, status, reload } = useHomeData(me?.id ?? null, currentPod?.id ?? null, selected);
  const unsyncedGames = useUnsyncedGames(unsynced);
  const { nights } = useNights(me ? currentPod?.id : null);
  // Only the season being looked at: a finished event from last season does not lead home
  const seasonEvents = useMemo(() => homeSeasonEvents(data.events, selected, currentSeason?.number), [data.events, selected, currentSeason?.number]);
  const artByDeck = useMemo(
    () => new Map(data.decks.flatMap((deck) => (deck.commander_image_url ? [[deck.deck_id, deck.commander_image_url] as const] : []))),
    [data.decks],
  );

  if (me && !currentPod && !podLoading) return <Everyone />;

  const [last, ...earlier] = data.games;
  const games = <HomeGames className="mt-[18px]" games={earlier} unsynced={unsyncedGames} onUnsynced={openUnsynced} artByDeck={artByDeck} />;
  const waiting = (me && !currentPod) || status === 'loading';
  // Nothing played: not this season, and nothing before it to show either
  const empty = status === 'ready' && data.games.length === 0 && !(data.stats && data.stats.total_games > 0);

  let body;
  if (!me) {
    // Offline mode: no pod to show, only what is waiting on this device
    body = (
      <>
        {games}
        <EmptyState className="mt-8" icon="users" title="No pod">
          <Button size="s" to={routes.quickPlay()}>
            Quick game
          </Button>
        </EmptyState>
      </>
    );
  } else if (waiting) {
    body = (
      <div className="home-wait" aria-busy="true">
        <div className="home-wait__cards">
          <i />
          <i />
          <i />
        </div>
        <div className="home-wait__block" />
      </div>
    );
  } else if (status === 'failed') {
    body = (
      <>
        {games}
        <EmptyState className="mt-8" title="Couldn't load the pod">
          <Button size="s" onClick={reload}>
            Try again
          </Button>
        </EmptyState>
      </>
    );
  } else if (empty) {
    body = (
      <>
        {games}
        <EmptyState className="mt-8" icon="dice" title={selected === 'current' ? 'No games this season' : 'No games'}>
          <Button size="s" to={routes.matchTracker()}>
            Start a game
          </Button>
        </EmptyState>
        <HomeNight className="mt-[26px]" nights={nights} meId={me.id} />
        <HomeEvent className="mt-[26px]" events={seasonEvents} decks={data.decks} standings={data.players} meId={me.id} />
      </>
    );
  } else {
    // An event being played now leads the page, where today's banner for it was
    const live = pickHomeEvent(seasonEvents)?.state === 'live';
    const event = <HomeEvent className="mt-[26px]" events={seasonEvents} decks={data.decks} standings={data.players} meId={me.id} />;
    body = (
      <>
        <HomePulse className="mt-8" stats={data.stats} standings={data.players} />
        <HomeNight className="mt-[26px]" nights={nights} meId={me.id} />
        {live ? event : null}
        <HomeStandings className="mt-[22px]" standings={data.players} />
        {last ? <LastGame className="mt-[26px]" game={last} /> : null}
        {games}
        <HomeDecks className="mt-[26px]" decks={data.decks} />
        {live ? null : event}
      </>
    );
  }

  return (
    <>
      <HomeHeader
        pod={me && currentPod?.id ? { id: currentPod.id, src: currentPod.custom_image } : null}
        name={me ? (currentPod?.name ?? '') : 'PodPal'}
        onPods={me && currentPod ? () => setPodsOpen(true) : undefined}
        invites={pendingInvites.length}
        season={me && currentPod ? homeSeasonLine(selected, currentSeason, seasons) : null}
        me={me ? { name: me.name, src: avatarSrc(me.custom_avatar, me.picture) } : null}
      />
      {body}

      <PodsSheet open={podsOpen} onClose={() => setPodsOpen(false)} onNewPod={() => setCreating(true)} />
      {creating && <CreatePodModal onClose={() => setCreating(false)} />}
    </>
  );
}
