import { bracketScale } from '@podpal/core';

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
