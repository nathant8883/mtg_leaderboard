import { boardTitle, versionSummary, type DecklistChange } from '@podpal/core';
import { useQuery } from '@tanstack/react-query';
import { Fragment, useState } from 'react';
import { View } from 'react-native';

import { makeStyles, useTheme } from '@/theme';
import { Button, EmptyState, Group, Icon, LoadFailed, LoadingBlock, Row, Text } from '@/ui';

import { loadState, STATE_GAP } from '../parts';
import { formatListDate } from './dates';
import { deckPageKeys, fetchVersions } from './requests';

function ChangeLine({ change, added }: { change: DecklistChange; added: boolean }) {
  const styles = useStyles();
  return (
    <View style={styles.change} accessible accessibilityLabel={`${added ? 'Added' : 'Removed'} ${change.quantity} ${change.name}`}>
      <Text variant="bodyS" color={added ? 'signalGain' : 'signalLoss'} tabular style={styles.changeCount}>
        {added ? '+' : '−'}
        {change.quantity}
      </Text>
      <Text variant="bodyS" color="textSecondary" style={styles.changeName}>
        {change.name}
      </Text>
      {change.board !== 'mainboard' ? (
        <Text variant="caption" color="textTertiary">
          {boardTitle(change.board)}
        </Text>
      ) : null}
    </View>
  );
}

/** The list's versions, newest first, each opening to what it added and removed. */
export function DeckHistory({ deckId }: { deckId: string }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const versions = useQuery({ queryKey: deckPageKeys.versions(deckId), queryFn: () => fetchVersions(deckId) });
  // Undefined until a version is chosen: the newest starts open
  const [chosen, setChosen] = useState<number | null | undefined>(undefined);

  const state = loadState([versions]);
  if (state === 'loading') return <LoadingBlock />;
  if (state === 'failed' || !versions.data) return <LoadFailed style={STATE_GAP} onRetry={() => void versions.refetch()} />;
  if (versions.data.length === 0) {
    return (
      <EmptyState icon="list" title="No history" style={styles.first}>
        <Button size="s" onPress={() => void versions.refetch()}>
          Try again
        </Button>
      </EmptyState>
    );
  }

  const open = chosen === undefined ? versions.data[0].number : chosen;

  return (
    <Group style={styles.first}>
      {versions.data.map((entry) => {
        const summary = versionSummary(entry);
        const changed = summary.added > 0 || summary.removed > 0;
        const isOpen = changed && open === entry.number;
        return (
          <Fragment key={entry.number}>
            <Row
              title={`Version ${entry.number}`}
              sub={formatListDate(entry.created_at)}
              accessibilityLabel={
                changed
                  ? `Version ${entry.number}, ${formatListDate(entry.created_at)}: ${summary.added} added, ${summary.removed} removed`
                  : `Version ${entry.number}, ${formatListDate(entry.created_at)}: ${entry.card_count} cards`
              }
              onPress={changed ? () => setChosen(isOpen ? null : entry.number) : undefined}
              trailing={
                changed ? (
                  <View style={styles.trail}>
                    <Text variant="label" color="signalGain" tabular>
                      +{summary.added}
                    </Text>
                    <Text variant="label" color="signalLoss" tabular>
                      −{summary.removed}
                    </Text>
                    <View style={isOpen && styles.turned}>
                      <Icon name="chevron" size={16} color={colors.textTertiary} />
                    </View>
                  </View>
                ) : (
                  <Text variant="bodyS" color="textSecondary" tabular>
                    {entry.card_count} cards
                  </Text>
                )
              }
            />
            {isOpen ? (
              <View style={styles.changes}>
                {entry.added.map((change) => (
                  <ChangeLine key={`a-${change.board}-${change.name}`} change={change} added />
                ))}
                {entry.removed.map((change) => (
                  <ChangeLine key={`r-${change.board}-${change.name}`} change={change} added={false} />
                ))}
              </View>
            ) : null}
          </Fragment>
        );
      })}
    </Group>
  );
}

const useStyles = makeStyles(({ space, type }) => ({
  first: { marginTop: space[5] },
  trail: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  turned: { transform: [{ rotate: '180deg' }] },
  changes: { gap: space[1], paddingHorizontal: space[4], paddingBottom: 14 },
  change: { flexDirection: 'row', alignItems: 'baseline', gap: space[2] },
  changeCount: { width: 30, textAlign: 'right', fontFamily: type.title.fontFamily },
  changeName: { flexShrink: 1 },
}));
