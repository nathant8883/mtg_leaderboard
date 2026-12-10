import {
  bandSegments,
  bracketLabel,
  landPassing,
  powerLandDot,
  powerLandFrame,
  powerLeft,
  powerText,
} from '@podpal/core';
import type { CSSProperties, HTMLAttributes, ReactNode } from 'react';

import { cx } from './internal/cx';

export interface BracketBandDot {
  key: string;
  /** Power, 1 to 10 */
  value: number;
  /** Drawn larger and lighter: one of the viewer's decks */
  mine?: boolean;
}

export interface BracketBandProps extends Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
  /** What stands on the band, above its five brackets: the pod's pile of art. Laid out against the band's width. */
  children?: ReactNode;
  /** The needle: a power, 1 to 10. Without one there is no needle. */
  value?: number | null;
  /** The rules bracket, lit; the ones under it are drawn apart from the ones over it. */
  lit?: number | null;
  /** Decks above the track, as dots. */
  dots?: readonly BracketBandDot[];
  /** A dotted tick under the track (where a precon sits), with its word. */
  mark?: number | null;
  markLabel?: string;
  /** `s` 22 high (the pod map) | `m` 26 high (a deck's Power tab). Default `s`. */
  size?: 's' | 'm';
  /** The landing at this moment, in ms from its start: the needle runs from 1 and the lit bracket pulses.
   *  Leave it out for the band at rest. */
  elapsed?: number;
}

/** The 1 to 10 power track cut into the five brackets, each with its even share: the rules bracket lit, the
 *  needle at the score, the pod's decks above (as dots, or whatever stands on it) and the precons' tick below. */
export function BracketBand({
  children,
  value = null,
  lit = null,
  dots,
  mark = null,
  markLabel = 'Precons',
  size = 's',
  elapsed,
  className,
  ...rest
}: BracketBandProps) {
  const hasNeedle = value != null && Number.isFinite(value);
  const frame = elapsed != null && hasNeedle ? powerLandFrame(elapsed, value) : null;
  const passing = frame && hasNeedle ? landPassing(frame, value) : null;
  const settled = !frame || frame.settled;
  const needleLeft = hasNeedle ? powerLeft(value) * (frame ? frame.run : 1) : 0;
  const words = [
    hasNeedle ? `Power ${powerText(value)}` : '',
    lit != null ? bracketLabel(lit) : '',
  ].filter(Boolean).join(', ');
  // With a needle the band says what it shows; without one the page says it in its own words
  const a11y = hasNeedle ? { role: 'img', 'aria-label': words || 'Power' } : { 'aria-hidden': true };
  const pod = dots != null || hasNeedle;

  return (
    <div className={cx('pp-band', size === 'm' && 'pp-band--m', className)} {...a11y} {...rest}>
      {pod || children != null ? (
        <div className="pp-band__on">
          {pod ? (
            <div className="pp-band__pod">
              {(dots ?? []).map((dot, index) => (
                <i
                  key={dot.key}
                  className={dot.mine ? 'pp-band__dot pp-band__dot--mine' : 'pp-band__dot'}
                  style={{ left: `${powerLeft(dot.value)}%`, opacity: elapsed != null ? powerLandDot(elapsed, index) : undefined }}
                />
              ))}
            </div>
          ) : null}
          {children}
        </div>
      ) : null}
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
        {hasNeedle && (!frame || frame.needleShown) ? <span className="pp-band__needle" style={{ left: `${needleLeft}%` }} /> : null}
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
