/** The commander search of the deck sheet: a field, and Scryfall's matches as rows with art and identity pips. */
import type { CommanderCard } from '@podpal/api-client';
import { scryfallSearchCommandersOptions } from '@podpal/api-client/query';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { useDebouncedValue } from '@/features/manage/queries';
import { makeStyles, useTheme } from '@/theme';
import { ArtThumb, Group, Input, ManaPips, Row } from '@/ui';

const SEARCH_DEBOUNCE_MS = 300;
const MAX_RESULTS = 8;

/** The picture a card brings to a deck: the art crop first */
export function cardArt(card: Pick<CommanderCard, 'image_art_crop' | 'image_normal'>): string {
  return card.image_art_crop || card.image_normal || '';
}

export function CommanderSearch({
  onSelect,
  disabled,
  autoFocus,
}: {
  onSelect: (card: CommanderCard) => void;
  disabled?: boolean;
  autoFocus?: boolean;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  const [text, setText] = useState('');
  const query = useDebouncedValue(text.trim(), SEARCH_DEBOUNCE_MS);
  const open = query.length >= 2 && text.trim().length >= 2;

  const search = useQuery({
    ...scryfallSearchCommandersOptions({ query: { q: query, limit: MAX_RESULTS } }),
    enabled: open,
    staleTime: 5 * 60_000,
  });
  const results = open ? (search.data?.results ?? []).slice(0, MAX_RESULTS) : [];

  return (
    <View>
      <Input
        icon="search"
        placeholder="Commander"
        accessibilityLabel="Commander"
        value={text}
        onChangeText={setText}
        autoCorrect={false}
        autoCapitalize="words"
        autoFocus={autoFocus}
        editable={!disabled}
        returnKeyType="search"
        trailing={open && search.isFetching ? <ActivityIndicator color={colors.textSecondary} /> : undefined}
      />
      {results.length > 0 && (
        <Group plain style={styles.results}>
          {results.map((card) => (
            <Row
              key={card.name}
              flush
              card
              leading={<ArtThumb src={cardArt(card) || card.image_small} width={64} height={46} />}
              title={card.name}
              trailing={card.color_identity.length > 0 ? <ManaPips colors={card.color_identity} /> : undefined}
              onPress={() => {
                // The field is for searching: once a commander is chosen it empties
                setText('');
                onSelect(card);
              }}
            />
          ))}
        </Group>
      )}
    </View>
  );
}

const useStyles = makeStyles(({ space }) => ({
  results: { marginTop: space[2] },
}));
