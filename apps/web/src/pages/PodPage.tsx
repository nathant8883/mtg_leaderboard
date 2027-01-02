import { POD_TABS, podAccess, podDecks, podPlayerRows, type PodAccess, type PodPlayerRow, type PodTab } from '@podpal/core';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { useBack } from '../components/events/useBack';
import { apiDetail } from '../components/home/apiDetail';
import { PodCode } from '../components/pod/PodCode';
import { PodHead } from '../components/pod/PodHead';
import { PodInviteSheet } from '../components/pod/PodInviteSheet';
import { PodSettings, type PodSettingsProps } from '../components/pod/PodSettings';
import { savePod } from '../components/pod/savePod';
import { useLeaveOrDelete } from '../components/pod/useLeaveOrDelete';
import { useAuth } from '../contexts/AuthContext';
import { usePod } from '../contexts/PodContext';
import { POD_TAB_VALUES, routes, TAB_PARAM, tabFrom } from '../routes';
import { podApi, type AdminPlayer, type Pod, type PodMember } from '../services/api';
import { memberHeldKey } from '../services/held';
import { Avatar, avatarSrc, Button, EmptyState, Group, Icon, IconButton, Knot, LoadFailed, Loading, Row, Segmented, showToast, TopBar, type IconFigure } from '../ui';
import { isHidden, useAdmin, type AdminKey } from './admin/adminStore';
import { DecksList, Find, GamesList } from './admin/lists';
import { AdminListHead, PhotoField, PodAvatar } from './admin/parts';
import { PlayerSheet } from './admin/PlayerSheet';

const PICTURE = 64;
/** What the tabs are made from. Games load on their own tab. */
const MANAGING: readonly AdminKey[] = ['pods', 'players', 'decks', 'counts', 'totals'];
const ONLY_PODS: readonly AdminKey[] = ['pods'];
const NOTHING: readonly AdminKey[] = [];

/** `/pod`: the current pod's page. Discord comes back here with the pod it was connected to. */
export function CurrentPod() {
  const { currentPod, loading } = usePod();
  const { search } = useLocation();
  const params = new URLSearchParams(search);
  const podId = params.get('pod') ?? currentPod?.id;
  if (!podId) return loading ? null : <Navigate to={routes.home()} replace />;
  params.delete('pod');
  if (params.has('discord')) params.set(TAB_PARAM, 'settings');
  return <Navigate to={{ pathname: routes.pod(podId), search: params.toString() }} replace />;
}

/** The pod editor's old address, in Admin. */
export function MovedPod() {
  const { podId = '' } = useParams<{ podId: string }>();
  return <Navigate to={routes.pod(podId, 'settings')} replace />;
}

/**
 * A pod's page. Its members see the faces, the code and Leave; whoever manages it has its players,
 * games, decks and settings in tabs. A site admin opens any pod, their own or not.
 */
export function PodPage() {
  const { podId = '' } = useParams<{ podId: string }>();
  const { currentPlayer } = useAuth();
  const { userPods, loading } = usePod();
  const back = useBack(routes.home());
  const mine = userPods.find((one) => one.id === podId);
  const elsewhere = !mine && !loading && Boolean(currentPlayer?.is_superuser);
  const { data, failed, hidden, reload } = useAdmin(elsewhere ? ONLY_PODS : NOTHING);
  const pod = mine ?? (elsewhere && !isHidden(hidden, 'pod', podId) ? data.pods?.find((one) => one.id === podId) : undefined);

  if (pod) return <PodView key={podId} pod={pod} member={mine != null} back={back} />;
  return (
    <>
      <TopBar onBack={back} />
      {elsewhere && failed.has('pods') ? (
        <LoadFailed className="mt-10" onRetry={() => reload(['pods'])} />
      ) : loading || (elsewhere && !data.pods) ? (
        <Loading className="mt-10" />
      ) : (
        <EmptyState className="mt-4" icon="users" title="Pod not found" />
      )}
    </>
  );
}

function PodView({ pod, member, back }: { pod: Pod; member: boolean; back: () => void }) {
  const id = pod.id!;
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { currentPlayer } = useAuth();
  const { currentPod, switchPod, refreshPods } = usePod();
  const access = podAccess(pod, currentPlayer, member);
  const store = useAdmin(access.manage ? MANAGING : NOTHING, id);
  const { patch, hidden } = store;
  const [params, setParams] = useSearchParams();
  const tab = access.manage ? tabFrom(params, POD_TAB_VALUES) : null;
  const leaveOrDelete = useLeaveOrDelete();
  const [inviting, setInviting] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [pickChannel, setPickChannel] = useState(false);

  const membersKey = useMemo(() => ['pod-page', id, 'members'], [id]);
  const membersQuery = useQuery({ queryKey: membersKey, queryFn: () => podApi.getMembers(id) });
  const members = useMemo(() => membersQuery.data?.filter((one) => !hidden.has(memberHeldKey(id, one.player_id))), [membersQuery.data, hidden, id]);
  // Every game the pod has played, not only this season's
  const detail = useQuery({ queryKey: ['pod-page', id, 'detail'], queryFn: () => podApi.getById(id) });

  // Back from adding the Discord bot
  const discord = params.get('discord');
  useEffect(() => {
    if (!discord) return;
    if (discord === 'connected') setPickChannel(true);
    else if (discord === 'failed') showToast("Couldn't connect Discord");
    setParams(
      (now) => {
        now.delete('discord');
        return now;
      },
      { replace: true },
    );
  }, [discord, setParams]);

  const pickTab = (next: PodTab) => {
    store.setView((now) => ({ ...now, query: '' }));
    setParams(
      (now) => {
        const out = new URLSearchParams(now);
        if (next === POD_TAB_VALUES[0]) out.delete(TAB_PARAM);
        else out.set(TAB_PARAM, next);
        return out;
      },
      { replace: true },
    );
  };

  const save: PodSettingsProps['onSave'] = async (changes) => {
    if (!(await savePod(id, changes))) return false;
    patch((now) => ({ ...now, pods: now.pods?.map((one) => (one.id === id ? { ...one, ...changes } : one)) }));
    await refreshPods();
    return true;
  };

  const leave = (kind: 'leave' | 'delete') => {
    const current = currentPod?.id === id;
    leaveOrDelete(kind, pod);
    if (current) navigate(routes.home());
    else back();
  };

  const switchHere = async () => {
    try {
      setSwitching(true);
      await switchPod(id);
    } catch (error) {
      console.error('Error switching pod:', error);
      showToast(apiDetail(error) ?? "Couldn't switch pods");
    } finally {
      setSwitching(false);
    }
  };

  // All at once, so none moves the others
  const figures: IconFigure[] = [];
  if (members && !detail.isPending) {
    figures.push({ key: 'players', value: members.length, word: members.length === 1 ? 'player' : 'players' });
    if (detail.data) {
      const { games, seasons } = detail.data;
      figures.push({ key: 'games', value: games, word: games === 1 ? 'game' : 'games' });
      figures.push({ key: 'seasons', value: seasons, word: seasons === 1 ? 'season' : 'seasons' });
    }
  }

  const add =
    tab === 'players' ? (
      <IconButton icon="plus" label="Invite" onClick={() => setInviting(true)} />
    ) : tab === 'games' ? (
      <IconButton icon="plus" label="New game" to={routes.adminNewGame(id)} />
    ) : tab === 'decks' && access.site ? (
      <IconButton icon="plus" label="New deck" to={routes.adminNewDeck()} />
    ) : undefined;

  let panel: ReactNode = null;
  if (tab === 'games') {
    panel = (
      <>
        <Find store={store} />
        <GamesList store={store} podId={id} pods={[]} />
      </>
    );
  } else if (tab === 'decks') {
    panel = (
      <>
        <Find store={store} />
        <Waiting store={store} needs={['decks', 'counts', 'players']} ready={members != null} failed={membersQuery.isError} retry={() => void membersQuery.refetch()}>
          <PodDecks store={store} members={members ?? []} />
        </Waiting>
      </>
    );
  } else if (tab === 'settings') {
    panel = (
      <>
        <PodSettings pod={pod} access={access} onSave={save} pickChannel={pickChannel} onPicked={() => setPickChannel(false)} />
        <Out access={access} onPress={leave} />
      </>
    );
  } else if (tab === 'players') {
    panel = (
      <>
        <PodCode podId={id} podName={pod.name} className="mt-3.5" />
        <Waiting store={store} needs={['players', 'decks', 'totals']} ready={members != null} failed={membersQuery.isError} retry={() => void membersQuery.refetch()}>
          <PodPlayers
            store={store}
            podId={id}
            access={access}
            members={members ?? []}
            setMembers={(change) => queryClient.setQueryData<PodMember[]>(membersKey, (now) => now && change(now))}
            onDecks={(player) => {
              pickTab('decks');
              store.setView((now) => ({ ...now, deckOwner: player.id ?? 'all' }));
            }}
          />
        </Waiting>
      </>
    );
  }

  return (
    <>
      <TopBar onBack={back} actions={add} />
      <PodHead
        picture={
          tab === 'settings' ? (
            <PhotoField
              name={pod.name}
              noun="picture"
              size={PICTURE}
              placeholder={<Knot size={Math.round(PICTURE * 0.62)} />}
              src={pod.custom_image || null}
              removable={Boolean(pod.custom_image)}
              onPick={(picture) => void save({ custom_image: picture })}
              onRemove={() => void save({ custom_image: '' })}
            />
          ) : (
            <PodAvatar name={pod.name} src={pod.custom_image} size={PICTURE} />
          )
        }
        name={pod.name}
        figures={figures}
        description={pod.description}
      />
      {member && currentPod && currentPod.id !== id ? (
        <Button variant="secondary" block className="mt-4" disabled={switching} onClick={switchHere}>
          Switch to pod
        </Button>
      ) : null}

      {tab ? (
        <>
          <Segmented className="home-pod__tabs" kind="tabs" label={pod.name} idBase="pod" options={POD_TABS} value={tab} onChange={pickTab} />
          <div role="tabpanel" id={`pod-panel-${tab}`} aria-labelledby={`pod-tab-${tab}`}>
            {panel}
          </div>
          <PodInviteSheet open={inviting} podId={id} podName={pod.name} memberIds={(members ?? []).map((one) => one.player_id)} onClose={() => setInviting(false)} />
        </>
      ) : (
        <>
          <div className="home-pod__members">
            {(members ?? []).map((one) => (
              <Link key={one.player_id} to={routes.player(one.player_id)} className="home-pod__member">
                <Avatar
                  name={one.player_name}
                  src={avatarSrc(one.custom_avatar, one.picture)}
                  size={64}
                  me={one.player_id === currentPlayer?.id}
                  decorative
                  className="text-[26px]"
                />
                <span className="home-pod__member-name">{one.player_name}</span>
                {one.is_admin || one.is_creator ? <Icon name="crown" size={14} className="home-pod__crown" title="Admin" /> : null}
              </Link>
            ))}
          </div>
          <PodCode podId={id} podName={pod.name} className="mt-[26px]" />
          <Out access={access} onPress={leave} />
        </>
      )}
    </>
  );
}

/** Leave pod, Delete pod: at once, with Undo. */
function Out({ access, onPress }: { access: PodAccess; onPress: (kind: 'leave' | 'delete') => void }) {
  if (!access.leave && !access.delete) return null;
  return (
    <Group className="mt-3.5">
      {access.leave ? <Row className="admin-out" title="Leave pod" onClick={() => onPress('leave')} /> : null}
      {access.delete ? <Row className="admin-out" title="Delete pod" onClick={() => onPress('delete')} /> : null}
    </Group>
  );
}

interface WaitingProps {
  store: ReturnType<typeof useAdmin>;
  needs: readonly AdminKey[];
  ready: boolean;
  failed: boolean;
  retry: () => void;
  children: ReactNode;
}

/** A tab's list, once what it is made from is here. */
function Waiting({ store, needs, ready, failed, retry, children }: WaitingProps) {
  const broken = needs.filter((key) => store.failed.has(key));
  if (broken.length > 0 || (failed && !ready)) {
    return (
      <LoadFailed
        className="mt-10"
        onRetry={() => {
          if (broken.length) store.reload(broken);
          if (failed) retry();
        }}
      />
    );
  }
  if (!ready || needs.some((key) => store.data[key] === undefined)) return <Loading className="mt-10" />;
  return <>{children}</>;
}

function PodDecks({ store, members }: { store: ReturnType<typeof useAdmin>; members: readonly PodMember[] }) {
  const decks = useMemo(() => podDecks(store.data.decks ?? [], members), [store.data.decks, members]);
  return <DecksList store={store} decks={decks} players={store.data.players ?? []} />;
}

interface PodPlayersProps {
  store: ReturnType<typeof useAdmin>;
  podId: string;
  access: PodAccess;
  members: readonly PodMember[];
  setMembers: (change: (now: PodMember[]) => PodMember[]) => void;
  onDecks: (player: AdminPlayer) => void;
}

/** The members and the guests who have played in the pod; each opens in a sheet. */
function PodPlayers({ store, podId, access, members, setMembers, onDecks }: PodPlayersProps) {
  const { currentPlayer } = useAuth();
  const { data, hidden } = store;
  const [openId, setOpenId] = useState<string | null>(null);
  const players = useMemo(() => (data.players ?? []).filter((one) => !isHidden(hidden, 'player', one.id)), [data.players, hidden]);
  const rows = podPlayerRows(
    podId,
    members.filter((one) => !isHidden(hidden, 'player', one.player_id)),
    players,
    data.decks ?? [],
    data.totals?.pods[podId]?.players ?? {},
  );
  const player = players.find((one) => one.id === openId) ?? null;

  const row = (one: PodPlayerRow) => (
    <Row
      key={one.id}
      className="admin-row"
      leading={<Avatar name={one.name} src={avatarSrc(one.custom_avatar, one.picture)} me={one.id === currentPlayer?.id} decorative />}
      title={one.name}
      sub={one.sub}
      trailing={one.role ? <span className="admin-tag admin-tag--on ml-0">{one.role}</span> : undefined}
      chevron
      onClick={() => setOpenId(one.id)}
    />
  );

  return (
    <>
      <Group className="mt-3">{rows.members.map(row)}</Group>
      {rows.guests.length > 0 ? (
        <>
          <AdminListHead label="Guests" count={rows.guests.length} />
          <Group>{rows.guests.map(row)}</Group>
        </>
      ) : null}
      <PlayerSheet
        open={player != null}
        player={player}
        pod={{ id: podId, access, member: members.find((one) => one.player_id === openId), setMembers }}
        onClose={() => setOpenId(null)}
        onDecks={(one) => {
          setOpenId(null);
          onDecks(one);
        }}
      />
    </>
  );
}
