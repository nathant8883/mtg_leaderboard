import { cardImageUrl, cardPageUrl, type DecklistCard } from '@podpal/core';

import { CardFace, Gem } from '../../ui';

export interface GridCard {
  key: string;
  name: string;
  /** The list's line for the card: its picture, its page, how many. Null draws the name alone. */
  card: DecklistCard | null;
}

interface CardGridProps {
  cards: readonly GridCard[];
  /** Mark the Game Changers. Off where every card of the grid is one. */
  marks?: boolean;
}

/** Cards as their own faces, three to a row. A card opens its page on Scryfall. */
export function CardGrid({ cards, marks = true }: CardGridProps) {
  return (
    <div className="stats-cards">
      {cards.map(({ key, name, card }) => {
        const page = cardPageUrl(card);
        return (
          <div key={key} className="stats-card">
            <CardFace src={cardImageUrl(card)} name={name} href={page ?? undefined} target={page ? '_blank' : undefined} />
            {card && card.quantity > 1 ? (
              <span className="stats-card__tag" data-theme="night">
                <span aria-hidden="true">×</span>
                {card.quantity}
                <span className="sr-only"> copies</span>
              </span>
            ) : null}
            {marks && card?.game_changer ? (
              <span className="stats-card__tag stats-card__tag--mark" data-theme="night" role="img" aria-label="Game Changer" title="Game Changer">
                <Gem rarity="mythic" />
              </span>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
