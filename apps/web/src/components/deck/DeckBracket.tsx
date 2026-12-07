import {
  DECKLIST_SOURCE_NAMES,
  bracketLabel,
  bracketReasonRows,
  bracketScale,
  bracketSources,
  cardFinder,
  type BracketCardKey,
  type DeckBracket as Bracket,
  type DecklistCard,
} from '@podpal/core';
import type { ReactNode } from 'react';

import { Gem, Icon } from '../../ui';
import { CardGrid } from './CardGrid';

interface DeckBracketProps {
  bracket: Bracket;
  /** The list's cards, for their pictures. Missing when the list is hidden from this player. */
  cards?: readonly DecklistCard[] | null;
  /** The list on its own site. */
  sourceUrl?: string | null;
}

const REASON_MARKS: Record<BracketCardKey, ReactNode> = {
  game_changers: <Gem rarity="mythic" />,
  combos: <Icon name="bolt" size={16} />,
  mass_land_denial: <Icon name="skull" size={16} />,
  extra_turns: <Icon name="undo" size={16} />,
  tutors: <Icon name="search" size={16} />,
};

/** The small gauge under the Bracket figure at the head of the page. */
export function BracketTicks({ bracket }: { bracket: number }) {
  return (
    <span className="stats-bk" aria-hidden="true">
      {bracketScale(bracket).map((step) => (
        <i key={step.bracket} data-step={step.step} />
      ))}
    </span>
  );
}

/** Where the deck sits on the 1 to 5 scale, and each thing that put it there with its cards. */
export function DeckBracket({ bracket, cards, sourceUrl }: DeckBracketProps) {
  const scale = bracketScale(bracket.bracket);
  const sources = bracketSources(bracket, DECKLIST_SOURCE_NAMES[bracket.source] || bracket.source);
  const rows = bracketReasonRows(bracket);
  const find = cardFinder(cards);

  return (
    <>
      <div className="mt-5" role="img" aria-label={bracketLabel(bracket.bracket) || 'Bracket'}>
        <div className="stats-gauge__bar">
          {scale.map((step) => (
            <i key={step.bracket} data-step={step.step} />
          ))}
        </div>
        <div className="stats-gauge__nums" aria-hidden="true">
          {scale.map((step) => (
            <span key={step.bracket} data-step={step.step}>
              {step.bracket}
            </span>
          ))}
        </div>
      </div>

      {sources.length > 0 ? (
        <div className="stats-gauge__sources">
          {sources.map((source) => {
            const words = (
              <>
                <Icon name="link" size={14} />
                <span>{source.label}</span>
                <span className="sr-only">bracket</span>
                <b>{source.bracket}</b>
              </>
            );
            return sourceUrl ? (
              <a key={source.key} href={sourceUrl} target="_blank" rel="noreferrer">
                {words}
              </a>
            ) : (
              <span key={source.key}>{words}</span>
            );
          })}
        </div>
      ) : null}

      {rows.map((row) => (
        <section key={row.key}>
          <h3 className="stats-grp">
            {REASON_MARKS[row.key]}
            {row.title}
            <b>{row.count}</b>
          </h3>
          {row.groups.map((names, group) => (
            <CardGrid key={group} marks={false} cards={names.map((name, index) => ({ key: `${group}-${index}-${name}`, name, card: find(name) }))} />
          ))}
        </section>
      ))}
    </>
  );
}
