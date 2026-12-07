import { shortDate, toLocalDateString } from '@podpal/core';

import type { Match } from '../services/api';
import { Button, EmptyState, Group, IconButton, Row } from '../ui';

interface MatchListProps {
  matches: Match[];
  onEdit: (match: Match) => void;
  onDelete: (match: Match) => void;
  onAdd: () => void;
  isLoading?: boolean;
}

/** Admin: recorded games, to edit or delete. */
function MatchList({ matches, onEdit, onDelete, onAdd, isLoading = false }: MatchListProps) {
  if (isLoading && matches.length === 0) {
    return (
      <div className="grid place-items-center py-16">
        <span className="pp-spinner" role="status" aria-label="Loading" />
      </div>
    );
  }

  if (matches.length === 0) {
    return (
      <EmptyState icon="d20" title="No games yet">
        <Button size="s" onClick={onAdd}>
          Add game
        </Button>
      </EmptyState>
    );
  }

  const today = toLocalDateString();

  return (
    <Group>
      {matches.map((match) => {
        const winner = match.players.find((player) => player.is_winner);
        const date = shortDate(match.match_date, today);
        return (
          <Row
            key={match.id}
            className="items-start"
            trailing={
              <span className="flex flex-none items-center gap-1">
                <IconButton icon="edit" label={`Edit the game of ${date}`} variant="plain" size="s" onClick={() => onEdit(match)} />
                <Button variant="danger" size="s" onClick={() => onDelete(match)}>
                  Delete
                </Button>
              </span>
            }
          >
            <span className="block type-title">{date}</span>
            {winner && <span className="block type-body-s text-text-secondary">{winner.player_name} won</span>}
            <span className="me-admin-seats">{match.players.map((player) => `${player.player_name}, ${player.deck_name}`).join(' · ')}</span>
          </Row>
        );
      })}
    </Group>
  );
}

export default MatchList;
