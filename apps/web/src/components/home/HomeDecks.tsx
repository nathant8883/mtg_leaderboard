import { homeTopDecks } from '@podpal/core';

import { routes } from '../../routes';
import type { DeckLeaderboardEntry } from '../../services/api';
import { DeckRail, DeckTile, Section } from '../../ui';

export interface HomeDecksProps {
  decks: readonly DeckLeaderboardEntry[];
  className?: string;
}

/** Decks: the top placed decks as a rail of tiles, and the way to the deck leaderboard. */
export function HomeDecks({ decks, className }: HomeDecksProps) {
  const top = homeTopDecks(decks);
  if (top.length === 0) return null;
  return (
    <Section className={className} title="Decks" link={{ to: routes.leaderboard('decks'), ariaLabel: 'Decks' }}>
      <DeckRail>
        {top.map((deck, index) => (
          <DeckTile
            key={deck.deck_id}
            name={deck.deck_name}
            sub={deck.player_name}
            art={deck.commander_image_url}
            colors={deck.colors}
            commander={deck.commander}
            winRate={deck.win_rate}
            wins={deck.wins}
            losses={deck.losses}
            place={index + 1}
            to={routes.deck(deck.deck_id)}
          />
        ))}
      </DeckRail>
    </Section>
  );
}
