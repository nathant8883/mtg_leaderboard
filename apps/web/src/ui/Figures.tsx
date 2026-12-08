import type { CSSProperties, HTMLAttributes, KeyboardEvent, ReactNode } from 'react';

import { Icon, type IconName } from './Icon';
import { cx } from './internal/cx';

export interface Figure {
  /** The number, or a short value such as "1h 26m" or "6–11". */
  value: ReactNode;
  /** The word under it: Games, Win rate, Record. */
  label: ReactNode;
  /** Between the value and its word: a small gauge. */
  extra?: ReactNode;
  /** Smaller, after the value on its line: a record's win rate, "(35%)". */
  after?: ReactNode;
  /** List key. Default: the position. */
  key?: string;
  /** Makes the figure a button. */
  onClick?: () => void;
}

export interface FiguresProps extends Omit<HTMLAttributes<HTMLDListElement>, 'children'> {
  /** Two, three or four figures. */
  items: readonly Figure[];
  /** Columns. Default: one per figure. */
  columns?: 2 | 3 | 4;
}

/** A row of figures in condensed numerals, each with its word under it. */
export function Figures({ items, columns, className, style, ...rest }: FiguresProps) {
  const cols = columns ?? Math.min(4, Math.max(2, items.length));
  return (
    <dl className={cx('pp-figures', className)} style={{ ...style, ['--pp-figures-cols' as string]: cols } as CSSProperties} {...rest}>
      {items.map((item, index) => (
        <div
          key={item.key ?? index}
          className={cx('pp-figures__item', item.onClick && 'pp-figures__item--tap')}
          {...(item.onClick
            ? {
                role: 'button',
                tabIndex: 0,
                onClick: item.onClick,
                onKeyDown: (event: KeyboardEvent) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    item.onClick?.();
                  }
                },
              }
            : {})}
        >
          <dt className="pp-figures__label">{item.label}</dt>
          {item.extra != null ? <dd className="pp-figures__extra">{item.extra}</dd> : null}
          <dd className="pp-figures__value">
            {item.value}
            {item.after != null ? <span className="pp-figures__after">{item.after}</span> : null}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export interface IconFigure {
  value: ReactNode;
  /** The word after the number: wins, games, knockouts. */
  word?: ReactNode;
  /** A glyph before the number. */
  icon?: IconName;
  /** The glyph in the accent colour. */
  accent?: boolean;
  key?: string;
}

export interface IconFiguresProps extends Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
  items: readonly IconFigure[];
  /** `m` is 20px numerals, `s` is 15. */
  size?: 'm' | 's';
}

/** Figures in a line, each led by an icon or followed by its word: 1032 Elo, 13 wins, 35 games. */
export function IconFigures({ items, size = 'm', className, ...rest }: IconFiguresProps) {
  return (
    <div className={cx('pp-ifig', size === 's' && 'pp-ifig--s', className)} {...rest}>
      {items.map((item, index) => (
        <span key={item.key ?? index} className={cx('pp-ifig__item', item.accent && 'pp-ifig__item--accent')}>
          {item.icon ? <Icon name={item.icon} size={size === 's' ? 16 : 18} className="pp-ifig__icon" /> : null}
          {item.value}
          {item.word != null ? <span className="pp-ifig__word">{item.word}</span> : null}
        </span>
      ))}
    </div>
  );
}
