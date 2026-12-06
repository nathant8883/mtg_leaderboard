/** Commander name input with Scryfall autocomplete (port of web's CommanderAutocomplete) */
import type { CommanderCard } from '@podpal/api-client';
import { scryfallSearchCommandersOptions } from '@podpal/api-client/query';
import { legacyColors as colors, legacyFontSizes as fontSizes, legacyRadii as radii, legacySpacing as spacing } from '@podpal/tokens';
import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { ColorPips } from '@/components/display/ColorPips';
import { TextField } from '@/components/display/TextField';
import { useDebouncedValue } from '@/features/manage/queries';

const SEARCH_DEBOUNCE_MS = 300;
const MAX_RESULTS = 8;

export function CommanderSearch({
  value,
  onChangeText,
  onSelect,
  disabled,
}: {
  value: string;
  onChangeText: (text: string) => void;
  onSelect: (card: CommanderCard) => void;
  disabled?: boolean;
}) {
  // The name last picked from the list; results stay hidden until the text changes again
  const [picked, setPicked] = useState<string | null>(value || null);
  const query = useDebouncedValue(value.trim(), SEARCH_DEBOUNCE_MS);
  const open = query.length >= 2 && picked !== value;

  const search = useQuery({
    ...scryfallSearchCommandersOptions({ query: { q: query, limit: MAX_RESULTS } }),
    enabled: open,
    staleTime: 5 * 60_000,
  });
  const results = (search.data?.results ?? []).slice(0, MAX_RESULTS);

  return (
    <View style={styles.wrap}>
      <TextField
        label="Commander"
        value={value}
        onChangeText={onChangeText}
        placeholder="Search commanders"
        autoCorrect={false}
        autoCapitalize="words"
        editable={!disabled}
      />
      {open && (search.isFetching || results.length > 0) && (
        <View style={styles.results}>
          {search.isFetching && results.length === 0 ? (
            <ActivityIndicator color={colors.primary} style={styles.spinner} />
          ) : (
            results.map((card) => (
              <Pressable
                key={card.name}
                onPress={() => {
                  setPicked(card.name);
                  onSelect(card);
                }}
                accessibilityRole="button"
                accessibilityLabel={card.name}
                style={({ pressed }) => [styles.result, pressed && styles.resultPressed]}
              >
                <Image source={card.image_small} style={styles.thumb} contentFit="cover" />
                <View style={styles.info}>
                  <Text style={styles.name} numberOfLines={1}>
                    {card.name}
                  </Text>
                  <Text style={styles.type} numberOfLines={1}>
                    {card.type_line}
                  </Text>
                </View>
                <ColorPips colors={card.color_identity} size={14} />
              </Pressable>
            ))
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs },
  results: {
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceRaised,
    overflow: 'hidden',
  },
  spinner: { padding: spacing.md },
  result: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.sm },
  resultPressed: { backgroundColor: colors.border },
  thumb: { width: 36, height: 50, borderRadius: 4, backgroundColor: colors.surface },
  info: { flex: 1, minWidth: 0 },
  name: { color: colors.text, fontSize: fontSizes.sm, fontWeight: '600' },
  type: { color: colors.textMuted, fontSize: fontSizes.xs },
});
