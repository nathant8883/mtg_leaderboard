import { POWER_AXIS, stripDots, stripLeft, type PowerDot, type StripAxis } from '@podpal/core';

interface PowerStripProps {
  dots: readonly PowerDot[];
  /** The deck the strip is drawn for: its dot is the large one. */
  deckId?: string | null;
  viewerId: string | null;
  /** The rankings' strip, where the viewer's decks are in the accent. */
  rank?: boolean;
  /** Default: power, 1 to 10. */
  axis?: StripAxis;
  /** A tick at this value: where a recent precon sits. */
  mark?: number | null;
}

/** Every ranked deck as a dot on a line: power 1 to 10, or the given scale. */
export function PowerStrip({ dots, deckId = null, viewerId, rank = false, axis = POWER_AXIS, mark = null }: PowerStripProps) {
  return (
    <div aria-hidden="true">
      <div className={rank ? 'stats-power-strip stats-power-strip--rank' : 'stats-power-strip'}>
        {mark != null ? <b style={{ left: `${stripLeft(mark, axis)}%` }} /> : null}
        {stripDots(dots, deckId, viewerId, axis).map((dot, index) => (
          <i key={index} data-kind={dot.kind} style={{ left: `${dot.left}%` }} />
        ))}
      </div>
      <div className="stats-power-axis">
        {axis.labels.map((label, index) => (
          <span key={index}>{label}</span>
        ))}
      </div>
    </div>
  );
}
