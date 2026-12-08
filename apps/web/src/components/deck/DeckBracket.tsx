import {
  DECKLIST_SOURCE_NAMES,
  bracketLabel,
  bracketName,
  bracketScale,
  bracketSources,
  type DeckBracket as Bracket,
} from '@podpal/core';

import { Icon, Section } from '../../ui';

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

interface BracketGaugeProps {
  bracket: Bracket;
  /** The list on its own site. */
  sourceUrl?: string | null;
}

/** Bracket on the Power tab: its name, where the deck sits on the 1 to 5 scale, and the list site's own. */
export function BracketGauge({ bracket, sourceUrl }: BracketGaugeProps) {
  const scale = bracketScale(bracket.bracket);
  const sources = bracketSources(bracket, DECKLIST_SOURCE_NAMES[bracket.source] || bracket.source);

  return (
    <Section title="Bracket" aside={bracketName(bracket.bracket)}>
      <div role="img" aria-label={bracketLabel(bracket.bracket) || 'Bracket'}>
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
    </Section>
  );
}
