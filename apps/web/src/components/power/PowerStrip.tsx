import { stripDots, type PowerDot } from '@podpal/core';

interface PowerStripProps {
  dots: readonly PowerDot[];
  /** The deck the strip is drawn for: its dot is the large one. */
  deckId?: string | null;
  viewerId: string | null;
  /** The rankings' strip, where the viewer's decks are in the accent. */
  rank?: boolean;
}

/** Every ranked deck as a dot on a 1 to 10 line. */
export function PowerStrip({ dots, deckId = null, viewerId, rank = false }: PowerStripProps) {
  return (
    <div aria-hidden="true">
      <div className={rank ? 'stats-power-strip stats-power-strip--rank' : 'stats-power-strip'}>
        {stripDots(dots, deckId, viewerId).map((dot, index) => (
          <i key={index} data-kind={dot.kind} style={{ left: `${dot.left}%` }} />
        ))}
      </div>
      <div className="stats-power-axis">
        <span>1</span>
        <span>5</span>
        <span>10</span>
      </div>
    </div>
  );
}
