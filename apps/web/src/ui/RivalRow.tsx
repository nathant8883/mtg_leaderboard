import type { HTMLAttributes } from 'react';

import { Avatar } from './Avatar';
import { WinLossBar } from './Bars';
import type { PressTarget } from './internal/Pressable';
import { Row } from './Rows';

export interface RivalRowProps extends PressTarget, Omit<HTMLAttributes<HTMLElement>, 'onClick' | 'title'> {
  /** The other player. */
  name: string;
  /** Their photo; initials stand in without one. */
  src?: string | null;
  /** Your wins in the games you played together. */
  mine: number;
  /** Their wins in those games. */
  theirs: number;
  /** Games you played together. */
  games: number;
}

/**
 * You against one other player, as a row of a `Group`: their face and name, a bar of your wins
 * (accent) against theirs, the record and the games together. You are the same on every row, so
 * only they are drawn.
 */
export function RivalRow({ name, src, mine, theirs, games, ...rest }: RivalRowProps) {
  return (
    <Row
      leading={<Avatar name={name} src={src} />}
      trailing={
        <span className="pp-rival__record">
          <b>
            {mine}–{theirs}
          </b>
          <small>{games === 1 ? '1 game' : `${games} games`}</small>
        </span>
      }
      aria-label={`${name}: you ${mine}, ${name} ${theirs}, ${games === 1 ? '1 game' : `${games} games`}`}
      {...rest}
    >
      <span className="pp-rival__name">{name}</span>
      <WinLossBar wins={mine} losses={theirs} className="mt-2" />
    </Row>
  );
}
