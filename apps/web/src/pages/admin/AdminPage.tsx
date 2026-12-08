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
} from '@podpal/core';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { CreatePodModal } from '../../components/CreatePodModal';
import { useBack } from '../../components/events/useBack';
import { GameThumb } from '../../components/GameRows';
import SeasonSelector from '../../components/SeasonSelector';
import { usePod } from '../../contexts/PodContext';
import { useSeason } from '../../contexts/SeasonContext';
import { ADMIN_TAB_VALUES, routes, TAB_PARAM, tabFrom, type AdminTabValue } from '../../routes';
import { useAuth } from '../../contexts/AuthContext';
import { podApi, type AdminPlayer } from '../../services/api';
import { ArtThumb, Avatar, avatarSrc, Chip, EmptyState, Group, IconButton, Input, LoadFailed, Loading, Row, Segmented } from '../../ui';
import { AdminPlayerSheet } from './AdminPlayerSheet';
import { isHidden, useAdmin, type AdminKey } from './adminStore';
import { AdminListHead, AdminNavbar, PodAvatar } from './parts';

const EVERYTHING: readonly AdminKey[] = ['pods', 'decks', 'counts', 'players', 'members', 'totals'];

const ADD_LABEL: Record<AdminTabValue, string> = { games: 'New game', decks: 'New deck', players: 'New player', pods: 'New pod' };

/** What each tab's list is made from: it waits for these. */
const TAB_NEEDS: Record<AdminTabValue, readonly AdminKey[]> = {
  games: ['pods', 'games'],
  decks: ['decks', 'counts', 'players'],
  players: ['players', 'decks', 'totals'],
  pods: ['pods', 'totals'],
};

const chipKey = (filter: AdminGameFilter) => (typeof filter === 'string' ? filter : `pod:${filter.pod}`);

/**
 * Admin, opened from Settings: for a superuser every pod, for anyone else the pods they are an
 * admin of; their games, decks, players and pods, with search and filter chips. A game, deck or
 * pod opens on its own page; a player in a sheet.
 */
export function AdminPage() {
  const navigate = useNavigate();
  const back = useBack(routes.settings());
  const { refreshPods } = usePod();
  const [params, setParams] = useSearchParams();
  const tab = tabFrom(params, ADMIN_TAB_VALUES);
  const { data, failed, hidden, reload, coverGames, view, setView } = useAdmin(EVERYTHING);
  // Games are loaded a season at a time: the one chosen, or all of them for All time
  const season = useSeason();
  const start = season.selected === 'all' ? null : (season.selectedSeason?.start ?? null);
  const end = season.selected === 'all' ? null : (season.selectedSeason?.end ?? null);
  const seasonKnown = !season.loading && (season.selected === 'all' || season.selectedSeason != null || season.seasons.length === 0);
  useEffect(() => {
    if (tab === 'games' && seasonKnown) coverGames(start);
  }, [tab, seasonKnown, start, coverGames]);
  const today = useMemo(() => new Date(), []);
  const [addingPod, setAddingPod] = useState(false);
  // The player in the sheet: one of the list, or a new one
  const [editing, setEditing] = useState<{ player: AdminPlayer | null } | null>(null);

  const query = view.query;
  const setQuery = (value: string) => setView((now) => ({ ...now, query: value }));

  const pickTab = (next: AdminTabValue) => {
    setView((now) => ({ ...now, query: '' }));
    setParams(
      (now) => {
        const out = new URLSearchParams(now);
        if (next === ADMIN_TAB_VALUES[0]) out.delete(TAB_PARAM);
        else out.set(TAB_PARAM, next);
        return out;
      },
      { replace: true },
    );
  };

  // New decks and players are a superuser's; anyone here records games and makes pods
  const { currentPlayer } = useAuth();
  const canAdd = Boolean(currentPlayer?.is_superuser) || tab === 'games' || tab === 'pods';
  const add = () => {
    if (tab === 'games') navigate(routes.adminNewGame());
    else if (tab === 'decks') navigate(routes.adminNewDeck());
    else if (tab === 'players') setEditing({ player: null });
    else setAddingPod(true);
  };

  const pods = useMemo(() => (data.pods ?? []).filter((pod) => !isHidden(hidden, 'pod', pod.id)), [data.pods, hidden]);
  const games = useMemo(
    () => adminGamesIn(data.games ?? [], start, end).filter((game) => !isHidden(hidden, 'game', game.id)),
    [data.games, hidden, start, end],
  );
  const decks = useMemo(() => (data.decks ?? []).filter((deck) => !isHidden(hidden, 'deck', deck.id)), [data.decks, hidden]);
  const players = useMemo(() => (data.players ?? []).filter((player) => !isHidden(hidden, 'player', player.id)), [data.players, hidden]);

  const needs = TAB_NEEDS[tab];
  const broken = needs.filter((key) => failed.has(key));
  const waiting = broken.length === 0 && needs.some((key) => data[key] === undefined);

  let list: ReactNode = null;
  if (broken.length > 0) {
    list = <LoadFailed className="mt-10" onRetry={() => reload(broken)} />;
  } else if (waiting) {
    list = <Loading className="mt-10" />;
  } else if (tab === 'games') {
    list = gamesList();
  } else if (tab === 'decks') {
    list = decksList();
  } else if (tab === 'players') {
    const rows = adminPlayerRows(players, decks, data.totals?.players ?? {}, query);
    list =
      rows.length === 0 ? (
        <EmptyState className="mt-4" icon="profile" title="No players" />
      ) : (
        <Group className="mt-4">
          {rows.map((row) => (
            <Row
              key={row.player.id}
              className="admin-row"
              leading={<Avatar name={row.player.name} src={avatarSrc(row.player.custom_avatar, row.player.picture)} decorative />}
              title={row.player.name}
              sub={row.sub}
              chevron
              onClick={() => setEditing({ player: row.player })}
            />
          ))}
        </Group>
      );
  } else {
    const shown = filterAdminPods(pods, query);
    list =
      shown.length === 0 ? (
        <EmptyState className="mt-4" icon="users" title="No pods" />
      ) : (
        <Group className="mt-4">
          {shown.map((pod) => (
            <Row
              key={pod.id}
              className="admin-row"
              to={pod.id ? routes.adminPod(pod.id) : undefined}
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
      <AdminNavbar
        leading={<IconButton icon="back" label="Back" variant="plain" onClick={back} />}
        action={canAdd ? <IconButton icon="plus" label={ADD_LABEL[tab]} onClick={add} /> : undefined}
      />
      <h1 className="admin-title">Admin</h1>

      <Segmented
        className="admin-tabs"
        kind="tabs"
        label="Admin"
        idBase="admin"
        options={ADMIN_TABS}
        value={tab}
        onChange={pickTab}
      />
      <Input
        className="admin-find"
        icon="search"
        type="search"
        placeholder="Search"
        aria-label="Search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        autoComplete="off"
      />

      <div role="tabpanel" id={`admin-panel-${tab}`} aria-labelledby={`admin-tab-${tab}`}>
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

      <AdminPlayerSheet
        open={editing != null}
        player={editing?.player ?? null}
        onClose={() => setEditing(null)}
        onDecks={(player) => {
          setEditing(null);
          setView((now) => ({ ...now, query: '', deckOwner: player.id ?? 'all' }));
          pickTab('decks');
        }}
      />
    </>
  );

  /** Games: a chip per pod and Events, by week. */
  function gamesList() {
    const chips = adminGameChips(pods, games);
    const filter = chips.some((chip) => sameGameFilter(chip.filter, view.gameFilter)) ? view.gameFilter : 'all';
    const weeks = groupGamesByWeek(filterAdminGames(games, filter, query), today);
    return (
      <>
        <div className="admin-chips" role="group" aria-label="Show">
          <SeasonSelector />
          {chips.length > 1 &&
            chips.map((chip) => (
              <Chip
                key={chipKey(chip.filter)}
                on={sameGameFilter(chip.filter, filter)}
                onClick={() => setView((was) => ({ ...was, gameFilter: chip.filter }))}
              >
                {chip.label}
              </Chip>
            ))}
        </div>
        {weeks.length === 0 && <EmptyState className="mt-4" icon="dice" title="No games" />}
        {weeks.map((week) => (
          <section key={week.key}>
            <AdminListHead label={week.label} count={week.games.length} />
            <Group>
              {week.games.map((game) => {
                const winner = gameWinner(game);
                return (
                  <Row
                    key={game.id}
                    className="admin-row"
                    to={routes.adminGame(game.id)}
                    leading={<GameThumb arts={gameArts(game)} />}
                    title={winner?.player_name}
                    sub={winner?.deck_name}
                    trailing={
                      <span className="games-when">
                        <b>{adminGameDay(game.match_date)}</b>
                        {formatGameLength(game.duration_seconds)}
                      </span>
                    }
                    chevron
                  />
                );
              })}
            </Group>
          </section>
        ))}
      </>
    );
  }

  /** Decks: a chip per owner; Active and Retired, the most played first. */
  function decksList() {
    const chips = adminDeckChips(decks, players);
    const owner = chips.some((chip) => chip.filter === view.deckOwner) ? view.deckOwner : 'all';
    const groups = adminDeckGroups(decks, players, data.counts ?? {}, owner, query);
    return (
      <>
        {chips.length > 1 && (
          <div className="admin-chips" role="group" aria-label="Owner">
            {chips.map((chip) => (
              <Chip key={chip.filter} on={chip.filter === owner} onClick={() => setView((was) => ({ ...was, deckOwner: chip.filter }))}>
                {chip.label}
              </Chip>
            ))}
          </div>
        )}
        {groups.length === 0 && <EmptyState className="mt-4" icon="deck" title="No decks" />}
        {groups.map((group) => (
          <section key={group.key}>
            <AdminListHead label={group.label} count={group.rows.length} />
            <Group>
              {group.rows.map((row) => (
                <Row
                  key={row.deck.id}
                  className={group.key === 'retired' ? 'admin-row admin-row--dim' : 'admin-row'}
                  to={row.deck.id ? routes.adminDeck(row.deck.id) : undefined}
                  leading={<ArtThumb src={row.deck.commander_image_url} />}
                  title={row.deck.name}
                  sub={row.sub}
                  trailing={
                    <span className="admin-count">
                      <b>{row.games}</b>
                      <small>{row.games === 1 ? 'game' : 'games'}</small>
                    </span>
                  }
                  chevron
                />
              ))}
            </Group>
          </section>
        ))}
      </>
    );
  }
}
