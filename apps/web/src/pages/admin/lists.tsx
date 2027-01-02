/** The Games and Decks tabs, of one pod's page and of All pods. */
import {
  adminDeckChips,
  adminDeckGroups,
  adminGameChips,
  adminGameDay,
  adminGamesIn,
  filterAdminGames,
  formatGameLength,
  gameArts,
  gameWinner,
  groupGamesByWeek,
  sameGameFilter,
  type AdminGameFilter,
} from '@podpal/core';
import { useEffect, useMemo } from 'react';

import { GameThumb } from '../../components/GameRows';
import SeasonSelector from '../../components/SeasonSelector';
import { useSeason } from '../../contexts/SeasonContext';
import { routes } from '../../routes';
import type { AdminDeck, Pod } from '../../services/api';
import { ArtThumb, Chip, EmptyState, Group, Input, LoadFailed, Loading, Row } from '../../ui';
import { isHidden, type AdminStore } from './adminStore';
import { AdminListHead } from './parts';

const chipKey = (filter: AdminGameFilter) => (typeof filter === 'string' ? filter : `pod:${filter.pod}`);

/** The search box over a list, kept with the scope's filters. */
export function Find({ store }: { store: AdminStore }) {
  return (
    <Input
      className="admin-find"
      icon="search"
      type="search"
      placeholder="Search"
      aria-label="Search"
      value={store.view.query}
      onChange={(event) => store.setView((now) => ({ ...now, query: event.target.value }))}
      autoComplete="off"
    />
  );
}

/** Games by week, newest first: one pod's, or every pod's with a chip for each. Loaded a season at a time. */
export function GamesList({ store, podId, pods }: { store: AdminStore; podId?: string; pods: readonly Pod[] }) {
  const { data, failed, hidden, reload, coverGames, view, setView } = store;
  const season = useSeason();
  const start = season.selected === 'all' ? null : (season.selectedSeason?.start ?? null);
  const end = season.selected === 'all' ? null : (season.selectedSeason?.end ?? null);
  const known = !season.loading && (season.selected === 'all' || season.selectedSeason != null || season.seasons.length === 0);
  useEffect(() => {
    if (known) coverGames(start);
  }, [known, start, coverGames]);
  const today = useMemo(() => new Date(), []);
  const games = useMemo(
    () => adminGamesIn(data.games ?? [], start, end).filter((game) => (!podId || game.pod_id === podId) && !isHidden(hidden, 'game', game.id)),
    [data.games, hidden, start, end, podId],
  );

  if (failed.has('games')) return <LoadFailed className="mt-10" onRetry={() => reload(['games'])} />;
  if (!data.games) return <Loading className="mt-10" />;

  const chips = adminGameChips(pods, games);
  const filter = chips.some((chip) => sameGameFilter(chip.filter, view.gameFilter)) ? view.gameFilter : 'all';
  const weeks = groupGamesByWeek(filterAdminGames(games, filter, view.query), today);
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
                  className="admin-row admin-row--lazy"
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

/** Decks, a chip per owner: Active and Retired, the most played first. */
export function DecksList({ store, decks, players }: { store: AdminStore; decks: readonly AdminDeck[]; players: readonly { id?: string | null; name: string }[] }) {
  const { data, hidden, view, setView } = store;
  const shown = useMemo(() => decks.filter((deck) => !isHidden(hidden, 'deck', deck.id)), [decks, hidden]);
  const chips = adminDeckChips(shown, players);
  const owner = chips.some((chip) => chip.filter === view.deckOwner) ? view.deckOwner : 'all';
  const groups = adminDeckGroups(shown, players, data.counts ?? {}, owner, view.query);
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
                className={group.key === 'retired' ? 'admin-row admin-row--lazy admin-row--dim' : 'admin-row admin-row--lazy'}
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
