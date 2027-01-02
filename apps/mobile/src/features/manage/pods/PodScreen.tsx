/**
 * A pod's page. Its members see the faces, the code and Leave; whoever manages it has its players,
 * games, decks and settings in tabs. A site admin opens any pod, their own or not.
 */
import type { AdminPlayer, PodMember, PodSummary } from '@podpal/api-client';
import { podsGetPodMembersOptions, podsGetPodOptions } from '@podpal/api-client/query';
import {
  adminGamesIn,
  canChangeMember,
  POD_TABS,
  podAccess,
  podDecks,
  podPlayerRows,
  type AdminGameFilter,
  type PodAccess,
  type PodPlayerRow,
  type PodTab,
} from '@podpal/core';
import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { useAdminDecks, useAdminGames, useAdminPlayers, useAdminTotals, useDeckGameCounts, useGamesRange, useMyPods } from '@/features/admin/adminData';
import { ListPage, type ListSection } from '@/features/admin/ListPage';
import { decksTab, gamesTab, ListState } from '@/features/admin/listTabs';
import { DangerItem, PhotoChoices, TagChip } from '@/features/admin/parts';
import { useHiddenByDelete } from '@/features/admin/pendingDeletes';
import { PlayerSheet } from '@/features/admin/PlayerSheet';
import { apiErrorMessage } from '@/features/manage/apiError';
import { pickPodImage } from '@/features/manage/pickImage';
import { InviteSheet } from '@/features/manage/pods/InviteSheet';
import { usePodExit } from '@/features/manage/pods/leavePod';
import { PodCode } from '@/features/manage/pods/PodCode';
import { figure, PodHead } from '@/features/manage/pods/PodHead';
import { useUpdatePod } from '@/features/manage/pods/podMutations';
import { PodSettings, type PodChanges } from '@/features/manage/pods/PodSettings';
import { useUserPods } from '@/features/manage/pods/userPods';
import { useSwitchPod } from '@/features/manage/podSwitch';
import { usePullToRefresh } from '@/features/stats/usePullToRefresh';
import { useAuth } from '@/lib/auth/AuthProvider';
import { makeStyles, useTheme } from '@/theme';
import { Avatar, avatarSrc, Button, EmptyState, Group, Icon, IconButton, Input, LoadFailed, Loading, Press, Row, Screen, Segmented, showToast, TopBar, Text } from '@/ui';

const back = () => (router.canGoBack() ? router.back() : router.replace('/'));

export function PodScreen({ podId }: { podId: string }) {
  const styles = useStyles();
  const { player } = useAuth();
  const { query: mine, pods } = useUserPods();
  const own = pods.find((one) => one.id === podId);
  const elsewhere = !own && !mine.isPending && Boolean(player?.is_superuser);
  const all = useMyPods(elsewhere);
  const hidden = useHiddenByDelete();
  const pod = own ?? (elsewhere && !hidden('pod', podId) ? all.data?.find((one) => one.id === podId) : undefined);
  // Just left or deleted, the page keeps what it showed while it slides away
  const [shown, setShown] = useState<{ pod: PodSummary; member: boolean } | null>(null);
  if (pod && (pod !== shown?.pod || (own != null) !== shown.member)) setShown({ pod, member: own != null });
  const going = hidden('pod', podId) || hidden('myPod', podId);

  const now = pod ? { pod, member: own != null } : going ? shown : null;
  if (now) return <PodView pod={now.pod} member={now.member} leaving={!pod} />;

  const asked = elsewhere ? all : mine;
  return (
    <Screen>
      <TopBar onBack={back} />
      {asked.isPending ? <Loading /> : asked.isError && !asked.data ? <LoadFailed onRetry={() => void asked.refetch()} /> : <EmptyState icon="users" title="Pod not found" style={styles.missing} />}
    </Screen>
  );
}

function PodView({ pod, member, leaving }: { pod: PodSummary; member: boolean; leaving: boolean }) {
  const podId = pod.id;
  const styles = useStyles();
  const { player } = useAuth();
  const access = podAccess(pod, player, member);
  const params = useLocalSearchParams<{ tab?: string }>();
  const tab: PodTab | null = access.manage ? (POD_TABS.find((one) => one.value === params.tab)?.value ?? 'players') : null;

  const [query, setQuery] = useState('');
  const [gameFilter, setGameFilter] = useState<AdminGameFilter>('all');
  const [owner, setOwner] = useState('all');
  const [inviting, setInviting] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);

  const hidden = useHiddenByDelete();
  const range = useGamesRange();
  const detail = useQuery(podsGetPodOptions({ path: { pod_id: podId } }));
  const membersQuery = useQuery(podsGetPodMembersOptions({ path: { pod_id: podId } }));
  const players = useAdminPlayers(access.manage);
  const decks = useAdminDecks(access.manage);
  const counts = useDeckGameCounts(access.manage);
  const totals = useAdminTotals(access.manage);
  const allPods = useMyPods(access.site);
  const games = useAdminGames(range.start, tab === 'games' && range.known, podId);
  const { refreshing, onRefresh } = usePullToRefresh([
    detail,
    membersQuery,
    ...(access.manage ? [players, decks, counts, totals] : []),
    ...(tab === 'games' ? [games] : []),
  ]);

  const switchPod = useSwitchPod();
  const exit = usePodExit(pod);
  const picture = usePodPicture(pod);

  const members = membersQuery.data?.filter((one) => !hidden('member', `${podId}/${one.player_id}`) && !hidden('player', one.player_id));
  const people = (players.data ?? []).filter((one) => !hidden('player', one.id));
  const allDecks = (decks.data ?? []).filter((deck) => !hidden('deck', deck.id) && !hidden('player', deck.player_id));

  const switchTab = (next: PodTab) => {
    setQuery('');
    router.setParams({ tab: next });
  };

  // All at once, so none moves the others
  const figures =
    members && !detail.isPending
      ? [figure(members.length, 'player'), ...(detail.data ? [figure(detail.data.games, 'game'), figure(detail.data.seasons, 'season')] : [])]
      : [];

  const add =
    tab === 'players' ? (
      <IconButton icon="plus" label="Invite" onPress={() => setInviting(true)} testID="pod-invite" />
    ) : tab === 'games' ? (
      <IconButton icon="plus" label="New game" onPress={() => router.push({ pathname: '/admin/game/[matchId]', params: { matchId: 'new', podId } })} />
    ) : tab === 'decks' && access.site ? (
      <IconButton icon="plus" label="New deck" onPress={() => router.push({ pathname: '/admin/deck/[deckId]', params: { deckId: 'new' } })} />
    ) : undefined;

  const search = (
    <Input icon="search" placeholder="Search" accessibilityLabel="Search" value={query} onChangeText={setQuery} autoCorrect={false} returnKeyType="search" style={styles.search} />
  );

  let panel: ReactNode;
  let sections: ListSection[] = [];
  if (tab === 'games') {
    const list = adminGamesIn(games.games, range.start, range.end).filter((game) => !hidden('game', game.id));
    const made = gamesTab({
      games: list,
      pods: [],
      filter: gameFilter,
      onFilter: setGameFilter,
      query,
      loading: games.pending || !range.known,
      failed: games.failed && list.length === 0,
      onRetry: () => void games.refetch(),
    });
    sections = made.sections;
    panel = (
      <>
        {search}
        {made.head}
      </>
    );
  } else if (tab === 'decks') {
    const broken = [membersQuery, decks].filter((one) => one.isError && !one.data);
    const made = decksTab({
      decks: podDecks(allDecks, members ?? []),
      players: people,
      counts: counts.data ?? {},
      owner,
      onOwner: setOwner,
      query,
      loading: broken.length === 0 && (membersQuery.isPending || decks.isPending),
      failed: broken.length > 0,
      onRetry: () => broken.forEach((one) => void one.refetch()),
    });
    sections = made.sections;
    panel = (
      <>
        {search}
        {made.head}
      </>
    );
  } else if (tab === 'settings') {
    panel = (
      <>
        <PodSettings pod={pod} access={access} onSave={picture.save} />
        <Out access={access} exit={exit} />
      </>
    );
  } else if (tab === 'players') {
    const needs = [membersQuery, players, decks, totals];
    const broken = needs.filter((one) => one.isError && !one.data);
    const waiting = broken.length === 0 && needs.some((one) => one.isPending);
    if (!waiting && broken.length === 0) {
      const rows = podPlayerRows(podId, members ?? [], people, allDecks, totals.data?.pods[podId]?.players ?? {});
      const row = (one: PodPlayerRow) => ({ key: one.id, render: () => <PersonRow row={one} me={one.id === player?.id} onPress={() => setOpenId(one.id)} /> });
      sections = [
        { key: 'members', rows: rows.members.map(row) },
        ...(rows.guests.length > 0 ? [{ key: 'guests', label: 'Guests', rows: rows.guests.map(row) }] : []),
      ];
    }
    panel = (
      <>
        <PodCode podId={podId} podName={pod.name} />
        <ListState loading={waiting} failed={broken.length > 0} onRetry={() => broken.forEach((one) => void one.refetch())} empty={false} icon="users" title="" />
      </>
    );
  } else {
    panel = (
      <>
        <Faces members={members ?? []} meId={player?.id} />
        <PodCode podId={podId} podName={pod.name} style={styles.memberCode} />
        <Out access={access} exit={exit} />
      </>
    );
  }

  const open: AdminPlayer | null = people.find((one) => one.id === openId) ?? null;
  const openMember = members?.find((one) => one.player_id === openId) ?? null;

  return (
    <>
      <ListPage
        testID="pod"
        refreshing={refreshing}
        onRefresh={onRefresh}
        sections={sections}
        head={
          <>
            <TopBar onBack={back} actions={add} />
            <PodHead name={pod.name} picture={picture.src} figures={figures} description={pod.description} onPicture={tab === 'settings' ? picture.change : undefined} />
            {member && !leaving && !exit.busy && player?.current_pod_id && player.current_pod_id !== podId ? (
              <Button
                variant="secondary"
                block
                style={styles.switch}
                loading={switchPod.isPending}
                onPress={() => switchPod.mutate({ query: { pod_id: podId } }, { onError: (error) => showToast(apiErrorMessage(error, "Couldn't switch pods")) })}
              >
                Switch to pod
              </Button>
            ) : null}
            {tab ? <Segmented options={POD_TABS} value={tab} onChange={switchTab} kind="tabs" label={pod.name} style={styles.tabs} testID="pod-tabs" /> : null}
            {panel}
          </>
        }
      />

      {picture.choices}
      {tab ? (
        <>
          <InviteSheet open={inviting} onClose={() => setInviting(false)} podId={podId} podName={pod.name} />
          <PlayerSheet
            player={open}
            onClose={() => setOpenId(null)}
            deckCount={allDecks.filter((deck) => deck.player_id === openId).length}
            onDecks={(playerId) => {
              switchTab('decks');
              setOwner(playerId);
            }}
            pods={access.site && open ? (allPods.data ?? []).filter((one) => open.pod_ids.includes(one.id) && !hidden('pod', one.id)) : undefined}
            here={{ podId, member: canChangeMember(openMember, player, access) ? openMember : null }}
          />
        </>
      ) : null}
    </>
  );
}

/** Saves what changes about the pod, each at once; the picture shows as soon as it is chosen. */
function usePodPicture(pod: PodSummary) {
  const update = useUpdatePod();
  // What was chosen, until it is saved; empty for none
  const [chosen, setChosen] = useState<string | null>(null);
  const [choosing, setChoosing] = useState(false);
  const src = chosen ?? pod.custom_image ?? '';

  const save = async (body: PodChanges): Promise<boolean> => {
    try {
      await update.mutateAsync({ path: { pod_id: pod.id }, body });
      return true;
    } catch (problem) {
      showToast(apiErrorMessage(problem, "Couldn't save the pod"));
      return false;
    }
  };

  const set = async (next: string) => {
    setChoosing(false);
    setChosen(next);
    await save({ custom_image: next });
    setChosen(null);
  };

  const choose = async () => {
    setChoosing(false);
    try {
      const picked = await pickPodImage();
      if (picked) await set(picked);
    } catch (problem) {
      showToast(problem instanceof Error ? problem.message : "Couldn't load that picture");
    }
  };

  return {
    src,
    save,
    change: () => (src ? setChoosing(true) : void choose()),
    choices: <PhotoChoices open={choosing} noun="picture" onClose={() => setChoosing(false)} onChoose={() => void choose()} onRemove={() => void set('')} />,
  };
}

function PersonRow({ row, me, onPress }: { row: PodPlayerRow; me: boolean; onPress: () => void }) {
  return (
    <Row
      minHeight={56}
      leading={<Avatar name={row.name} src={avatarSrc(row.custom_avatar, row.picture)} me={me} decorative />}
      title={row.name}
      sub={row.sub}
      accessibilityLabel={[row.name, row.role, row.sub].filter(Boolean).join(', ')}
      trailing={row.role ? <TagChip tone="accent">{row.role}</TagChip> : undefined}
      chevron
      onPress={onPress}
    />
  );
}

/** The members, as a grid of faces. */
function Faces({ members, meId }: { members: readonly PodMember[]; meId?: string }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={styles.members}>
      {members.map((one) => {
        const admin = one.is_admin || one.is_creator;
        return (
          <Press
            key={one.player_id}
            scale={0.98}
            href={{ pathname: '/players/[playerId]', params: { playerId: one.player_id } }}
            label={admin ? `${one.player_name}, admin` : one.player_name}
            style={styles.member}
          >
            <Avatar name={one.player_name} src={avatarSrc(one.custom_avatar, one.picture)} size={64} me={one.player_id === meId} decorative />
            <Text variant="bodyS" numberOfLines={1} style={styles.memberName}>
              {one.player_name}
            </Text>
            {admin ? (
              <View style={styles.crown}>
                <Icon name="crown" size={14} color={colors.accent} />
              </View>
            ) : null}
          </Press>
        );
      })}
    </View>
  );
}

/** Leave pod, Delete pod: at once, with Undo. */
function Out({ access, exit }: { access: PodAccess; exit: ReturnType<typeof usePodExit> }) {
  const styles = useStyles();
  if (!access.leave && !access.delete) return null;
  return (
    <Group style={styles.out}>
      {access.leave ? (
        <DangerItem onPress={exit.leave} disabled={exit.busy}>
          Leave pod
        </DangerItem>
      ) : null}
      {access.delete ? (
        <DangerItem onPress={exit.remove} disabled={exit.busy}>
          Delete pod
        </DangerItem>
      ) : null}
    </Group>
  );
}

const useStyles = makeStyles(({ space }) => ({
  missing: { marginTop: space[4] },
  switch: { marginTop: space[4] },
  tabs: { marginTop: space[4] },
  search: { marginTop: space[3] },
  members: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 18, marginTop: space[6], marginHorizontal: -space[1] },
  member: { width: '25%', alignItems: 'center', gap: 6, paddingHorizontal: space[1] },
  memberName: { maxWidth: '100%' },
  // On the pod's admins
  crown: { position: 'absolute', top: -6, right: space[3] },
  memberCode: { marginTop: 26 },
  out: { marginTop: 14 },
}));
