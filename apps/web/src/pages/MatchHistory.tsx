import {
  filterGames,
  gameFilterChips,
  groupGamesByWeek,
  type GameFilter,
  type QueuedMatch,
  type RecordedGame,
} from '@podpal/core';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { GameRow, WaitingGameRow, type WaitingGame } from '../components/GameRows';
import { useShell } from '../components/MainLayout.context';
import { NoPodPlaceholder } from '../components/NoPodPlaceholder';
import { useAuth } from '../contexts/AuthContext';
import { usePod } from '../contexts/PodContext';
import { routes } from '../routes';
import { matchApi } from '../services/api';
import offlineQueue from '../services/offlineQueue';
import { Button, Chip, EmptyState, Group, TopBar } from '../ui';

const PAGE = 100;

/**
 * Every game of the current pod, newest first. The route answers a page at a time; `superseded`
 * says the list is no longer wanted (the pod changed, the page closed), which stops the asking.
 */
async function loadAllGames(superseded: () => boolean): Promise<RecordedGame[]> {
  const games: RecordedGame[] = [];
  for (let skip = 0; !superseded(); skip += PAGE) {
    const page = (await matchApi.getAll(PAGE, skip)) as RecordedGame[];
    games.push(...page);
    if (page.length < PAGE) break;
  }
  return games;
}

/** A game in the device's queue, in the words its row shows. */
function waitingGame(queued: QueuedMatch): WaitingGame {
  const { matchData, metadata } = queued;
  return {
    id: queued.id,
    winnerName: metadata.playerSnapshots.find((player) => player.id === matchData.winner_player_id)?.name ?? 'Unknown player',
    deckName: metadata.deckSnapshots.find((deck) => deck.id === matchData.winner_deck_id)?.name ?? 'Unknown deck',
    status: queued.status,
  };
}

/** Games: every game the pod has played, by week, with the ones still waiting to sync on top. */
export function MatchHistory() {
  const { currentPlayer, isGuest } = useAuth();
  const { currentPod, loading: podLoading } = usePod();
  const { openUnsynced, unsynced } = useShell();
  const [games, setGames] = useState<RecordedGame[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [waiting, setWaiting] = useState<WaitingGame[]>([]);
  const [filter, setFilter] = useState<GameFilter>('all');
  const today = useMemo(() => new Date(), []);

  const podId = currentPod?.id;
  const myId = isGuest ? null : (currentPlayer?.id ?? null);

  // Asked for again by Try again, and when a game is recorded or synced elsewhere in the shell
  const [asked, setAsked] = useState(0);
  const load = useCallback(() => setAsked((count) => count + 1), []);
  const shownPod = useRef(podId);

  useEffect(() => {
    // The list belongs to a pod: wait until it is known which
    if (podLoading) return;
    let stale = false;
    if (shownPod.current !== podId) {
      shownPod.current = podId;
      setGames(null);
    }
    setFailed(false);
    loadAllGames(() => stale)
      .then((loaded) => {
        if (!stale) setGames(loaded);
      })
      .catch((err) => {
        console.error('Error loading games:', err);
        if (!stale) setFailed(true);
      });
    return () => {
      stale = true;
    };
  }, [podId, podLoading, asked]);

  useEffect(() => {
    window.addEventListener('refreshMatches', load);
    return () => window.removeEventListener('refreshMatches', load);
  }, [load]);

  // The queue is on the device; the shell's count says when it has changed
  useEffect(() => {
    let stale = false;
    offlineQueue
      .getPendingMatches()
      .then((queued) => {
        if (!stale) setWaiting(queued.map(waitingGame));
      })
      .catch((err) => console.error('Error loading the sync queue:', err));
    return () => {
      stale = true;
    };
  }, [unsynced]);

  const chips = useMemo(() => gameFilterChips(games ?? [], myId), [games, myId]);
  // A filter the list no longer offers (another pod, a reload) falls back to everything
  const chosen = chips.some((chip) => chip.filter === filter) ? filter : 'all';
  const shown = useMemo(() => filterGames(games ?? [], chosen, myId), [games, chosen, myId]);
  const weeks = useMemo(() => groupGamesByWeek(shown, today), [shown, today]);

  if (!isGuest && currentPlayer && !currentPod && !podLoading) {
    return <NoPodPlaceholder />;
  }

  const loading = podLoading || (games === null && !failed);
  const nothing = !loading && (games?.length ?? 0) === 0 && waiting.length === 0;

  return (
    <>
      <TopBar
        title="Games"
        actions={
          games && games.length > 0 ? (
            <span className="type-label text-text-secondary tabular-nums" aria-label={`${shown.length} games`}>
              {shown.length}
            </span>
          ) : undefined
        }
      />

      {chips.length > 1 && (
        <div className="games-filters" role="group" aria-label="Show">
          {chips.map((chip) => (
            <Chip key={chip.filter} on={chosen === chip.filter} onClick={() => setFilter(chip.filter)}>
              {chip.label}
            </Chip>
          ))}
        </div>
      )}

      {loading && (
        <div className="games-loading" role="status" aria-label="Loading">
          <span className="pp-spinner" />
        </div>
      )}

      {nothing && !failed && (
        <EmptyState className="mt-4" icon="dice" title="No games yet">
          <Button size="s" to={isGuest ? routes.quickPlay() : routes.matchTracker()}>
            Start a game
          </Button>
        </EmptyState>
      )}

      {waiting.length > 0 && (
        <section>
          <h2 className="games-week">Waiting to sync</h2>
          <Group>
            {waiting.map((game) => (
              <WaitingGameRow key={game.id} game={game} onOpen={openUnsynced} />
            ))}
          </Group>
        </section>
      )}

      {weeks.map((week) => (
        <section key={week.key}>
          <h2 className="games-week">{week.label}</h2>
          <Group>
            {week.games.map((game) => (
              <GameRow key={game.id} game={game} today={today} />
            ))}
          </Group>
        </section>
      ))}

      {failed && games === null && (
        <EmptyState className="mt-4" icon="list" title="Games didn't load">
          <Button size="s" onClick={load}>
            Try again
          </Button>
        </EmptyState>
      )}
    </>
  );
}
