import { bandSegments, bracketLabel, landPassing, powerLandFrame, powerLeft, powerText } from '@podpal/core';
import type { CSSProperties, HTMLAttributes, ReactNode } from 'react';

import { cx } from './internal/cx';

export interface BracketBandProps extends Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
  /** What stands on the band, above its five brackets: the pod's pile of art. Laid out against the band's width. */
  children?: ReactNode;
  /** The bracket lit, in the accent. */
  lit?: number | null;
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
}

/** The 1 to 10 power track cut into the five brackets, each with its even share: one bracket lit, a caret at a
 *  score above it (or whatever stands on it) and the precons' tick below. */
export function BracketBand({
  children,
  lit = null,
  caret = null,
  mark = null,
  markLabel = 'Precons',
  size = 's',
  elapsed,
  className,
  ...rest
}: BracketBandProps) {
  const hasCaret = caret != null && Number.isFinite(caret);
  const frame = elapsed != null && hasCaret ? powerLandFrame(elapsed, caret) : null;
  const passing = frame && hasCaret ? landPassing(frame, caret) : null;
  const settled = !frame || frame.settled;
  const caretLeft = hasCaret ? powerLeft(caret) * (frame ? frame.run : 1) : 0;
  const words = [hasCaret ? `Power ${powerText(caret)}` : '', lit != null ? bracketLabel(lit) : ''].filter(Boolean).join(', ');
  // With a caret the band says what it shows; without one the page says it in its own words
  const a11y = hasCaret ? { role: 'img', 'aria-label': words || 'Power' } : { 'aria-hidden': true };

  return (
    <div className={cx('pp-band', size === 'm' && 'pp-band--m', hasCaret && 'pp-band--caret', className)} {...a11y} {...rest}>
      {children != null ? <div className="pp-band__on">{children}</div> : null}
      <div className="pp-band__segs">
        {bandSegments(lit).map((segment) => {
          const style: CSSProperties = { flexGrow: segment.share };
          if (segment.state === 'lit' && frame && frame.pulse !== 1) style.transform = `scaleY(${frame.pulse})`;
          return (
            <i
              key={segment.bracket}
              className="pp-band__seg"
              data-lit={settled && segment.state === 'lit' ? '' : undefined}
              data-passing={passing === segment.bracket ? '' : undefined}
              style={style}
            >
              {segment.bracket}
            </i>
          );
        })}
        {hasCaret && (!frame || frame.caretShown) ? <span className="pp-band__caret" style={{ left: `${caretLeft}%` }} /> : null}
      </div>
      <div className="pp-band__x">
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
