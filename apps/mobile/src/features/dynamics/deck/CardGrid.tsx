import { cardImageUrl, cardPageUrl, type DecklistCard } from '@podpal/core';
import { nightColors } from '@podpal/tokens';
import { Linking, View, useWindowDimensions } from 'react-native';

import { makeStyles, useTheme } from '@/theme';
import { CardFace, Gem, Text } from '@/ui';

import { alpha } from '../parts';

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

const COLUMNS = 3;
const GAP = 8;

/** Cards as their own faces, three to a row. A card opens its page on Scryfall. */
export function CardGrid({ cards, marks = true }: CardGridProps) {
  const styles = useStyles();
  const { space } = useTheme();
  const { width: screen } = useWindowDimensions();
  // The floor keeps three to a row whatever the rounding
  const width = Math.floor((screen - space.gutter * 2 - GAP * (COLUMNS - 1)) / COLUMNS);

  return (
    <View style={styles.grid}>
      {cards.map(({ key, name, card }) => {
        const page = cardPageUrl(card);
        return (
          <View key={key}>
            <CardFace src={cardImageUrl(card)} name={name} width={width} onPress={page ? () => void Linking.openURL(page) : undefined} />
            {card && card.quantity > 1 ? (
              <View style={[styles.tag, styles.count]} pointerEvents="none" accessible accessibilityLabel={`${card.quantity} copies`}>
                <Text style={styles.tagText}>×{card.quantity}</Text>
              </View>
            ) : null}
            {marks && card?.game_changer ? (
              <View style={[styles.tag, styles.mark]} pointerEvents="none" accessible accessibilityRole="image" accessibilityLabel="Game Changer">
                <Gem rarity="mythic" />
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles(({ radius, type }) => ({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
  // On a card's face: how many of it, and the Game Changer mark. Dark in both themes.
  tag: {
    position: 'absolute',
    top: 6,
    height: 20,
    paddingHorizontal: 6,
    borderRadius: radius.xs,
    backgroundColor: alpha(nightColors.bgSunken, 0.78),
    alignItems: 'center',
    justifyContent: 'center',
  },
  count: { left: 6 },
  mark: { right: 6 },
  tagText: { fontFamily: type.title.fontFamily, fontSize: 12, lineHeight: 14, color: nightColors.textPrimary, fontVariant: ['tabular-nums', 'lining-nums'] },
}));
