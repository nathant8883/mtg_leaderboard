/** The rows a recorded game is drawn as: on the games list, and under "Games" on home. */
import {
  formatGameLength,
  gameArts,
  gameDayLabel,
  gameWinner,
  monthDay,
  parseDay,
  type Game,
  type QueueStatus,
} from '@podpal/core';
import { useState } from 'react';

import { routes } from '../routes';
import { ArtThumb, Icon, Row, Spinner } from '../ui';

/** A piece of commander art that covers its box, and leaves the box plain when it will not load. */
function Art({ src }: { src: string | null }) {
  const [failed, setFailed] = useState<string | null>(null);
  if (!src || failed === src) return null;
  return <img src={src} alt="" loading="lazy" decoding="async" draggable={false} onError={() => setFailed(src)} />;
}

/** A game at a glance: the winner's commander wide and in colour, the rest of the table beside it. */
export function GameThumb({ arts }: { arts: readonly (string | null)[] }) {
  return (
    <span className="games-thumb" aria-hidden="true">
      {arts.map((src, index) => (
        <span key={index} className="games-thumb__art">
          <Art src={src} />
        </span>
      ))}
    </span>
  );
}

/** The end of a game's row on the list: the day over the length. */
function GameWhen({ day, length }: { day: string; length: string | null }) {
  return (
    <span className="games-when">
      <b>{day}</b>
      {length}
    </span>
  );
}

/** A game on the games list: the table's art, who won with what, the day and the length. */
export function GameRow({ game, today }: { game: Game; today: Date }) {
  const winner = gameWinner(game);
  return (
    <Row
      to={game.id ? routes.match(game.id) : undefined}
      leading={<GameThumb arts={gameArts(game)} />}
      title={winner?.player_name}
      sub={winner?.deck_name}
      trailing={<GameWhen day={gameDayLabel(game.match_date, today)} length={formatGameLength(game.duration_seconds)} />}
    />
  );
}

/** A game on home: the winner's art, the crown and their name, the deck, the date and the table size. */
export function GameSummaryRow({ game }: { game: Game }) {
  const winner = gameWinner(game);
  const day = parseDay(game.match_date);
  return (
    <Row
      className="min-h-14"
      to={game.id ? routes.match(game.id) : undefined}
      leading={<ArtThumb src={winner?.commander_image_url} />}
      title={
        <span className="games-winner">
          <Icon name="crown" size={14} />
          {winner?.player_name}
        </span>
      }
      sub={winner?.deck_name}
      trailing={
        <span className="games-met">
          {day ? monthDay(day) : null}
          <span className="games-met__players" aria-label={`${game.players.length} players`}>
            <Icon name="users" size={12} />
            {game.players.length}
          </span>
        </span>
      }
    />
  );
}

const SYNC_STATE: Record<QueueStatus, string> = {
  pending: 'Waiting to sync',
  syncing: 'Syncing',
  error: 'Not synced',
};

export interface WaitingGame {
  id: string;
  winnerName: string;
  deckName: string;
  /** Where the queue has got to with it. A game from an older list with no status reads as waiting. */
  status?: QueueStatus;
}

/** A game still on this device: who won with what, and where its sync stands. Pressing it opens the sync list. */
export function WaitingGameRow({ game, onOpen, compact }: { game: WaitingGame; onOpen: () => void; compact?: boolean }) {
  const status = game.status ?? 'pending';
  return (
    <Row
      className={compact ? 'min-h-14' : undefined}
      onClick={onOpen}
      leading={
        <span className={compact ? 'games-waiting games-waiting--square' : 'games-waiting'} aria-hidden="true">
          {status === 'syncing' ? <Spinner label={null} /> : <Icon name={status === 'error' ? 'warning' : 'timer'} size={20} />}
        </span>
      }
      title={game.winnerName}
      sub={game.deckName}
      trailing={<span className={status === 'error' ? 'games-sync games-sync--error' : 'games-sync'}>{SYNC_STATE[status]}</span>}
    />
  );
}
