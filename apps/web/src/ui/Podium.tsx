import type { HTMLAttributes, ReactNode } from 'react';

import { Avatar } from './Avatar';
import { Icon } from './Icon';
import { cx } from './internal/cx';
import { Pressable, type PressTarget } from './internal/Pressable';
import { EloDelta, Group } from './Rows';

export interface PodiumPlace extends Pick<PressTarget, 'to' | 'href' | 'onClick'> {
  name: string;
  /** Their photo. Initials without one. */
  src?: string | null;
  /** The figure on the plinth: Elo. */
  value: number | string;
  /** The change under the figure. */
  delta?: number | null;
}

export interface PodiumProps extends Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
  /** First, second and third, in that order. A missing place leaves its step empty. */
  places: readonly [PodiumPlace?, PodiumPlace?, PodiumPlace?] | readonly PodiumPlace[];
  /** The rest of the standings: `Row`s, attached under the plinths. */
  children?: ReactNode;
}

const STEPS = [
  { at: 1, step: 'second', ring: 'rare' },
  { at: 0, step: 'first', ring: 'mythic' },
  { at: 2, step: 'third', ring: 'uncommon' },
] as const;

/** The top three on plinths: ringed avatars in the rarity colours, a crown on first, Elo and its change. */
export function Podium({ places, className, children, ...rest }: PodiumProps) {
  return (
    <div className={className} {...rest}>
      <div className="pp-podium">
        {STEPS.map(({ at, step, ring }) => {
          const place = places[at];
          if (!place) return <span key={step} />;
          return (
            <Pressable key={step} to={place.to} href={place.href} onClick={place.onClick} className={cx('pp-podium__step', `pp-podium__step--${step}`)}>
              {at === 0 ? <Icon name="crown" size={22} className="pp-podium__crown" /> : null}
              <Avatar name={place.name} src={place.src} ring={ring} decorative />
              <span className="pp-podium__plinth">
                <span className="pp-podium__name">{place.name}</span>
                <span className="pp-elo">{typeof place.value === 'number' ? Math.round(place.value) : place.value}</span>
                <EloDelta value={place.delta} />
              </span>
            </Pressable>
          );
        })}
      </div>
      {children ? <Group attached>{children}</Group> : null}
    </div>
  );
}
