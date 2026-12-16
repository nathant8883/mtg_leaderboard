import { bandSegments, bracketLabel, landPassing, powerLandFrame, powerLeft, powerText } from '@podpal/core';
import type { CSSProperties, HTMLAttributes, ReactNode } from 'react';

import { cx } from './internal/cx';

export interface BracketBandProps extends Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
  /** What stands on the band, above its five brackets: the pod's dot chart. Laid out against the band's width. */
  children?: ReactNode;
  /** The bracket lit, in the accent. */
  lit?: number | null;
  /** The lit bracket red (`under`) or blue (`over`) in place of the accent: a deck's power under or over its list's
   *  rules bracket, as Power's sash */
  litTone?: 'under' | 'over' | null;
  /** A small caret above the band at a power, 1 to 10: a deck's score. */
  caret?: number | null;
  /** A dotted tick under the track (where a precon sits), with its word. */
  mark?: number | null;
  markLabel?: string;
  /** `s` 22 high (the pod map) | `m` 26 high (a deck's Power tab). Default `s`. */
  size?: 's' | 'm';
  /** The landing at this moment, in ms from its start: the caret runs from 1 and the lit bracket pulses.
   *  Leave it out for the band at rest. */
  elapsed?: number;
  /** A bracket chosen on the band (a filter): drawn lit, the others plain. */
  selected?: number | null;
  /** Makes each bracket a button: a tap gives its number. */
  onPressBracket?: (bracket: number) => void;
}

/** The 1 to 10 power track cut into the five brackets, each with its even share: one bracket lit, a caret at a
 *  score above it (or whatever stands on it) and the precons' tick below. */
export function BracketBand({
  children,
  lit = null,
  litTone = null,
  caret = null,
  mark = null,
  markLabel = 'Precons',
  size = 's',
  elapsed,
  selected = null,
  onPressBracket,
  className,
  ...rest
}: BracketBandProps) {
  const hasCaret = caret != null && Number.isFinite(caret);
  const frame = elapsed != null && hasCaret ? powerLandFrame(elapsed, caret) : null;
  const passing = frame && hasCaret ? landPassing(frame, caret) : null;
  const settled = !frame || frame.settled;
  const caretLeft = hasCaret ? powerLeft(caret) * (frame ? frame.run : 1) : 0;
  const words = [hasCaret ? `Power ${powerText(caret)}` : '', lit != null ? bracketLabel(lit) : ''].filter(Boolean).join(', ');
  // With a caret the band says what it shows; with brackets to press, those are read; otherwise the page says it in its own words
  const a11y = hasCaret ? { role: 'img', 'aria-label': words || 'Power' } : onPressBracket ? {} : { 'aria-hidden': true };

  return (
    <div className={cx('pp-band', size === 'm' && 'pp-band--m', hasCaret && 'pp-band--caret', className)} {...a11y} {...rest}>
      {children != null ? <div className="pp-band__on">{children}</div> : null}
      <div className="pp-band__segs">
        {bandSegments(lit).map((segment) => {
          const style: CSSProperties = { flexGrow: segment.share };
          if (segment.state === 'lit' && frame && frame.pulse !== 1) style.transform = `scaleY(${frame.pulse})`;
          const chosen = selected != null && segment.bracket === selected;
          const look = {
            className: 'pp-band__seg',
            'data-lit': settled && segment.state === 'lit' ? '' : undefined,
            'data-tone': segment.state === 'lit' && litTone ? litTone : undefined,
            'data-passing': passing === segment.bracket ? '' : undefined,
            'data-selected': chosen ? '' : undefined,
            style,
          };
          return onPressBracket ? (
            <button
              key={segment.bracket}
              type="button"
              {...look}
              aria-label={`Bracket ${segment.bracket}`}
              aria-pressed={chosen}
              onClick={() => onPressBracket(segment.bracket)}
            >
              {segment.bracket}
            </button>
          ) : (
            <i key={segment.bracket} {...look}>
              {segment.bracket}
            </i>
          );
        })}
        {hasCaret && (!frame || frame.caretShown) ? <span className="pp-band__caret" style={{ left: `${caretLeft}%` }} /> : null}
      </div>
      <div className="pp-band__x" aria-hidden={onPressBracket ? true : undefined}>
        <span>1</span>
        {mark != null && Number.isFinite(mark) ? (
          <b className="pp-band__mark" style={{ left: `${powerLeft(mark)}%` }}>
            <small>{markLabel}</small>
          </b>
        ) : null}
        <span>10</span>
      </div>
    </div>
  );
}
