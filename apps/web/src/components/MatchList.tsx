import { shortDate, toLocalDateString } from '@podpal/core';

import type { Match } from '../services/api';
import { Button, EmptyState, Group, IconButton, Loading, Row } from '../ui';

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
      <Loading className="min-h-0 py-16" />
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
            wrap
            title={date}
            sub={
              <>
                {winner && <span className="block">{winner.player_name} won</span>}
                <span className="mt-0.5 block type-caption">{match.players.map((player) => `${player.player_name}, ${player.deck_name}`).join(' · ')}</span>
              </>
            }
            actions={
              <>
                <IconButton icon="edit" label={`Edit the game of ${date}`} variant="plain" size="s" onClick={() => onEdit(match)} />
                <Button variant="danger" size="s" onClick={() => onDelete(match)}>
                  Delete
                </Button>
              </>
            }
          />
        );
      })}
    </Group>
  );
}

export default MatchList;
