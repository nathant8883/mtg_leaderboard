import type { Deck, Player } from '../services/api';
import { ArtThumb, Button, EmptyState, Group, IconButton, Row } from '../ui';

interface DeckListProps {
  decks: Deck[];
  players: Player[];
  matchCounts?: Record<string, number>;
  onEdit: (deck: Deck) => void;
  onDelete: (deck: Deck) => void;
  onAdd: () => void;
}

/** Admin: every deck, to edit, or to delete when it has played no games. */
function DeckList({ decks, players, matchCounts = {}, onEdit, onDelete, onAdd }: DeckListProps) {
  const owner = (playerId: string) => players.find((player) => player.id === playerId)?.name ?? 'Unknown player';

  if (decks.length === 0) {
    return (
      <EmptyState icon="deck" title="No decks yet">
        <Button size="s" onClick={onAdd}>
          Add deck
        </Button>
      </EmptyState>
    );
  }

  return (
    <Group>
      {decks.map((deck) => (
        <Row
          key={deck.id}
          card
          className={deck.disabled ? 'opacity-60' : undefined}
          leading={<ArtThumb src={deck.commander_image_url} />}
          title={deck.name}
          sub={[owner(deck.player_id), deck.disabled ? 'Disabled' : null, deck.commander].filter(Boolean).join(' · ')}
          trailing={
            <span className="flex flex-none items-center gap-1">
              <IconButton icon="edit" label={`Edit ${deck.name}`} variant="plain" size="s" onClick={() => onEdit(deck)} />
              {!matchCounts[deck.id!] && (
                <Button variant="danger" size="s" onClick={() => onDelete(deck)}>
                  Delete
                </Button>
              )}
            </span>
          }
        />
      ))}
    </Group>
  );
}

export default DeckList;
