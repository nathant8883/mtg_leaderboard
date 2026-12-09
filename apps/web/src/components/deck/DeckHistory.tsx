import { boardTitle, versionSummary, type DecklistChange } from '@podpal/core';
import { Fragment, useState } from 'react';

import { decklistApi } from '../../services/api';
import { Button, EmptyState, Group, Icon, LoadFailed, Loading, Row } from '../../ui';

import { useLoad } from '../pod-dynamics/useLoad';
import { formatListDate } from './dates';

interface DeckHistoryProps {
  deckId: string;
  /** The list's version: the history is asked for again when it changes. */
  version?: number;
}

function ChangeLine({ change, added }: { change: DecklistChange; added: boolean }) {
  return (
    <div className="stats-change">
      <span className={`stats-change__n ${added ? 'stats-change__n--gain' : 'stats-change__n--loss'}`}>
        {added ? '+' : '−'}
        {change.quantity}
      </span>
      <span className="min-w-0">{change.name}</span>
      {change.board !== 'mainboard' ? <span className="stats-change__board">{boardTitle(change.board)}</span> : null}
    </div>
  );
}

/** The list's versions, newest first, each opening to what it added and removed. */
export function DeckHistory({ deckId, version }: DeckHistoryProps) {
  const { data: versions, loading, failed, retry } = useLoad(() => decklistApi.versions(deckId), [deckId, version], 'deck-history', { onDevice: false });
  // Undefined until a version is chosen: the newest starts open
  const [chosen, setChosen] = useState<number | null | undefined>(undefined);

  if (loading) return <Loading className="min-h-0 py-10" />;
  if (failed || !versions) return <LoadFailed onRetry={retry} className="mt-5" />;
  if (versions.length === 0) {
    return (
      <EmptyState title="No history" className="mt-5">
        <Button size="s" onClick={retry}>
          Try again
        </Button>
      </EmptyState>
    );
  }

  const open = chosen === undefined ? versions[0].number : chosen;

  return (
    <Group className="mt-5">
      {versions.map((entry) => {
        const summary = versionSummary(entry);
        const changed = summary.added > 0 || summary.removed > 0;
        const isOpen = changed && open === entry.number;
        return (
          <Fragment key={entry.number}>
            <Row
              title={`Version ${entry.number}`}
              sub={formatListDate(entry.created_at)}
              aria-expanded={changed ? isOpen : undefined}
              onClick={changed ? () => setChosen(isOpen ? null : entry.number) : undefined}
              trailing={
                changed ? (
                  <span className="flex flex-none items-center gap-2 type-label tabular-nums">
                    <span className="text-signal-gain">
                      +{summary.added}
                      <span className="sr-only"> added</span>
                    </span>
                    <span className="text-signal-loss">
                      −{summary.removed}
                      <span className="sr-only"> removed</span>
                    </span>
                    <Icon name="chevron" size={16} className={`text-text-tertiary ${isOpen ? 'rotate-180' : ''}`} />
                  </span>
                ) : (
                  <span className="flex-none type-body-s text-text-secondary tabular-nums">{entry.card_count} cards</span>
                )
              }
            />
            {isOpen ? (
              <div className="stats-changes">
                {entry.added.map((change) => (
                  <ChangeLine key={`a-${change.board}-${change.name}`} change={change} added />
                ))}
                {entry.removed.map((change) => (
                  <ChangeLine key={`r-${change.board}-${change.name}`} change={change} added={false} />
                ))}
              </div>
            ) : null}
          </Fragment>
        );
      })}
    </Group>
  );
}
