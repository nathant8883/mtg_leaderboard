import { deckStandings, winRateOf } from '@podpal/core';

import { useAuth } from '../contexts/AuthContext';
import { routes } from '../routes';
import type { DeckLeaderboardEntry } from '../services/api';
import { Button, DeckGrid, DeckTile, EmptyState } from '../ui';
import { LoadFailed } from './me/LoadFailed';

interface DeckLeaderboardProps {
  decks: DeckLeaderboardEntry[];
  loading?: boolean;
  /** The request failed: with nothing from before, the list offers to ask again. */
  failed?: boolean;
  onRetry?: () => void;
}

/** The pod's decks by win rate, as tiles: place, owner, win rate and record. */
function DeckLeaderboard({ decks, loading = false, failed = false, onRetry }: DeckLeaderboardProps) {
  const { isGuest } = useAuth();

  if (loading && decks.length === 0) {
    return (
      <div className="grid place-items-center py-16">
        <span className="pp-spinner" role="status" aria-label="Loading" />
      </div>
    );
  }

  if (decks.length === 0 && failed && onRetry) return <LoadFailed onRetry={onRetry} className="mt-10" />;

  if (decks.length === 0) {
    return (
      <EmptyState icon="deck" title="No games yet" className="mt-10">
        <Button size="s" to={routes.matchTracker()}>
          New game
        </Button>
      </EmptyState>
    );
  }

  return (
    <DeckGrid>
      {deckStandings(decks).map(({ place, entry }) => (
        <DeckTile
          key={entry.deck_id}
          name={entry.deck_name}
          sub={entry.player_name}
          art={entry.commander_image_url}
          colors={entry.colors}
          commander={entry.commander}
          winRate={winRateOf(entry.wins, entry.games_played)}
          wins={entry.wins}
          losses={entry.losses}
          place={place}
          // A deck's page is for the signed in; a guest goes to its owner
          to={isGuest ? routes.player(entry.player_id) : routes.deck(entry.deck_id)}
        />
      ))}
    </DeckGrid>
  );
}

export default DeckLeaderboard;
