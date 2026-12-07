import type { HTMLAttributes } from 'react';

import { Avatar } from './Avatar';
import { cx } from './internal/cx';
import { Pressable, type PressTarget } from './internal/Pressable';

function count(value: number | null | undefined): number {
  return value != null && Number.isFinite(value) && value > 0 ? value : 0;
}

export interface WinLossBarProps extends Omit<HTMLAttributes<HTMLSpanElement>, 'children'> {
  wins: number;
  losses: number;
}

/** A record as a bar: wins in the accent, losses in grey. */
export function WinLossBar({ wins, losses, className, ...rest }: WinLossBarProps) {
  const w = count(wins);
  const l = count(losses);
  return (
    <span className={cx('pp-wl', className)} role="img" aria-label={`${w} wins, ${l} losses`} {...rest}>
      {w > 0 ? <i className="pp-wl__w" style={{ flex: w }} /> : null}
      {l > 0 || w === 0 ? <i className="pp-wl__l" style={{ flex: l || 1 }} /> : null}
    </span>
  );
}

export interface HeadToHeadSide {
  name: string;
  src?: string | null;
  me?: boolean;
  wins: number;
}

export interface HeadToHeadBarProps extends Omit<HTMLAttributes<HTMLSpanElement>, 'children'> {
  /** Wins of the side on the left. */
  left: number;
  /** Wins of the side on the right. */
  right: number;
  /** The word after each number. Default "wins". */
  word?: string;
  /** The word after a 1. Default "win" with the default word; otherwise `word` itself. */
  singular?: string;
}

/** Two records against each other: a split bar with each side's wins under its end. The leader is in the accent. */
export function HeadToHeadBar({ left, right, word = 'wins', singular, className, ...rest }: HeadToHeadBarProps) {
  const a = count(left);
  const b = count(right);
  const one = singular ?? (word === 'wins' ? 'win' : word);
  return (
    <span className={cx('pp-h2h__body', className)} {...rest}>
      <span className="pp-h2h__bar" aria-hidden="true">
        {a + b === 0 ? (
          <i className="pp-h2h__none" style={{ flex: 1 }} />
        ) : (
          <>
            {a > 0 ? <i className={cx(a > b && 'pp-h2h__lead')} style={{ flex: a }} /> : null}
            {b > 0 ? <i className={cx(b > a && 'pp-h2h__lead')} style={{ flex: b }} /> : null}
          </>
        )}
      </span>
      <span className="pp-h2h__nums">
        <span>
          {a}
          <span className="pp-h2h__word">{a === 1 ? one : word}</span>
        </span>
        <span>
          {b}
          <span className="pp-h2h__word">{b === 1 ? one : word}</span>
        </span>
      </span>
    </span>
  );
}

export interface HeadToHeadProps extends PressTarget, Omit<HTMLAttributes<HTMLElement>, 'onClick' | 'children'> {
  left: HeadToHeadSide;
  right: HeadToHeadSide;
  /** The word after each number. Default "wins". */
  word?: string;
  /** The word after a 1. Default "win" with the default word; otherwise `word` itself. */
  singular?: string;
}

/** A head-to-head panel: one player at each end, the split bar and their wins between them. */
export function HeadToHead({ left, right, word, singular, className, ...rest }: HeadToHeadProps) {
  return (
    <Pressable className={cx('pp-h2h', className)} {...rest}>
      <Avatar name={left.name} src={left.src} me={left.me} />
      <HeadToHeadBar left={left.wins} right={right.wins} word={word} singular={singular} />
      <Avatar name={right.name} src={right.src} me={right.me} />
    </Pressable>
  );
}

export interface SparklineProps {
  /** The series, oldest first: a player's Elo after each game. */
  values: readonly number[];
  /** In px. Default 72. */
  width?: number;
  /** In px. Default 16. */
  height?: number;
  /** The line's colour. Default: gain when the series ends above where it began, otherwise neutral. */
  tone?: 'gain' | 'loss' | 'neutral';
  /** Names the line for screen readers. Without it the line is decorative. */
  label?: string;
  className?: string;
}

const SPARK_STROKE = 1.6;

/** A small line of a figure over time, for the end of a standings row. */
export function Sparkline({ values, width = 72, height = 16, tone, label, className }: SparklineProps) {
  const series = values.filter((value) => Number.isFinite(value));
  const first = series[0] ?? 0;
  const last = series[series.length - 1] ?? 0;
  const resolved = tone ?? (last > first ? 'gain' : 'neutral');

  const min = Math.min(...series);
  const max = Math.max(...series);
  const inset = SPARK_STROKE;
  const span = height - inset * 2;
  const points = series.map((value, index) => {
    const x = series.length === 1 ? width / 2 : (index / (series.length - 1)) * width;
    const y = max === min ? height / 2 : inset + (1 - (value - min) / (max - min)) * span;
    return `${Math.round(x * 10) / 10},${Math.round(y * 10) / 10}`;
  });
  // One reading is a level line, not a dot
  if (series.length === 1) points.splice(0, 1, `0,${height / 2}`, `${width},${height / 2}`);

  return (
    <svg
      className={cx('pp-spark', resolved !== 'neutral' && `pp-spark--${resolved}`, className)}
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {series.length > 0 ? <polyline fill="none" stroke="currentColor" strokeWidth={SPARK_STROKE} strokeLinejoin="round" points={points.join(' ')} /> : null}
    </svg>
  );
}
