/** Draft set search: up to four sets, picked from the API's Scryfall search (port of web's SetPicker) */
import type { EventDraftSet } from '@podpal/api-client';
import { eventsSearchSetsOptions } from '@podpal/api-client/query';
import { legacyColors as colors, legacyFontSizes as fontSizes, legacyRadii as radii, legacySpacing as spacing } from '@podpal/tokens';
import { useQuery } from '@tanstack/react-query';
import { X } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { TextField } from '@/components/display/TextField';
import { MAX_SETS } from '@/features/events/eventLogic';
import { SetIcon } from '@/features/events/parts';
import { useDebouncedValue } from '@/features/manage/queries';

const SEARCH_DEBOUNCE_MS = 300;
const MAX_RESULTS = 8;

export function SetPicker({
  selected,
  onChange,
  disabled,
}: {
  selected: EventDraftSet[];
  onChange: (sets: EventDraftSet[]) => void;
  disabled?: boolean;
}) {
  const [text, setText] = useState('');
  const query = useDebouncedValue(text.trim(), SEARCH_DEBOUNCE_MS);
  const full = selected.length >= MAX_SETS;
  const open = query.length >= 2 && !full;

  const search = useQuery({
    ...eventsSearchSetsOptions({ query: { q: query } }),
    enabled: open,
    staleTime: 5 * 60_000,
  });
  const chosen = new Set(selected.map((s) => s.code));
  const results = (search.data ?? []).filter((s) => !chosen.has(s.code)).slice(0, MAX_RESULTS);

  const add = (set: EventDraftSet) => {
    onChange([...selected, { code: set.code, name: set.name, icon_svg_uri: set.icon_svg_uri }]);
    setText('');
  };

  return (
    <View style={styles.wrap}>
      <TextField
        label={`Sets (${selected.length}/${MAX_SETS})`}
        value={text}
        onChangeText={setText}
        placeholder={full ? undefined : 'Search sets'}
        autoCorrect={false}
        editable={!disabled && !full}
      />
      {open && (search.isFetching || results.length > 0) && (
        <View style={styles.results}>
          {search.isFetching && results.length === 0 ? (
            <ActivityIndicator color={colors.primary} style={styles.spinner} />
          ) : (
            results.map((set) => (
              <Pressable
                key={set.code}
                onPress={() => add(set)}
                accessibilityRole="button"
                style={({ pressed }) => [styles.result, pressed && styles.pressed]}
              >
                <SetIcon set={set} size={20} />
                <Text style={styles.resultName} numberOfLines={1}>
                  {set.name}
                </Text>
                <Text style={styles.code}>{set.code.toUpperCase()}</Text>
              </Pressable>
            ))
          )}
        </View>
      )}
      {selected.length > 0 && (
        <View style={styles.chips}>
          {selected.map((set) => (
            <View key={set.code} style={styles.chip}>
              <SetIcon set={set} size={14} />
              <Text style={styles.chipText}>{set.code.toUpperCase()}</Text>
              <Pressable
                onPress={() => onChange(selected.filter((s) => s.code !== set.code))}
                disabled={disabled}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={`Remove ${set.name}`}
              >
                <X color={colors.textMuted} size={14} />
              </Pressable>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm },
  results: {
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceRaised,
    overflow: 'hidden',
  },
  spinner: { padding: spacing.md },
  result: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 44, paddingHorizontal: spacing.md },
  pressed: { backgroundColor: colors.border },
  resultName: { flex: 1, color: colors.text, fontSize: fontSizes.sm },
  code: { color: colors.textMuted, fontSize: fontSizes.xs, fontWeight: '700' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    minHeight: 30,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceRaised,
  },
  chipText: { color: colors.textBody, fontSize: fontSizes.xs, fontWeight: '700' },
});
