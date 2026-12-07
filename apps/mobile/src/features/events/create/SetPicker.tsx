/** Draft set search: up to four sets, picked from the API's Scryfall search (port of web's SetPicker) */
import type { EventDraftSet } from '@podpal/api-client';
import { eventsSearchSetsOptions } from '@podpal/api-client/query';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { MAX_SETS } from '@/features/events/eventLogic';
import { SetIcon } from '@/features/events/parts';
import { useDebouncedValue } from '@/features/manage/queries';
import { makeStyles, useTheme } from '@/theme';
import { Group, Icon, Input, Row, Text } from '@/ui';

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
  const styles = useStyles();
  const { colors } = useTheme();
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
      <Input
        icon="search"
        accessibilityLabel="Set"
        value={text}
        onChangeText={setText}
        placeholder={full ? `${MAX_SETS} sets` : 'Set'}
        autoCorrect={false}
        editable={!disabled && !full}
        trailing={open && search.isFetching ? <ActivityIndicator color={colors.textSecondary} /> : undefined}
      />
      {open && results.length > 0 ? (
        <Group>
          {results.map((set) => (
            <Row
              key={set.code}
              minHeight={48}
              leading={<SetIcon set={set} size={20} />}
              title={set.name}
              plain
              value={set.code.toUpperCase()}
              onPress={() => add(set)}
            />
          ))}
        </Group>
      ) : null}
      {selected.length > 0 ? (
        <View style={styles.chips}>
          {selected.map((set) => (
            <Pressable
              key={set.code}
              onPress={() => onChange(selected.filter((s) => s.code !== set.code))}
              disabled={disabled}
              hitSlop={4}
              accessibilityRole="button"
              accessibilityLabel={`Remove ${set.name}`}
              style={styles.chip}
            >
              <SetIcon set={set} size={14} />
              <Text variant="label" color="textSecondary" numberOfLines={1} style={styles.chipName}>
                {set.name}
              </Text>
              <Icon name="close" size={14} color={colors.textSecondary} />
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles(({ colors, radius, space }) => ({
  wrap: { gap: space[2] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 36,
    maxWidth: '100%',
    paddingHorizontal: space[3],
    borderRadius: radius.xs,
    backgroundColor: colors.bgRaised,
  },
  chipName: { flexShrink: 1 },
}));
