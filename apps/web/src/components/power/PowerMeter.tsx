import { powerFill, powerText } from '@podpal/core';

/** A word, a bar filled to the value on 1 to 10, and the value; "–" and an empty bar with none.
 *  With `onClick` the whole meter is a button. */
export function PowerMeter({ label, value, onClick }: { label: string; value: number | null; onClick?: () => void }) {
  const parts = (
    <>
      <span>{label}</span>
      <span className="stats-power-meter__bar" aria-hidden="true">
        <i style={{ width: `${powerFill(value)}%` }} />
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
