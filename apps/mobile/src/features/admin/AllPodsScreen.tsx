/**
 * All pods, from the Pods sheet: every pod for a site admin, otherwise the pods I am an admin of,
 * with their players, games and decks. A pod opens its page.
 */
import type { AdminPlayer } from '@podpal/api-client';
import { adminGamesIn, adminPlayerRows, ALL_PODS_TABS, countLabel, filterAdminPods, hasAllPods, type AdminGameFilter, type AllPodsTab } from '@podpal/core';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState, type ReactNode } from 'react';

import { useAdminDecks, useAdminGames, useAdminPlayers, useAdminTotals, useDeckGameCounts, useGamesRange, useMyPods } from '@/features/admin/adminData';
import { ListPage, type ListSection } from '@/features/admin/ListPage';
import { decksTab, gamesTab, ListState } from '@/features/admin/listTabs';
import { PodAvatar } from '@/features/admin/parts';
import { useHiddenByDelete } from '@/features/admin/pendingDeletes';
import { PlayerSheet } from '@/features/admin/PlayerSheet';
import { NewPodSheet } from '@/features/manage/pods/PodForm';
import { figure, PodHead } from '@/features/manage/pods/PodHead';
import { useUserPods } from '@/features/manage/pods/userPods';
import { usePullToRefresh } from '@/features/stats/usePullToRefresh';
import { useAuth } from '@/lib/auth/AuthProvider';
import { makeStyles } from '@/theme';
import { Avatar, avatarSrc, IconButton, Input, Row, Segmented, TopBar } from '@/ui';

const ADD_LABEL: Record<AllPodsTab, string> = { pods: 'New pod', players: 'New player', games: 'New game', decks: 'New deck' };

const back = () => (router.canGoBack() ? router.back() : router.replace('/'));

export function AllPodsScreen() {
  const { player } = useAuth();
  const { query, pods } = useUserPods();
  if (hasAllPods(player, pods)) return <AllPods site={Boolean(player?.is_superuser)} />;
  if (query.isPending) return null;
  // One pod or none to manage: its page says it all
  return <Redirect href={player?.current_pod_id ? { pathname: '/pod/[podId]', params: { podId: player.current_pod_id } } : '/'} />;
}

function AllPods({ site }: { site: boolean }) {
  const styles = useStyles();
  const { player: me } = useAuth();
  const params = useLocalSearchParams<{ tab?: string; owner?: string }>();
  const tab: AllPodsTab = ALL_PODS_TABS.find((one) => one.value === params.tab)?.value ?? 'pods';
  const [query, setQuery] = useState('');
  const [gameFilter, setGameFilter] = useState<AdminGameFilter>('all');
  const [owner, setOwner] = useState(params.owner ?? 'all');
  // The player in the sheet: one of the list, 'new', or nobody
  const [editing, setEditing] = useState<AdminPlayer | 'new' | null>(null);
  const [newPod, setNewPod] = useState(false);

  const range = useGamesRange();
  const hidden = useHiddenByDelete();
  const podsQuery = useMyPods();
  const playersQuery = useAdminPlayers();
  const decksQuery = useAdminDecks();
  const counts = useDeckGameCounts();
  const totals = useAdminTotals();
  const games = useAdminGames(range.start, tab === 'games' && range.known);
  const { refreshing, onRefresh } = usePullToRefresh([podsQuery, playersQuery, decksQuery, counts, totals, ...(tab === 'games' ? [games] : [])]);

  const pods = (podsQuery.data ?? []).filter((pod) => !hidden('pod', pod.id));
  const players = (playersQuery.data ?? []).filter((one) => !hidden('player', one.id));
  const decks = (decksQuery.data ?? []).filter((deck) => !hidden('deck', deck.id) && !hidden('player', deck.player_id));
  const gamesOf = (podId: string) => totals.data?.pods[podId]?.games ?? 0;

  const switchTab = (next: AllPodsTab) => {
    setQuery('');
    router.setParams({ tab: next });
  };

  // New decks and players are a site admin's; anyone here records games and makes pods
  const canAdd = site || tab === 'games' || tab === 'pods';
  const add = () => {
    if (tab === 'games') router.push({ pathname: '/admin/game/[matchId]', params: { matchId: 'new' } });
    else if (tab === 'decks') router.push({ pathname: '/admin/deck/[deckId]', params: { deckId: 'new' } });
    else if (tab === 'players') setEditing('new');
    else setNewPod(true);
  };

  let panel: ReactNode;
  let sections: ListSection[] = [];
  if (tab === 'games') {
    const list = adminGamesIn(games.games, range.start, range.end).filter((game) => !hidden('game', game.id) && !hidden('pod', game.pod_id));
    const made = gamesTab({
      games: list,
      pods,
      filter: gameFilter,
      onFilter: setGameFilter,
      query,
      loading: games.pending || !range.known,
      failed: games.failed && list.length === 0,
      onRetry: () => void games.refetch(),
    });
    sections = made.sections;
    panel = made.head;
  } else if (tab === 'decks') {
    const made = decksTab({
      decks,
      players,
      counts: counts.data ?? {},
      owner,
      onOwner: setOwner,
      query,
      loading: decksQuery.isPending,
      failed: decksQuery.isError && !decksQuery.data,
      onRetry: () => void decksQuery.refetch(),
    });
    sections = made.sections;
    panel = made.head;
  } else if (tab === 'players') {
    const rows = adminPlayerRows(players, decks, totals.data?.players ?? {}, query).map((row) => ({
      key: row.player.id,
      render: () => (
        <Row
          leading={<Avatar name={row.player.name} src={avatarSrc(row.player.custom_avatar, row.player.picture)} me={row.player.id === me?.id} decorative />}
          title={row.player.name}
          sub={row.sub}
          chevron
          onPress={() => setEditing(row.player)}
        />
      ),
    }));
    const failed = playersQuery.isError && !playersQuery.data;
    if (rows.length > 0) sections = [{ key: 'players', rows }];
    panel = <ListState loading={playersQuery.isPending} failed={failed} onRetry={() => void playersQuery.refetch()} empty={rows.length === 0} icon="profile" title="No players" />;
  } else {
    const rows = filterAdminPods(pods, query).map((pod) => ({
      key: pod.id,
      render: () => (
        <Row
          leading={<PodAvatar name={pod.name} src={pod.custom_image} />}
          title={pod.name}
          sub={`${countLabel(pod.member_count, 'player')} · ${countLabel(gamesOf(pod.id), 'game')}`}
          chevron
          href={{ pathname: '/pod/[podId]', params: { podId: pod.id } }}
        />
      ),
    }));
    const failed = podsQuery.isError && !podsQuery.data;
    if (rows.length > 0) sections = [{ key: 'pods', rows }];
    panel = <ListState loading={podsQuery.isPending} failed={failed} onRetry={() => void podsQuery.refetch()} empty={rows.length === 0} icon="users" title="No pods" />;
  }

  const open = editing && editing !== 'new' ? editing : null;

  return (
    <>
      <ListPage
        testID="all-pods"
        refreshing={refreshing}
        onRefresh={onRefresh}
        sections={sections}
        head={
          <>
            <TopBar onBack={back} actions={canAdd ? <IconButton icon="plus" label={ADD_LABEL[tab]} onPress={add} /> : undefined} />
            <PodHead
              name="All pods"
              figures={
                podsQuery.data && playersQuery.data && totals.data
                  ? [figure(pods.length, 'pod'), figure(players.length, 'player'), figure(pods.reduce((sum, pod) => sum + gamesOf(pod.id), 0), 'game')]
                  : []
              }
            />
            <Segmented options={ALL_PODS_TABS} value={tab} onChange={switchTab} kind="tabs" label="All pods" style={styles.tabs} testID="all-pods-tabs" />
            <Input icon="search" placeholder="Search" accessibilityLabel="Search" value={query} onChangeText={setQuery} autoCorrect={false} returnKeyType="search" style={styles.search} />
            {panel}
          </>
        }
      />

      <PlayerSheet
        player={editing}
        onClose={() => setEditing(null)}
        deckCount={open ? decks.filter((deck) => deck.player_id === open.id).length : 0}
        onDecks={(playerId) => {
          switchTab('decks');
          setOwner(playerId);
        }}
        pods={site && open ? pods.filter((pod) => open.pod_ids.includes(pod.id)) : undefined}
      />
      <NewPodSheet open={newPod} onClose={() => setNewPod(false)} />
    </>
  );
}

const useStyles = makeStyles(({ space }) => ({
  tabs: { marginTop: space[4] },
  search: { marginTop: space[3] },
}));
