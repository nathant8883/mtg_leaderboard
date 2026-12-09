import { powerFill, powerText } from '@podpal/core';

interface PowerMeterProps {
  label: string;
  value: number | null;
  /** A line across the bar at this value: where a recent precon sits. */
  mark?: number | null;
  /** The word over the line. */
  markLabel?: string;
  onClick?: () => void;
}

/** A word, a bar filled to the value on 1 to 10, and the value; "–" and an empty bar with none.
 *  With `onClick` the whole meter is a button. */
export function PowerMeter({ label, value, mark = null, markLabel, onClick }: PowerMeterProps) {
  const parts = (
    <>
      <span>{label}</span>
      <span className="stats-power-meter__track" aria-hidden="true">
        <span className="stats-power-meter__bar">
          <i style={{ width: `${powerFill(value)}%` }} />
        </span>
        {mark != null ? (
          <span className="stats-power-meter__mark" style={{ left: `${powerFill(mark)}%` }}>
            {markLabel ? <small>{markLabel}</small> : null}
          </span>
        ) : null}
      </span>
      <b>{powerText(value)}</b>
    </>
  );
  return onClick ? (
    <button type="button" className="stats-power-meter stats-power-tap" data-none={value == null ? '' : undefined} onClick={onClick}>
      {parts}
    </button>
  ) : (
    <div className="stats-power-meter" data-none={value == null ? '' : undefined}>
      {parts}
    </div>
  );
}
