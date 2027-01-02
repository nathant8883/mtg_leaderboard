import { buildHomePulse, homeSeasonEvents, homeSeasonLine, pickHomeEvent } from '@podpal/core';
import { podsGetUserPodsOptions } from '@podpal/api-client/query';
import { useQuery } from '@tanstack/react-query';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { View } from 'react-native';

import { UnsyncedGamesSheet, useUnsyncedGames } from '@/components/shell/UnsyncedGames';
import { HomeDecks } from '@/features/home/HomeDecks';
import { HomeEvent, HomeEventResume } from '@/features/home/HomeEvent';
import { HomeGames } from '@/features/home/HomeGames';
import { HomeHeader } from '@/features/home/HomeHeader';
import { HomeRecap } from '@/features/home/HomeRecap';
import { HomeStandings } from '@/features/home/HomeStandings';
import { LastGame } from '@/features/home/LastGame';
import { useHomeData } from '@/features/home/useHomeData';
import { HomeNight } from '@/features/nights/HomeNight';
import { usePendingCounts } from '@/features/manage/queries';
import { NewPodSheet } from '@/features/manage/pods/PodForm';
import { PodsSheet } from '@/features/manage/pods/PodsList';
import { useSeason } from '@/features/stats/season';
import { useAuth } from '@/lib/auth/AuthProvider';
import { makeStyles, useTheme } from '@/theme';
import { avatarSrc, Button, elevationStyle, EmptyState, PulseStrip, Screen } from '@/ui';

/**
 * Home, the Pod tab: the header, the stats strip, the live or next game night, the podium, the
 * last game, the games, the top decks and the live or next event. A player with no pod is sent to Everyone.
 */
export function HomeScreen() {
  const { player } = useAuth();
  const podId = player?.current_pod_id ?? null;

  // Only while home is the page in view: it stays mounted under the other tabs
  useFocusEffect(
    useCallback(() => {
      if (player && !podId) router.replace('/everyone');
    }, [player, podId]),
  );

  const styles = useStyles();
  if (!player || !podId) return <View style={styles.blank} />;
  return <Home />;
}

function Home() {
  const styles = useStyles();
  const { name: theme } = useTheme();
  const { player } = useAuth();
  const podId = player?.current_pod_id ?? null;
  const pods = useQuery(podsGetUserPodsOptions());
  const { pendingInvites } = usePendingCounts();
  const { selected, currentSeason, seasons } = useSeason();
  const { data, status, refreshing, onRefresh } = useHomeData(podId);
  const queue = useUnsyncedGames();
  const [podsOpen, setPodsOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [unsyncedOpen, setUnsyncedOpen] = useState(false);

  const pod = pods.data?.find((one) => one.id === podId);
  // Only the season being looked at: a finished event from last season does not lead home
  const seasonEvents = useMemo(() => homeSeasonEvents(data.events, selected, currentSeason?.number), [data.events, selected, currentSeason?.number]);
  const artByDeck = useMemo(
    () => new Map(data.decks.flatMap((deck) => (deck.commander_image_url ? [[deck.deck_id, deck.commander_image_url] as const] : []))),
    [data.decks],
  );
  const pulse = useMemo(() => buildHomePulse(data.stats, data.players), [data.stats, data.players]);

  const [last, ...earlier] = data.games;
  const games = (
    <HomeGames style={styles.games} games={earlier} unsynced={queue.pending} onUnsynced={() => setUnsyncedOpen(true)} artByDeck={artByDeck} />
  );
  const event = <HomeEvent style={styles.block} events={seasonEvents} decks={data.decks} standings={data.players} meId={player?.id} />;
  const night = <HomeNight style={styles.standings} podId={podId} myId={player?.id} />;
  // Nothing played: not this season, and nothing before it to show either
  const empty = status === 'ready' && data.games.length === 0 && !(data.stats && data.stats.total_games > 0);

  let body;
  if (status === 'loading') {
    body = (
      <View style={styles.wait} accessibilityState={{ busy: true }}>
        <View style={styles.waitCards}>
          <View style={[styles.waitCard, elevationStyle(theme, 1)]} />
          <View style={[styles.waitCard, elevationStyle(theme, 1)]} />
          <View style={[styles.waitCard, elevationStyle(theme, 1)]} />
        </View>
        <View style={[styles.waitBlock, elevationStyle(theme, 1)]} />
      </View>
    );
  } else if (status === 'failed') {
    body = (
      <>
        {games}
        <EmptyState style={styles.empty} title="Couldn't load the pod">
          <Button size="s" onPress={onRefresh}>
            Try again
          </Button>
        </EmptyState>
      </>
    );
  } else if (empty) {
    body = (
      <>
        <HomeRecap style={styles.first} />
        <HomeEventResume style={styles.first} />
        {night}
        {games}
        <EmptyState style={styles.empty} icon="dice" title={selected === 'current' ? 'No games this season' : 'No games'}>
          <Button size="s" href={{ pathname: '/tracker', params: { mode: 'new' } }}>
            Start a game
          </Button>
        </EmptyState>
        {event}
      </>
    );
  } else {
    // An event being played now leads the page, where today's banner for it was
    const live = pickHomeEvent(seasonEvents)?.state === 'live';
    body = (
      <>
        {pulse.length > 0 ? <PulseStrip style={styles.pulse} label="Pod stats" cards={pulse} /> : null}
        <HomeRecap style={styles.standings} />
        <HomeEventResume style={styles.standings} />
        {night}
        {live ? event : null}
        <HomeStandings style={styles.standings} standings={data.players} />
        {last ? <LastGame style={styles.block} game={last} /> : null}
        {games}
        <HomeDecks style={styles.block} decks={data.decks} />
        {live ? null : event}
      </>
    );
  }

  return (
    <>
      <Screen
        edges={['left', 'right']}
        refreshing={refreshing}
        onRefresh={onRefresh}
        testID="home"
        header={
          <HomeHeader
            pod={pod ? { id: pod.id, src: pod.custom_image } : null}
            name={pod?.name ?? ''}
            onPods={() => setPodsOpen(true)}
            invites={pendingInvites}
            season={homeSeasonLine(selected, currentSeason, seasons)}
            me={player ? { name: player.name, src: avatarSrc(player.custom_avatar, player.picture) } : null}
          />
        }
      >
        {body}
      </Screen>

      <PodsSheet
        open={podsOpen}
        onClose={() => setPodsOpen(false)}
        onNewPod={() => {
          setPodsOpen(false);
          setCreating(true);
        }}
      />
      <NewPodSheet open={creating} onClose={() => setCreating(false)} />
      <UnsyncedGamesSheet open={unsyncedOpen} onClose={() => setUnsyncedOpen(false)} queue={queue} />
    </>
  );
}

const useStyles = makeStyles(({ colors, radius, space }) => ({
  blank: { flex: 1, backgroundColor: colors.bgCanvas },
  pulse: { marginTop: space[8] },
  first: { marginTop: space[6] },
  standings: { marginTop: 22 },
  block: { marginTop: 26 },
  games: { marginTop: 18 },
  empty: { marginTop: space[8] },
  // Before the first answer: the page's shape, empty
  wait: { gap: space[6], marginTop: space[8] },
  waitCards: { flexDirection: 'row', gap: 10, overflow: 'hidden', marginRight: -space.gutter },
  waitCard: { width: 158, height: 128, borderRadius: radius.md, backgroundColor: colors.bgSurface },
  waitBlock: { height: 248, borderRadius: radius.md, backgroundColor: colors.bgSurface },
}));
