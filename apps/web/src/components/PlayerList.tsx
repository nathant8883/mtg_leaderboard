import type { Player } from '../services/api';
import { Avatar, Button, EmptyState, Group, IconButton, Row, avatarSrc } from '../ui';

interface PlayerListProps {
  players: Player[];
  onEdit: (player: Player) => void;
  onDelete: (player: Player) => void;
  onAdd: () => void;
  isLoading?: boolean;
}

/** Admin: every player, to edit or delete. */
function PlayerList({ players, onEdit, onDelete, onAdd, isLoading = false }: PlayerListProps) {
  if (isLoading && players.length === 0) {
    return (
      <div className="grid place-items-center py-16">
        <span className="pp-spinner" role="status" aria-label="Loading" />
      </div>
    );
  }

  if (players.length === 0) {
    return (
      <EmptyState icon="users" title="No players yet">
        <Button size="s" onClick={onAdd}>
          Add player
        </Button>
      </EmptyState>
    );
  }

  return (
    <Group>
      {players.map((player) => {
        const decks = player.deck_ids?.length || 0;
        return (
          <Row
            key={player.id}
            leading={<Avatar name={player.name} src={avatarSrc(player.custom_avatar, player.picture)} decorative />}
            title={player.name}
            sub={`${decks} ${decks === 1 ? 'deck' : 'decks'}`}
            trailing={
              <span className="flex flex-none items-center gap-1">
                <IconButton icon="edit" label={`Edit ${player.name}`} variant="plain" size="s" onClick={() => onEdit(player)} />
                <Button variant="danger" size="s" onClick={() => onDelete(player)}>
                  Delete
                </Button>
              </span>
            }
          />
        );
      })}
    </Group>
  );
}

export default PlayerList;
