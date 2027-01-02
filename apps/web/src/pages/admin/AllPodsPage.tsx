import { ALL_PODS_TABS, adminPlayerRows, countLabel, filterAdminPods, hasAllPods, type AllPodsTab } from '@podpal/core';
import { useMemo, useState, type ReactNode } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';

import { CreatePodModal } from '../../components/CreatePodModal';
import { useBack } from '../../components/events/useBack';
import { PodHead } from '../../components/pod/PodHead';
import { useAuth } from '../../contexts/AuthContext';
import { usePod } from '../../contexts/PodContext';
import { ALL_PODS_TAB_VALUES, routes, TAB_PARAM, tabFrom } from '../../routes';
import { podApi, type AdminPlayer } from '../../services/api';
import { Avatar, avatarSrc, EmptyState, Group, IconButton, LoadFailed, Loading, Row, Segmented, TopBar } from '../../ui';
import { isHidden, useAdmin, type AdminKey } from './adminStore';
import { DecksList, Find, GamesList } from './lists';
import { PodAvatar } from './parts';
import { PlayerSheet } from './PlayerSheet';

const EVERYTHING: readonly AdminKey[] = ['pods', 'decks', 'counts', 'players', 'members', 'totals'];

const ADD_LABEL: Record<AllPodsTab, string> = { pods: 'New pod', players: 'New player', games: 'New game', decks: 'New deck' };

/** What each tab's list is made from: it waits for these. Games wait for their own. */
const TAB_NEEDS: Record<AllPodsTab, readonly AdminKey[]> = {
  pods: ['pods', 'totals'],
  players: ['players', 'decks', 'totals'],
  games: ['pods'],
  decks: ['decks', 'counts', 'players'],
};

/**
 * All pods, from the Pods sheet: every pod for a site admin, otherwise the pods I manage, with
 * their players, games and decks. A pod opens its page.
 */
export function AllPodsPage() {
  const { currentPlayer } = useAuth();
  const { userPods, loading } = usePod();
  if (loading) return null;
  if (!hasAllPods(currentPlayer, userPods)) return <Navigate to={routes.pod()} replace />;
  return <AllPods site={Boolean(currentPlayer?.is_superuser)} meId={currentPlayer?.id} />;
}

function AllPods({ site, meId }: { site: boolean; meId?: string }) {
  const navigate = useNavigate();
  const back = useBack(routes.home());
  const { refreshPods } = usePod();
  const [params, setParams] = useSearchParams();
  const tab = tabFrom(params, ALL_PODS_TAB_VALUES);
  const store = useAdmin(EVERYTHING);
  const { data, failed, hidden, reload, view, setView } = store;
  const [addingPod, setAddingPod] = useState(false);
  // The player in the sheet: one of the list, or a new one
  const [editing, setEditing] = useState<{ player: AdminPlayer | null } | null>(null);

  const pickTab = (next: AllPodsTab) => {
    setView((now) => ({ ...now, query: '' }));
    setParams(
      (now) => {
        const out = new URLSearchParams(now);
        if (next === ALL_PODS_TAB_VALUES[0]) out.delete(TAB_PARAM);
        else out.set(TAB_PARAM, next);
        return out;
      },
      { replace: true },
    );
  };

  // New decks and players are a site admin's; anyone here records games and makes pods
  const canAdd = site || tab === 'games' || tab === 'pods';
  const add = () => {
    if (tab === 'games') navigate(routes.adminNewGame());
    else if (tab === 'decks') navigate(routes.adminNewDeck());
    else if (tab === 'players') setEditing({ player: null });
    else setAddingPod(true);
  };

  const pods = useMemo(() => (data.pods ?? []).filter((pod) => !isHidden(hidden, 'pod', pod.id)), [data.pods, hidden]);
  const players = useMemo(() => (data.players ?? []).filter((player) => !isHidden(hidden, 'player', player.id)), [data.players, hidden]);
  const games = pods.reduce((sum, pod) => sum + (data.totals?.pods[pod.id ?? '']?.games ?? 0), 0);

  const needs = TAB_NEEDS[tab];
  const broken = needs.filter((key) => failed.has(key));

  let list: ReactNode = null;
  if (broken.length > 0) {
    list = <LoadFailed className="mt-10" onRetry={() => reload(broken)} />;
  } else if (needs.some((key) => data[key] === undefined)) {
    list = <Loading className="mt-10" />;
  } else if (tab === 'games') {
    list = <GamesList store={store} pods={pods} />;
  } else if (tab === 'decks') {
    list = <DecksList store={store} decks={data.decks ?? []} players={players} />;
  } else if (tab === 'players') {
    const rows = adminPlayerRows(players, data.decks ?? [], data.totals?.players ?? {}, view.query);
    list =
      rows.length === 0 ? (
        <EmptyState className="mt-4" icon="profile" title="No players" />
      ) : (
        <Group className="mt-3">
          {rows.map((row) => (
            <Row
              key={row.player.id}
              className="admin-row admin-row--lazy"
              leading={<Avatar name={row.player.name} src={avatarSrc(row.player.custom_avatar, row.player.picture)} me={row.player.id === meId} decorative />}
              title={row.player.name}
              sub={row.sub}
              chevron
              onClick={() => setEditing({ player: row.player })}
            />
          ))}
        </Group>
      );
  } else {
    const shown = filterAdminPods(pods, view.query);
    list =
      shown.length === 0 ? (
        <EmptyState className="mt-4" icon="users" title="No pods" />
      ) : (
        <Group className="mt-3">
          {shown.map((pod) => (
            <Row
              key={pod.id}
              className="admin-row"
              to={pod.id ? routes.pod(pod.id) : undefined}
              leading={<PodAvatar name={pod.name} src={pod.custom_image} />}
              title={pod.name}
              sub={`${countLabel(pod.member_count ?? 0, 'player')} · ${countLabel(data.totals?.pods[pod.id ?? '']?.games ?? 0, 'game')}`}
              chevron
            />
          ))}
        </Group>
      );
  }

  return (
    <>
      <TopBar onBack={back} actions={canAdd ? <IconButton icon="plus" label={ADD_LABEL[tab]} onClick={add} /> : undefined} />
      <PodHead
        picture={<PodAvatar name="All pods" size={64} />}
        name="All pods"
        figures={
          data.pods && data.players && data.totals
            ? [
                { key: 'pods', value: pods.length, word: pods.length === 1 ? 'pod' : 'pods' },
                { key: 'players', value: players.length, word: players.length === 1 ? 'player' : 'players' },
                { key: 'games', value: games, word: games === 1 ? 'game' : 'games' },
              ]
            : []
        }
      />

      <Segmented className="home-pod__tabs" kind="tabs" label="All pods" idBase="all-pods" options={ALL_PODS_TABS} value={tab} onChange={pickTab} />
      <Find store={store} />

      <div role="tabpanel" id={`all-pods-panel-${tab}`} aria-labelledby={`all-pods-tab-${tab}`}>
        {list}
      </div>

      {addingPod && (
        <CreatePodModal
          onClose={() => setAddingPod(false)}
          onSubmit={async (name, description, picture) => {
            const pod = await podApi.create(name, description);
            if (pod.id && picture) await podApi.update(pod.id, undefined, undefined, picture);
            setAddingPod(false);
            reload(['pods', 'members']);
            await refreshPods();
          }}
        />
      )}

      <PlayerSheet
        open={editing != null}
        player={editing?.player ?? null}
        onClose={() => setEditing(null)}
        onDecks={(player) => {
          setEditing(null);
          pickTab('decks');
          setView((now) => ({ ...now, deckOwner: player.id ?? 'all' }));
        }}
      />
    </>
  );
}
