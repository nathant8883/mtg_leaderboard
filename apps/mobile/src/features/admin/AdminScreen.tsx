/**
 * Admin, opened from Me's settings: for a superuser every pod, for anyone else the pods they are
 * an admin of; their games, decks, players and pods, with a search and filter chips. The + adds one
 * of whatever the tab shows, when it is theirs to add.
 */
import type { AdminPlayer, MatchResponse, PodSummary } from '@podpal/api-client';
import {
  ADMIN_TABS,
  adminDeckChips,
  adminDeckGroups,
  adminGameChips,
  adminGameDay,
  adminGamesIn,
  adminPlayerRows,
  countLabel,
  filterAdminGames,
  filterAdminPods,
  formatGameLength,
  gameArts,
  gameWinner,
  groupGamesByWeek,
  sameGameFilter,
  type AdminGameFilter,
  type AdminTab,
} from '@podpal/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';

import { useAdminDecks, useAdminGames, useAdminPlayers, useAdminTotals, useDeckGameCounts, useMyPods } from '@/features/admin/adminData';
import { ChipRail, CountTrail, ListHead, PodAvatar } from '@/features/admin/parts';
import { sendHeldDeletes, useHiddenByDelete } from '@/features/admin/pendingDeletes';
import { PlayerSheet } from '@/features/admin/PlayerSheet';
import { NewPodSheet } from '@/features/manage/pods/PodForm';
import { GameThumb } from '@/features/stats/MatchCard';
import { useSeason } from '@/features/stats/season';
import { SeasonSelector } from '@/features/stats/SeasonSelector';
import { usePullToRefresh } from '@/features/stats/usePullToRefresh';
import { useAuth } from '@/lib/auth/AuthProvider';
import { makeStyles } from '@/theme';
import { ArtThumb, Avatar, avatarSrc, Chip, EmptyState, Group, IconButton, Input, LoadFailed, Loading, Row, Screen, Segmented, Sheet, Text } from '@/ui';

const ADD_LABEL: Record<AdminTab, string> = { games: 'New game', decks: 'New deck', players: 'New player', pods: 'New pod' };

function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace('/me/settings');
}

function isTab(value: unknown): value is AdminTab {
  return ADMIN_TABS.some((tab) => tab.value === value);
}

export function AdminScreen() {
  const styles = useStyles();
  const params = useLocalSearchParams<{ tab?: string; owner?: string }>();
  const [tab, setTab] = useState<AdminTab>(isTab(params.tab) ? params.tab : 'games');
  const [query, setQuery] = useState('');
  const [gameFilter, setGameFilter] = useState<AdminGameFilter>('all');
  const [owner, setOwner] = useState(params.owner ?? 'all');
  // The player in the sheet: a player, 'new', or nobody
  const [editing, setEditing] = useState<AdminPlayer | 'new' | null>(null);
  const [newPod, setNewPod] = useState(false);
  // A player's pods, to pick one of
  const [podChoices, setPodChoices] = useState<string[] | null>(null);

  // Leaving Admin sends the deletes still held
  useEffect(() => () => sendHeldDeletes(), []);

  // Games are loaded a season at a time: the one chosen, or all of them for All time
  const season = useSeason();
  const start = season.selected === 'all' ? null : (season.selectedSeason?.start ?? null);
  const end = season.selected === 'all' ? null : (season.selectedSeason?.end ?? null);
  const seasonKnown = !season.isLoading && (season.selected === 'all' || season.selectedSeason != null || season.seasons.length === 0);

  const pods = useMyPods();
  const games = useAdminGames(start, tab === 'games' && seasonKnown);
  const totals = useAdminTotals();
  const decks = useAdminDecks();
  const counts = useDeckGameCounts();
  const players = useAdminPlayers();
  const hidden = useHiddenByDelete();

  // New decks and players are a superuser's; anyone here records games and makes pods
  const { player: me } = useAuth();
  const canAdd = Boolean(me?.is_superuser) || tab === 'games' || tab === 'pods';
  const add = () => {
    if (tab === 'games') router.push({ pathname: '/admin/game/[matchId]', params: { matchId: 'new' } });
    else if (tab === 'decks') router.push({ pathname: '/admin/deck/[deckId]', params: { deckId: 'new' } });
    else if (tab === 'players') setEditing('new');
    else setNewPod(true);
  };

  const switchTab = (next: AdminTab) => {
    setTab(next);
    setQuery('');
  };

  const allGames = adminGamesIn(games.games, start, end).filter((game) => !hidden('game', game.id));
  const allDecks = (decks.data ?? []).filter((deck) => !hidden('deck', deck.id));
  const allPlayers = (players.data ?? []).filter((player) => !hidden('player', player.id));
  const allPods = (pods.data ?? []).filter((pod) => !hidden('pod', pod.id));

  const { refreshing, onRefresh } = usePullToRefresh([games, decks, counts, players, totals]);

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh} scrollProps={{ keyboardShouldPersistTaps: 'handled' }}>
      <View style={styles.bar}>
        <IconButton icon="back" label="Back" variant="plain" onPress={goBack} />
        {canAdd ? <IconButton icon="plus" label={ADD_LABEL[tab]} onPress={add} /> : <View />}
      </View>
      <Text variant="displayL" accessibilityRole="header" style={styles.title}>
        Admin
      </Text>

      <Segmented options={ADMIN_TABS} value={tab} onChange={switchTab} kind="tabs" label="Admin" style={styles.tabs} />

      <Input icon="search" placeholder="Search" accessibilityLabel="Search" value={query} onChangeText={setQuery} autoCorrect={false} returnKeyType="search" style={styles.search} />

      {tab === 'games' ? (
        <GamesTab
          games={allGames}
          pods={allPods}
          filter={gameFilter}
          onFilter={setGameFilter}
          query={query}
          loading={games.pending || !seasonKnown}
          failed={games.failed && allGames.length === 0}
          onRetry={() => void games.refetch()}
        />
      ) : null}

      {tab === 'decks' ? (
        <DecksTab
          decks={allDecks}
          players={allPlayers}
          counts={counts.data ?? {}}
          owner={owner}
          onOwner={setOwner}
          query={query}
          loading={decks.isPending}
          failed={decks.isError && !decks.data}
          onRetry={() => void decks.refetch()}
        />
      ) : null}

      {tab === 'players' ? (
        players.isPending ? (
          <Loading />
        ) : players.isError && !players.data ? (
          <LoadFailed onRetry={() => void players.refetch()} />
        ) : (
          <PlayersList players={allPlayers} decks={allDecks} gameCounts={totals.data?.players ?? {}} query={query} onOpen={setEditing} />
        )
      ) : null}

      {tab === 'pods' ? (
        pods.isPending ? (
          <Loading />
        ) : pods.isError && !pods.data ? (
          <LoadFailed onRetry={() => void pods.refetch()} />
        ) : (
          <PodsList pods={filterAdminPods(allPods, query)} gamesOf={(podId) => totals.data?.pods[podId]?.games ?? 0} />
        )
      ) : null}

      <PlayerSheet
        player={editing}
        onClose={() => setEditing(null)}
        pods={allPods.filter((pod) => editing && editing !== 'new' && editing.pod_ids.includes(pod.id))}
        deckCount={editing && editing !== 'new' ? allDecks.filter((deck) => deck.player_id === editing.id).length : 0}
        onDecks={(playerId) => {
          setEditing(null);
          setOwner(playerId);
          switchTab('decks');
        }}
        onPods={(podIds) => {
          if (podIds.length === 0) return;
          setEditing(null);
          if (podIds.length === 1) router.push({ pathname: '/admin/pod/[podId]', params: { podId: podIds[0] } });
          else setPodChoices(podIds);
        }}
      />
      <Sheet open={podChoices != null} onClose={() => setPodChoices(null)} title="Pods">
        <Group plain>
          {allPods
            .filter((pod) => podChoices?.includes(pod.id))
            .map((pod) => (
              <Row
                key={pod.id}
                flush
                leading={<PodAvatar name={pod.name} src={pod.custom_image} size="s" />}
                title={pod.name}
                chevron
                onPress={() => {
                  setPodChoices(null);
                  router.push({ pathname: '/admin/pod/[podId]', params: { podId: pod.id } });
                }}
              />
            ))}
        </Group>
      </Sheet>
      <NewPodSheet open={newPod} onClose={() => setNewPod(false)} />
    </Screen>
  );
}

function PlayersList({
  players,
  decks,
  gameCounts,
  query,
  onOpen,
}: {
  players: AdminPlayer[];
  decks: NonNullable<ReturnType<typeof useAdminDecks>['data']>;
  gameCounts: Record<string, number>;
  query: string;
  onOpen: (player: AdminPlayer) => void;
}) {
  const styles = useStyles();
  const rows = adminPlayerRows(players, decks, gameCounts, query);
  if (rows.length === 0) return <EmptyState icon="profile" title="No players" style={styles.empty} />;
  return (
    <Group style={styles.list}>
      {rows.map((row) => (
        <Row
          key={row.player.id}
          leading={<Avatar name={row.player.name} src={avatarSrc(row.player.custom_avatar, row.player.picture)} decorative />}
          title={row.player.name}
          sub={row.sub}
          chevron
          onPress={() => onOpen(row.player)}
        />
      ))}
    </Group>
  );
}

function PodsList({ pods, gamesOf }: { pods: PodSummary[]; gamesOf: (podId: string) => number }) {
  const styles = useStyles();
  if (pods.length === 0) return <EmptyState icon="users" title="No pods" style={styles.empty} />;
  return (
    <Group style={styles.list}>
      {pods.map((pod) => (
        <Row
          key={pod.id}
          leading={<PodAvatar name={pod.name} src={pod.custom_image} />}
          title={pod.name}
          sub={`${countLabel(pod.member_count, 'player')} · ${countLabel(gamesOf(pod.id), 'game')}`}
          chevron
          href={{ pathname: '/admin/pod/[podId]', params: { podId: pod.id } }}
        />
      ))}
    </Group>
  );
}

interface GamesTabProps {
  games: MatchResponse[];
  pods: PodSummary[];
  filter: AdminGameFilter;
  onFilter: (filter: AdminGameFilter) => void;
  query: string;
  loading: boolean;
  failed: boolean;
  onRetry: () => void;
}

function GamesTab({ games, pods, filter, onFilter, query, loading, failed, onRetry }: GamesTabProps) {
  const styles = useStyles();
  const today = useMemo(() => new Date(), []);
  const chips = adminGameChips(pods, games);
  // A chip that has gone (a pod deleted) falls back to all pods
  const chosen = chips.some((chip) => sameGameFilter(chip.filter, filter)) ? filter : 'all';
  const weeks = groupGamesByWeek(filterAdminGames(games, chosen, query), today);

  return (
    <>
      <ChipRail label="Show" style={styles.chips}>
        <SeasonSelector />
        {chips.length > 1
          ? chips.map((chip) => (
              <Chip key={chip.label} on={sameGameFilter(chip.filter, chosen)} onPress={() => onFilter(chip.filter)}>
                {chip.label}
              </Chip>
            ))
          : null}
      </ChipRail>
      {loading && games.length === 0 ? <Loading /> : null}
      {failed ? <LoadFailed onRetry={onRetry} /> : null}
      {!loading && !failed && weeks.length === 0 ? <EmptyState icon="dice" title="No games" style={styles.empty} /> : null}
      {weeks.map((week) => (
        <View key={week.key}>
          <ListHead label={week.label} count={week.games.length} />
          <Group>
            {week.games.map((game) => (
              <AdminGameRow key={game.id} game={game} />
            ))}
          </Group>
        </View>
      ))}
    </>
  );
}

function AdminGameRow({ game }: { game: MatchResponse }) {
  const styles = useStyles();
  const winner = gameWinner(game);
  const length = formatGameLength(game.duration_seconds);
  return (
    <Row
      href={{ pathname: '/admin/game/[matchId]', params: { matchId: game.id } }}
      leading={<GameThumb arts={gameArts(game)} />}
      title={winner?.player_name}
      sub={winner?.deck_name ?? undefined}
      trailing={
        <View style={styles.when}>
          <Text style={styles.whenDay} tabular>
            {adminGameDay(game.match_date)}
          </Text>
          {length ? (
            <Text variant="caption" color="textTertiary" tabular>
              {length}
            </Text>
          ) : null}
        </View>
      }
      chevron
      style={styles.gameRow}
    />
  );
}

interface DecksTabProps {
  decks: NonNullable<ReturnType<typeof useAdminDecks>['data']>;
  players: AdminPlayer[];
  counts: Record<string, number>;
  owner: string;
  onOwner: (owner: string) => void;
  query: string;
  loading: boolean;
  failed: boolean;
  onRetry: () => void;
}

function DecksTab({ decks, players, counts, owner, onOwner, query, loading, failed, onRetry }: DecksTabProps) {
  const styles = useStyles();
  const chips = adminDeckChips(decks, players);
  const chosen = chips.some((chip) => chip.filter === owner) ? owner : 'all';
  const groups = adminDeckGroups(decks, players, counts, chosen, query);

  return (
    <>
      {chips.length > 1 ? (
        <ChipRail label="Owner" style={styles.chips}>
          {chips.map((chip) => (
            <Chip key={chip.filter} on={chip.filter === chosen} onPress={() => onOwner(chip.filter)}>
              {chip.label}
            </Chip>
          ))}
        </ChipRail>
      ) : null}
      {loading ? <Loading /> : null}
      {failed ? <LoadFailed onRetry={onRetry} /> : null}
      {!loading && !failed && groups.length === 0 ? <EmptyState icon="deck" title="No decks" style={styles.empty} /> : null}
      {groups.map((group) => (
        <View key={group.key}>
          <ListHead label={group.label} count={group.rows.length} />
          <Group>
            {group.rows.map((row) => {
              const retired = group.key === 'retired';
              return (
                <Row
                  key={row.deck.id}
                  leading={<ArtThumb src={row.deck.commander_image_url} muted={retired} />}
                  href={{ pathname: '/admin/deck/[deckId]', params: { deckId: row.deck.id } }}
                  accessibilityLabel={`${row.deck.name}, ${row.sub}, ${countLabel(row.games, 'game')}`}
                  trailing={<CountTrail value={row.games} word={row.games === 1 ? 'game' : 'games'} />}
                  chevron
                >
                  <Text variant="title" color={retired ? 'textSecondary' : 'textPrimary'} numberOfLines={1}>
                    {row.deck.name}
                  </Text>
                  <Text variant="bodyS" color="textSecondary" numberOfLines={1}>
                    {row.sub}
                  </Text>
                </Row>
              );
            })}
          </Group>
        </View>
      ))}
    </>
  );
}

const useStyles = makeStyles(({ colors, space, type }) => ({
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 56, paddingTop: 6 },
  title: { marginTop: 2 },
  tabs: { marginTop: 14 },
  search: { marginTop: space[3] },
  chips: { marginTop: space[3] },
  list: { marginTop: space[4] },
  empty: { marginTop: space[4] },
  gameRow: { gap: 10 },
  when: { alignItems: 'flex-end', flexShrink: 0 },
  whenDay: { fontFamily: type.title.fontFamily, fontSize: 13, lineHeight: 18, color: colors.textSecondary },
}));
