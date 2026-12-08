/**
 * Admin, for superusers, opened from Me's settings: every game, deck, player and pod, with a
 * search and filter chips. The + adds one of whatever the tab shows.
 */
import type { MatchResponse, PodPlayerResponse, PodSummary } from '@podpal/api-client';
import {
  ADMIN_TABS,
  adminDeckChips,
  adminDeckGroups,
  adminGameChips,
  adminGameDay,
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

import { useAdminDecks, useAdminGames, useAdminPlayers, useDeckGameCounts, useMyPods, usePodMembers } from '@/features/admin/adminData';
import { ChipRail, CountTrail, ListHead } from '@/features/admin/parts';
import { sendHeldDeletes, useHiddenByDelete } from '@/features/admin/pendingDeletes';
import { PlayerSheet } from '@/features/admin/PlayerSheet';
import { NewPodSheet } from '@/features/manage/pods/PodForm';
import { GameThumb } from '@/features/stats/MatchCard';
import { usePullToRefresh } from '@/features/stats/usePullToRefresh';
import { makeStyles } from '@/theme';
import { ArtThumb, Avatar, avatarSrc, Chip, EmptyState, Group, IconButton, Input, LoadFailed, Loading, Row, Screen, Segmented, Text } from '@/ui';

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
  const [editing, setEditing] = useState<PodPlayerResponse | 'new' | null>(null);
  const [newPod, setNewPod] = useState(false);

  // Leaving Admin sends the deletes still held
  useEffect(() => () => sendHeldDeletes(), []);

  const pods = useMyPods();
  const games = useAdminGames();
  const decks = useAdminDecks();
  const counts = useDeckGameCounts();
  const players = useAdminPlayers();
  const members = usePodMembers(pods.data ?? []);
  const hidden = useHiddenByDelete();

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

  const allGames = games.games.filter((game) => !hidden('game', game.id));
  const allDecks = (decks.data ?? []).filter((deck) => !hidden('deck', deck.id));
  const allPlayers = (players.data ?? []).filter((player) => !hidden('player', player.id));
  const allPods = (pods.data ?? []).filter((pod) => !hidden('pod', pod.id));

  const { refreshing, onRefresh } = usePullToRefresh([games, decks, counts, players]);

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh} scrollProps={{ keyboardShouldPersistTaps: 'handled' }}>
      <View style={styles.bar}>
        <IconButton icon="back" label="Back" variant="plain" onPress={goBack} />
        <IconButton icon="plus" label={ADD_LABEL[tab]} onPress={add} />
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
          loading={games.pending}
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
          <Group style={styles.list}>
            {adminPlayerRows(allPlayers, allDecks, allGames, query).map((row) => (
              <Row
                key={row.player.id}
                leading={<Avatar name={row.player.name} src={avatarSrc(row.player.custom_avatar, row.player.picture)} decorative />}
                title={row.player.name}
                sub={row.sub}
                chevron
                onPress={() => setEditing(row.player)}
              />
            ))}
          </Group>
        )
      ) : null}

      {tab === 'pods' ? (
        pods.isPending ? (
          <Loading />
        ) : pods.isError && !pods.data ? (
          <LoadFailed onRetry={() => void pods.refetch()} />
        ) : (
          <Group style={styles.list}>
            {filterAdminPods(allPods, query).map((pod) => (
              <Row
                key={pod.id}
                leading={<Avatar name={pod.name} src={pod.custom_image || null} decorative />}
                title={pod.name}
                sub={`${countLabel(pod.member_count, 'player')} · ${countLabel(games.byPod[pod.id]?.length ?? 0, 'game')}`}
                chevron
                href={{ pathname: '/admin/pod/[podId]', params: { podId: pod.id } }}
              />
            ))}
          </Group>
        )
      ) : null}

      <PlayerSheet
        player={editing}
        onClose={() => setEditing(null)}
        pods={allPods.filter((pod) => editing && editing !== 'new' && (members[pod.id] ?? []).some((member) => member.player_id === editing.id))}
        deckCount={editing && editing !== 'new' ? allDecks.filter((deck) => deck.player_id === editing.id).length : 0}
        onDecks={(playerId) => {
          setEditing(null);
          setOwner(playerId);
          switchTab('decks');
        }}
        onPods={(podIds) => {
          setEditing(null);
          if (podIds.length === 1) router.push({ pathname: '/admin/pod/[podId]', params: { podId: podIds[0] } });
          else switchTab('pods');
        }}
      />
      <NewPodSheet open={newPod} onClose={() => setNewPod(false)} />
    </Screen>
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
      <ChipRail label="Pods" style={styles.chips}>
        {chips.map((chip) => (
          <Chip key={chip.label} on={sameGameFilter(chip.filter, chosen)} onPress={() => onFilter(chip.filter)}>
            {chip.label}
          </Chip>
        ))}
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
  players: PodPlayerResponse[];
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
      <ChipRail label="Owners" style={styles.chips}>
        {chips.map((chip) => (
          <Chip key={chip.filter} on={chip.filter === chosen} onPress={() => onOwner(chip.filter)}>
            {chip.label}
          </Chip>
        ))}
      </ChipRail>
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
