import { cardPageUrl, manaCostSymbols, manaSymbolUrl, type DecklistCard } from '@podpal/core';
import { Image } from 'expo-image';
import { Linking, View } from 'react-native';

import { makeStyles, useTheme } from '@/theme';
import { elevationStyle, Gem, Press, Text } from '@/ui';

interface CardListProps {
  cards: readonly DecklistCard[];
}

/** Cards one to a line: how many, the name, its mana cost. A line opens the card's page on Scryfall. */
export function CardList({ cards }: CardListProps) {
  const styles = useStyles();
  const { name: theme } = useTheme();
  return (
    <View style={[styles.list, elevationStyle(theme, 1)]}>
      {cards.map((card, index) => {
        const page = cardPageUrl(card);
        const faces = manaCostSymbols(card);
        return (
          <Press
            key={`${card.board}-${card.name_key}`}
            label={card.quantity > 1 ? `${card.quantity} ${card.name}` : card.name}
            onPress={page ? () => void Linking.openURL(page) : undefined}
            focusRing="inside"
            style={[styles.row, index > 0 && styles.divided]}
          >
            {card.quantity > 1 ? <Text style={styles.count}>{card.quantity}</Text> : null}
            <Text variant="bodyS" numberOfLines={1} style={styles.name}>
              {card.name}
            </Text>
            {card.game_changer ? <Gem rarity="mythic" /> : null}
            {faces.length > 0 ? (
              <View style={styles.cost}>
                {faces.map((symbols, face) => (
                  <View key={face} style={styles.face}>
                    {face > 0 ? (
                      <Text variant="caption" color="textTertiary">
                        {'//'}
                      </Text>
                    ) : null}
                    {symbols.map((symbol, at) => (
                      <Image key={at} source={{ uri: manaSymbolUrl(symbol) }} style={styles.symbol} contentFit="contain" accessible={false} />
                    ))}
                  </View>
                ))}
              </View>
            ) : null}
          </Press>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles(({ colors, radius, space, type }) => ({
  list: { borderRadius: radius.sm, backgroundColor: colors.bgSurface, overflow: 'hidden', marginBottom: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[2], minHeight: 40, paddingVertical: space[2], paddingHorizontal: 14 },
  divided: { borderTopWidth: 1, borderTopColor: colors.lineSubtle },
  count: { fontFamily: type.statS.fontFamily, fontSize: 14, lineHeight: 16, color: colors.textTertiary, fontVariant: ['tabular-nums', 'lining-nums'] },
  name: { flexShrink: 1 },
  cost: { marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', gap: 6 },
  face: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  symbol: { width: 15, height: 15 },
}));
