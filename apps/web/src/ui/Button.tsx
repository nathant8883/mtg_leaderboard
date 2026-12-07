import type { HTMLAttributes, ReactNode, Ref } from 'react';

import { Icon, type IconName } from './Icon';
import { cx } from './internal/cx';
import { Pressable, type PressTarget } from './internal/Pressable';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'm' | 's';

export interface ButtonProps extends PressTarget, Omit<HTMLAttributes<HTMLElement>, 'onClick'> {
  variant?: ButtonVariant;
  /** `m` is 52 high, `s` is 36. */
  size?: ButtonSize;
  /** Fills the width of its container. */
  block?: boolean;
  /** Icon before the words. */
  icon?: IconName;
  /** Icon after the words. */
  iconAfter?: IconName;
  /** Size of the icons in px. Default 18, or 16 at size `s`. */
  iconSize?: number;
  type?: 'button' | 'submit' | 'reset';
  name?: string;
  value?: string;
  form?: string;
  ref?: Ref<HTMLElement>;
  children?: ReactNode;
}

/** The app's button. A link when it has `to` or `href`. */
export function Button({ variant = 'primary', size = 'm', block, icon, iconAfter, iconSize: iconSizeProp, className, children, ...rest }: ButtonProps) {
  const iconSize = iconSizeProp ?? (size === 's' ? 16 : 18);
  return (
    <Pressable
      as="button"
      className={cx('pp-btn', `pp-btn--${variant}`, size === 's' && 'pp-btn--s', block && 'pp-btn--block', className)}
      {...rest}
    >
      {icon ? <Icon name={icon} size={iconSize} /> : null}
      {children}
      {iconAfter ? <Icon name={iconAfter} size={iconSize} /> : null}
    </Pressable>
  );
}

export type IconButtonVariant = 'raised' | 'plain' | 'scrim';

export interface IconButtonProps extends PressTarget, Omit<HTMLAttributes<HTMLElement>, 'onClick' | 'children'> {
  icon: IconName;
  /** What the button does: its name for screen readers. */
  label: string;
  /** `raised` on a page, `plain` with no fill, `scrim` over art. */
  variant?: IconButtonVariant;
  /** `m` is the 44 touch size, `s` is 36. */
  size?: ButtonSize;
  /** Size of the glyph. Default 24, or 18 at size `s`. */
  iconSize?: number;
  type?: 'button' | 'submit' | 'reset';
  ref?: Ref<HTMLElement>;
}

/** A square button that is only an icon. */
export function IconButton({ icon, label, variant = 'raised', size = 'm', iconSize, className, ...rest }: IconButtonProps) {
  return (
    <Pressable
      as="button"
      aria-label={label}
      className={cx(
        'pp-btn',
        'pp-btn--icon',
        variant !== 'raised' && `pp-btn--icon-${variant}`,
        size === 's' && 'pp-btn--s',
        className,
      )}
      {...rest}
    >
      <Icon name={icon} size={iconSize ?? (size === 's' ? 18 : 24)} />
    </Pressable>
  );
}
