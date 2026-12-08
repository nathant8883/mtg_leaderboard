import { cardPageUrl, manaCostSymbols, manaSymbolUrl, type DecklistCard } from '@podpal/core';

import { Gem } from '../../ui';

interface CardListProps {
  cards: readonly DecklistCard[];
}

/** Cards one to a line: how many, the name, its mana cost. A line opens the card's page on Scryfall. */
export function CardList({ cards }: CardListProps) {
  return (
    <ul className="stats-cardlist">
      {cards.map((card) => {
        const page = cardPageUrl(card);
        const faces = manaCostSymbols(card);
        const body = (
          <>
            {card.quantity > 1 ? <span className="stats-cardlist__count">{card.quantity}</span> : null}
            <span className="stats-cardlist__name">{card.name}</span>
            {card.game_changer ? (
              <span className="stats-cardlist__mark" role="img" aria-label="Game Changer" title="Game Changer">
                <Gem rarity="mythic" />
              </span>
            ) : null}
            {faces.length > 0 ? (
              <span className="stats-cardlist__cost" aria-label={card.mana_cost ?? undefined}>
                {faces.map((symbols, face) => (
                  <span key={face} className="stats-cardlist__face">
                    {face > 0 ? <span aria-hidden="true">{'//'}</span> : null}
                    {symbols.map((symbol, at) => (
                      <img key={at} src={manaSymbolUrl(symbol)} alt="" loading="lazy" />
                    ))}
                  </span>
                ))}
              </span>
            ) : null}
          </>
        );
        return (
          <li key={`${card.board}-${card.name_key}`}>
            {page ? (
              <a className="stats-cardlist__row" href={page} target="_blank" rel="noreferrer">
                {body}
              </a>
            ) : (
              <span className="stats-cardlist__row">{body}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
