import { shortDate } from '@podpal/core';

import type { PendingQuickDeck } from '../services/api';
import { ArtThumb, Button, Group, Row, Section } from '../ui';

interface PendingDeckReviewProps {
  pendingDecks: PendingQuickDeck[];
  onAccept: (deckId: string) => void;
  onDelete: (deckId: string) => void;
  isLoading?: boolean;
  className?: string;
}

/** Decks other players made for you during a game, to keep or delete. */
function PendingDeckReview({ pendingDecks, onAccept, onDelete, isLoading, className }: PendingDeckReviewProps) {
  if (pendingDecks.length === 0) return null;

  return (
    <Section className={className} title="Pending decks">
      <Group>
        {pendingDecks.map((deck) => (
          <Row
            key={deck.id}
            card
            leading={<ArtThumb src={deck.commander_image_url} />}
            title={deck.name}
            sub={[deck.created_by_player_name, shortDate(deck.created_at)].filter(Boolean).join(' · ')}
            trailing={
              <span className="flex flex-none gap-2">
                <Button variant="secondary" size="s" onClick={() => onAccept(deck.id!)} disabled={isLoading}>
                  Keep
                </Button>
                <Button variant="danger" size="s" onClick={() => onDelete(deck.id!)} disabled={isLoading}>
                  Delete
                </Button>
              </span>
            }
          />
        ))}
      </Group>
    </Section>
  );
}

export default PendingDeckReview;
