import {
  DECKLIST_GROUP_OPTIONS,
  DECKLIST_SORT_OPTIONS,
  DECKLIST_SOURCE_NAMES,
  buildDecklistSections,
  countCards,
  listedCards,
  type Decklist,
  type DecklistView,
} from '@podpal/core';
import { useMemo, useState } from 'react';
import { Linking, View } from 'react-native';

import { makeStyles } from '@/theme';
import { Chip, Field, IconButton, Segmented, Sheet, Text } from '@/ui';

import { CardGrid } from './CardGrid';
import { CardList } from './CardList';
import { formatListDate } from './dates';
import { loadListView, saveListView } from './listView';

interface DeckCardsProps {
  decklist: Decklist;
  isOwner: boolean;
  /** Opens the owner's list controls. */
  onManage: () => void;
}

/** The line over a grid of cards: what they are and how many. */
export function GroupHead({ title, count, mark }: { title: string; count: number; mark?: React.ReactNode }) {
  const styles = useStyles();
  return (
    <View style={styles.head} accessible accessibilityRole="header" accessibilityLabel={`${title}: ${count}`}>
      {mark}
      <Text style={styles.headTitle}>{title}</Text>
      <Text style={styles.headCount}>{count}</Text>
    </View>
  );
}

/** The list as card faces or as lines with their mana costs, grouped and sorted the way the player last chose. */
export function DeckCards({ decklist, isOwner, onManage }: DeckCardsProps) {
  const styles = useStyles();
  const [view, setView] = useState(loadListView);
  const [choosing, setChoosing] = useState(false);

  const updateView = (next: Partial<DecklistView>) => {
    const merged = { ...view, ...next };
    setView(merged);
    saveListView(merged);
  };

  const sections = useMemo(() => {
    const built = buildDecklistSections(listedCards(decklist.cards), view.group, view.sort);
    // Ungrouped, the list is one run of cards from the commander on
    if (view.group !== 'none' || built.length === 0) return built;
    const cards = built.flatMap((section) => section.cards);
    return [{ key: 'deck', title: 'Deck', cards, count: countCards(cards) }];
  }, [decklist, view]);
  const source = DECKLIST_SOURCE_NAMES[decklist.source] || decklist.source;

  return (
    <>
      <View style={styles.bar}>
        <IconButton icon="sliders" label="Group and sort" variant="plain" size="s" iconSize={16} style={styles.start} onPress={() => setChoosing(true)} />
        <IconButton
          icon={view.show === 'list' ? 'deck' : 'list'}
          label={view.show === 'list' ? 'Show as cards' : 'Show as list'}
          variant="plain"
          size="s"
          iconSize={16}
          style={styles.toggle}
          onPress={() => updateView({ show: view.show === 'list' ? 'cards' : 'list' })}
        />
        <View style={styles.grow} />
        {isOwner && decklist.visibility === 'hidden' ? <Chip style={styles.chip}>Hidden</Chip> : null}
        <Chip icon="link" accessibilityLabel={`${source} list`} style={styles.chip} onPress={() => void Linking.openURL(decklist.url)}>
          {source}
        </Chip>
        {isOwner ? <IconButton icon="more" label="List" variant="plain" size="s" style={styles.end} onPress={onManage} /> : null}
      </View>

      {isOwner && decklist.last_error ? (
        <Text variant="caption" color="signalWarn" style={styles.problem}>
          Last refresh failed {formatListDate(decklist.last_error_at)}: {decklist.last_error}
        </Text>
      ) : null}

      {sections.map((section, index) => (
        <View key={section.key}>
          {/* The commander heads the list as its first card, without a heading of its own; so does an ungrouped list */}
          {index === 0 && (section.key === 'commander' || section.key === 'deck') ? null : <GroupHead title={section.title} count={section.count} />}
          {view.show === 'list' ? (
            <CardList cards={section.cards} />
          ) : (
            <CardGrid cards={section.cards.map((card) => ({ key: `${card.board}-${card.name_key}`, name: card.name, card }))} />
          )}
        </View>
      ))}

      <Sheet open={choosing} onClose={() => setChoosing(false)} title="Group and sort" contentStyle={styles.choices}>
        <Field label="Group">
          <Segmented options={DECKLIST_GROUP_OPTIONS} value={view.group} onChange={(group) => updateView({ group })} label="Group" />
        </Field>
        <Field label="Sort">
          <Segmented options={DECKLIST_SORT_OPTIONS} value={view.sort} onChange={(sort) => updateView({ sort })} label="Sort" />
        </Field>
      </Sheet>
    </>
  );
}

const useStyles = makeStyles(({ colors, space, type }) => ({
  bar: { flexDirection: 'row', alignItems: 'center', gap: space[2], marginTop: 13, marginBottom: 5 },
  start: { marginLeft: -10 },
  toggle: { marginLeft: -8 },
  end: { marginRight: -10 },
  grow: { flex: 1 },
  chip: { height: 26 },
  problem: { marginBottom: space[2] },
  choices: { gap: space[4] },
  head: { flexDirection: 'row', alignItems: 'center', gap: space[2], marginTop: 18, marginBottom: 10 },
  headTitle: { fontFamily: type.title.fontFamily, fontSize: 14, lineHeight: 16, color: colors.textSecondary },
  headCount: { fontFamily: type.title.fontFamily, fontSize: 14, lineHeight: 16, color: colors.textTertiary, fontVariant: ['tabular-nums', 'lining-nums'] },
}));
