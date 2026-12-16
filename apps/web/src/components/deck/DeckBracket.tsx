import { bracketScale, type RankLean } from '@podpal/core';

/** The small gauge under the Bracket figure at the head of the page; its bracket red when the deck's power plays
 *  under its list's rules bracket, blue when over, as Power's sash. */
export function BracketTicks({ bracket, lean = null }: { bracket: number; lean?: RankLean }) {
  return (
    <span className="stats-bk" data-lean={lean ?? undefined} aria-hidden="true">
      {bracketScale(bracket).map((step) => (
        <i key={step.bracket} data-step={step.step} />
      ))}
    </span>
  );
}
