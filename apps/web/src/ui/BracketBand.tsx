import {
  bandSegments,
  bracketLabel,
  landPassing,
  powerLandDot,
  powerLandFrame,
  powerLeft,
  powerText,
} from '@podpal/core';
import type { CSSProperties, HTMLAttributes } from 'react';

import { cx } from './internal/cx';

export interface BracketBandDot {
  key: string;
  /** Power, 1 to 10 */
  value: number;
  /** Drawn larger and lighter: one of the viewer's decks */
  mine?: boolean;
}

export interface BracketBandProps extends Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
  /** The needle: a power, 1 to 10. Without one there is no needle. */
  value?: number | null;
  /** The rules bracket, lit; the ones under it are drawn apart from the ones over it. */
  lit?: number | null;
  /** Decks above the track. */
  dots?: readonly BracketBandDot[];
  /** A dotted tick under the track (where a precon sits), with its word. */
  mark?: number | null;
  markLabel?: string;
  /** The landing at this moment, in ms from its start: the needle runs from 1 and the lit bracket pulses.
   *  Leave it out for the band at rest. */
  elapsed?: number;
}

/** The 1 to 10 power track cut into the five brackets: the rules bracket lit, the needle at the score, the
 *  pod's decks above and the precons' tick below. */
export function BracketBand({ value = null, lit = null, dots = [], mark = null, markLabel = 'Precons', elapsed, className, ...rest }: BracketBandProps) {
  const hasNeedle = value != null && Number.isFinite(value);
  const frame = elapsed != null && hasNeedle ? powerLandFrame(elapsed, value) : null;
  const passing = frame && hasNeedle ? landPassing(frame, value) : null;
  const settled = !frame || frame.settled;
  const needleLeft = hasNeedle ? powerLeft(value) * (frame ? frame.run : 1) : 0;
  const words = [
    hasNeedle ? `Power ${powerText(value)}` : '',
    lit != null ? bracketLabel(lit) : '',
  ].filter(Boolean).join(', ');

  return (
    <div className={cx('pp-band-wrap', className)} {...rest}>
      <div className="pp-band" role="img" aria-label={words || 'Power'}>
        <div className="pp-band__pod">
          {dots.map((dot, index) => (
            <i
              key={dot.key}
              className={dot.mine ? 'pp-band__dot pp-band__dot--mine' : 'pp-band__dot'}
              style={{ left: `${powerLeft(dot.value)}%`, opacity: elapsed != null ? powerLandDot(elapsed, index) : undefined }}
            />
          ))}
        </div>
        <div className="pp-band__segs">
          {bandSegments(lit, value).map((segment) => {
            const style: CSSProperties = { flexGrow: segment.share };
            if (segment.state === 'lit' && frame && frame.pulse !== 1) style.transform = `scaleY(${frame.pulse})`;
            return (
              <i
                key={segment.bracket}
                className="pp-band__seg"
                data-state={settled ? segment.state : 'above'}
                data-passing={passing === segment.bracket ? '' : undefined}
                data-number={segment.numberAt}
                style={style}
              >
                {segment.bracket}
              </i>
            );
          })}
        </div>
        {hasNeedle && (!frame || frame.needleShown) ? <span className="pp-band__needle" style={{ left: `${needleLeft}%` }} /> : null}
        {mark != null && Number.isFinite(mark) ? (
          <span className="pp-band__mark" style={{ left: `${powerLeft(mark)}%` }}>
            <small>{markLabel}</small>
          </span>
        ) : null}
      </div>
      <div className="pp-band__x" aria-hidden="true">
        <span>1</span>
        <span>10</span>
      </div>
    </div>
  );
}
