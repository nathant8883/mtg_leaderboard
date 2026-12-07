import type { DeckLeaderboardEntry } from '@podpal/api-client';
import { homeTopDecks } from '@podpal/core';
import type { StyleProp, ViewStyle } from 'react-native';

import { DeckRail, DeckTile, Section } from '@/ui';

export interface HomeDecksProps {
  decks: readonly DeckLeaderboardEntry[];
  style?: StyleProp<ViewStyle>;
}

/** Decks: the top placed decks as a rail of tiles, and the way to the deck leaderboard. */
export function HomeDecks({ decks, style }: HomeDecksProps) {
  const top = homeTopDecks(decks);
  if (top.length === 0) return null;
  return (
    <Section style={style} title="Decks" link={{ href: { pathname: '/leaderboard', params: { tab: 'decks' } }, accessibilityLabel: 'Decks' }}>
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
            href={{ pathname: '/deck/[deckId]', params: { deckId: deck.deck_id } }}
          />
        ))}
      </DeckRail>
    </Section>
  );
}
