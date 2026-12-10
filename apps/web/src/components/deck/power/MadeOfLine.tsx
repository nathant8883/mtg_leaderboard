import { powerLandMade, powerText, type MadeOf, type MadeOfPin } from '@podpal/core';
import type { CSSProperties } from 'react';

import { useLandingTime, type LandingClock } from './landing';

interface MadeOfLineProps {
  made: MadeOf;
  clock: LandingClock;
  onExplain: (key: MadeOfPin['key']) => void;
}

/** The list and the pilot as pins on the 1 to 10 line, the power between them, then each one's share. */
export function MadeOfLine({ made, clock, onExplain }: MadeOfLineProps) {
  const t = useLandingTime(clock);
  // Each piece in the order it fades in: the span, the labels, the pins, the shares
  let piece = 0;
  const fade = (): CSSProperties | undefined => {
    const i = piece++;
    return t != null ? { opacity: powerLandMade(t, i) } : undefined;
  };
  const labelStyle = (pin: MadeOfPin): CSSProperties =>
    pin.left == null ? (pin.side === 'left' ? { left: 0 } : { right: 0 }) : { left: `${pin.left}%` };

  const span = made.span ? <span className="stats-power-made__span" style={{ left: `${made.span.left}%`, width: `${made.span.width}%`, ...fade() }} /> : null;
  const labels = made.pins.map((pin) => (
    <button
      key={pin.key}
      type="button"
      className="stats-power-tap stats-power-made__label"
      data-anchor={pin.left == null ? (pin.side === 'left' ? 'start' : 'end') : pin.anchor}
      data-none={pin.value == null ? '' : undefined}
      style={{ ...labelStyle(pin), ...fade() }}
      onClick={() => onExplain(pin.key)}
    >
      {pin.label}
      <b>{powerText(pin.value)}</b>
    </button>
  ));
  const pins = made.pins
    .filter((pin) => pin.left != null)
    .map((pin) => <i key={pin.key} className="stats-power-made__pin" data-pin={pin.key} style={{ left: `${pin.left}%`, ...fade() }} />);
  const power = <i className="stats-power-made__pin" data-pin="power" style={{ left: `${made.left}%`, ...fade() }} />;
  const shares = made.shares.map((share) => (
    <div key={share.key} className="stats-power-share__part" data-share={share.key} style={{ flexGrow: share.percent, ...fade() }}>
      <span>{share.label}</span>
      <b>{share.percent}%</b>
    </div>
  ));

  return (
    <>
      <div className="stats-power-made">
        <span className="stats-power-made__axis" />
        {span}
        {labels}
        {pins}
        {power}
        <span className="stats-power-made__x" aria-hidden="true">
          1
        </span>
        <span className="stats-power-made__x stats-power-made__x--end" aria-hidden="true">
          10
        </span>
      </div>
      <div className="stats-power-share">{shares}</div>
    </>
  );
}
