import { gameWinner, type Game, type PendingMatch } from '@podpal/core';

import { routes } from '../routes';
import type { Deck, EloHistoryPoint, Match, TournamentEvent } from '../services/api';
import { Button, EmptyState, Group, Section } from '../ui';
import { GameSummaryRow, WaitingGameRow } from './GameRows';

interface RecentMatchesProps {
  /** The latest games, newest first; games still waiting to sync may lead the list. */
  matches: (Match | PendingMatch)[];
  /** Decks by id: the art for a game whose seats came without it. */
  deckMap?: Map<string, Deck>;
  /** No longer drawn: a game's Elo is on its own page. */
  eloHistoryByPlayer?: Map<string, EloHistoryPoint[]>;
  /** No longer drawn: the event a game belongs to is not on its row. */
  eventMap?: Map<string, TournamentEvent>;
  loading?: boolean;
  /** Where the full list is: the section's chevron. */
  onViewAll?: () => void;
}

function isWaiting(match: Match | PendingMatch): match is PendingMatch {
  return '_pending' in match && match._pending === true;
}

/** The seats with their art filled in from the deck list where the match did not carry it. */
function withArt(match: Match, deckMap?: Map<string, Deck>): Game {
  if (!deckMap) return match;
  return {
    ...match,
    players: match.players.map((seat) => {
      const art = (seat as { commander_image_url?: string | null }).commander_image_url;
      return art ? seat : { ...seat, commander_image_url: deckMap.get(seat.deck_id)?.commander_image_url ?? null };
    }),
  };
}

/** "Games" on home: the latest few as rows, each opening its own page. */
function RecentMatches({ matches, deckMap, loading = false, onViewAll }: RecentMatchesProps) {
  const openSyncQueue = () => window.dispatchEvent(new CustomEvent('openSyncQueue'));

  return (
    <Section title="Games" link={onViewAll ? { onClick: onViewAll, ariaLabel: 'All games' } : undefined}>
      {loading ? (
        <div className="games-loading" role="status" aria-label="Loading">
          <span className="pp-spinner" />
        </div>
      ) : matches.length === 0 ? (
        <EmptyState icon="dice" title="No games yet">
          <Button size="s" to={routes.matchTracker()}>
            Start a game
          </Button>
        </EmptyState>
      ) : (
        <Group>
          {matches.map((match) => {
            if (isWaiting(match)) {
              const winner = gameWinner(match);
              return (
                <WaitingGameRow
                  key={match._tempId}
                  compact
                  game={{ id: match._tempId, winnerName: winner?.player_name ?? 'Unknown player', deckName: winner?.deck_name ?? 'Unknown deck' }}
                  onOpen={openSyncQueue}
                />
              );
            }
            return <GameSummaryRow key={match.id} game={withArt(match, deckMap)} />;
          })}
        </Group>
      )}
    </Section>
  );
}

export default RecentMatches;
