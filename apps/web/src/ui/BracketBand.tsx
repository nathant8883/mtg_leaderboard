import { POWER_BANDS, stripLeft } from '@podpal/core';
import type { ReactNode } from 'react';

import { cx } from './internal/cx';

export interface BracketBandProps {
  /** What stands on the band, above its five brackets: the pod's pile of art, the pod's dots. Laid out against the band's width. */
  children?: ReactNode;
  /** The bracket drawn in the accent: the one the rules give a list. */
  lit?: number | null;
  /** A dotted tick under the band at this power, with `markLabel` beside it. */
  mark?: number | null;
  /** The tick's word. Default "Precons". */
  markLabel?: string;
  /** `s` 22 high (the pod map) | `m` 26 high (a deck's Power tab). Default `s`. */
  size?: 's' | 'm';
  className?: string;
}

/** The power scale, 1 to 10, cut into the five brackets, each with its even share; what sits on it goes in `children`. */
export function BracketBand({ children, lit = null, mark = null, markLabel = 'Precons', size = 's', className }: BracketBandProps) {
  return (
    <div className={cx('pp-band', size === 'm' && 'pp-band--m', className)} aria-hidden="true">
      {children != null ? <div className="pp-band__on">{children}</div> : null}
      <div className="pp-band__segs">
        {POWER_BANDS.map((band) => (
          <i key={band.bracket} className={band.bracket === lit ? 'pp-band__seg--lit' : undefined} style={{ flexGrow: band.to - band.from }}>
            {band.bracket}
          </i>
        ))}
      </div>
      <div className="pp-band__x">
        <span>1</span>
        {mark != null ? (
          <b className="pp-band__mark" style={{ left: `${stripLeft(mark)}%` }}>
            <small>{markLabel}</small>
          </b>
        ) : null}
        <span>10</span>
      </div>
    </div>
  );
}
