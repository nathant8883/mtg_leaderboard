import type { Deck, Player } from '../services/api';
import { Avatar, avatarSrc, Button, EmptyState, Group, IconButton, Loading, Row } from '../ui';

interface PlayerListProps {
  players: Player[];
  /** Every deck, to count each player's */
  decks: Deck[];
  onEdit: (player: Player) => void;
  onDelete: (player: Player) => void;
  onAdd: () => void;
  isLoading?: boolean;
}

/** Admin: every player, to edit or delete. */
function PlayerList({ players, decks: allDecks, onEdit, onDelete, onAdd, isLoading = false }: PlayerListProps) {
  if (isLoading && players.length === 0) {
    return (
      <Loading className="min-h-0 py-16" />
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
        const decks = allDecks.filter((deck) => deck.player_id === player.id).length;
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
