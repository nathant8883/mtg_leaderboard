import { powerFill, powerText } from '@podpal/core';

/** A word, a bar filled to the value on 1 to 10, and the value; "–" and an empty bar with none. */
export function PowerMeter({ label, value }: { label: string; value: number | null }) {
  return (
    <div className="stats-power-meter" data-none={value == null ? '' : undefined}>
      <span>{label}</span>
      <span className="stats-power-meter__bar" aria-hidden="true">
        <i style={{ width: `${powerFill(value)}%` }} />
      </span>
      <b>{powerText(value)}</b>
    </div>
  );
}
