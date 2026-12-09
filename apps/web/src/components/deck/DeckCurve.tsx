import { cardTypeCounts, manaCurve, type ManaKey } from '@podpal/core';

import { decklistApi } from '../../services/api';
import { Button, EmptyState, Group, LoadFailed, Loading, ManaPips, Row, SectionHead } from '../../ui';

import { useLoad } from '../pod-dynamics/useLoad';

interface DeckCurveProps {
  deckId: string;
  /** The list's version: the stats are asked for again when it changes. */
  version?: number;
}

const COLOUR_NAMES: Record<ManaKey, string> = {
  W: 'White',
  U: 'Blue',
  B: 'Black',
  R: 'Red',
  G: 'Green',
  M: 'Multicolour',
  C: 'Colourless',
};

// How much of the chart's height the tallest stack takes: the mock leaves air over the curve
const TALLEST = 72;

/** The deck's mana curve stacked by colour, and how many cards of each type it plays. */
export function DeckCurve({ deckId, version }: DeckCurveProps) {
  const { data: stats, loading, failed, retry } = useLoad(() => decklistApi.stats(deckId), [deckId, version], 'deck-curve', { onDevice: false });

  if (loading) return <Loading className="min-h-0 py-10" />;
  if (failed) return <LoadFailed onRetry={retry} className="mt-5" />;
  if (!stats) {
    return (
      <EmptyState title="No stats" className="mt-5">
        <Button size="s" onClick={retry}>
          Try again
        </Button>
      </EmptyState>
    );
  }

  const curve = manaCurve(stats);
  const types = cardTypeCounts(stats);
  const summary = curve.columns.map((column) => `mana value ${column.label}: ${column.total}`).join(', ');

  return (
    <>
      <SectionHead title="Mana curve" aside={`${stats.average_mana_value.toFixed(1)} average`} className="mt-[42px] mb-0" />
      <div className="stats-curve" role="img" aria-label={`Cards by ${summary}`}>
        {curve.columns.map((column) => (
          <div key={column.manaValue} className="stats-curve__col" style={{ height: curve.max > 0 ? `${(column.total / curve.max) * TALLEST}%` : 0 }}>
            {column.segments.map((segment) => (
              <i key={segment.key} className={`stats-mana-${segment.key.toLowerCase()}`} style={{ flex: segment.count }} />
            ))}
          </div>
        ))}
      </div>
      <div className="stats-curve__x" aria-hidden="true">
        {curve.columns.map((column) => (
          <span key={column.manaValue}>{column.label}</span>
        ))}
      </div>
      <div className="stats-legend">
        {curve.keys.map((key) => (
          <span key={key}>
            <i className={`stats-mana-${key.toLowerCase()}`} />
            {key === 'M' ? COLOUR_NAMES.M : <ManaPips colors={key} size={16} />}
          </span>
        ))}
      </div>

      {types.length > 0 ? (
        <div className="stats-rule">
          <Group>
            {types.map((type) => (
              <Row key={type.key} className="min-h-11" trailing={<span className="type-body tabular-nums">{type.count}</span>}>
                <span className="type-body-s">{type.title}</span>
              </Row>
            ))}
          </Group>
        </div>
      ) : null}
    </>
  );
}
