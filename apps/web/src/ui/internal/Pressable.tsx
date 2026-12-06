import type { HTMLAttributes, MouseEventHandler, Ref } from 'react';
import { Link } from 'react-router-dom';

/** What pressing a component does. With none of these it is plain content. */
export interface PressTarget {
  /** A route inside the app: renders a router link. */
  to?: string;
  /** Any other address: renders a plain link. */
  href?: string;
  /** With `href`. */
  target?: string;
  /** With `href`. */
  rel?: string;
  /** Renders a button, unless `to` or `href` is set. */
  onClick?: MouseEventHandler<HTMLElement>;
  disabled?: boolean;
}

export interface PressableProps extends PressTarget, Omit<HTMLAttributes<HTMLElement>, 'onClick'> {
  /** The element when there is nothing to press. `button` always gives a button. */
  as?: 'button' | 'div' | 'span' | 'li' | 'article';
  /** For buttons. */
  type?: 'button' | 'submit' | 'reset';
  name?: string;
  value?: string;
  form?: string;
  ref?: Ref<HTMLElement>;
}

/** A link when it goes somewhere, a button when it does something, otherwise plain content. */
export function Pressable({ to, href, target, rel, onClick, disabled, as = 'div', type = 'button', name, value, form, ref, ...rest }: PressableProps) {
  const isLink = to != null || href != null;

  if (isLink && disabled) {
    return <a ref={ref as Ref<HTMLAnchorElement>} role="link" aria-disabled="true" {...rest} />;
  }
  if (to != null) {
    return <Link ref={ref as Ref<HTMLAnchorElement>} to={to} onClick={onClick} {...rest} />;
  }
  if (href != null) {
    return <a ref={ref as Ref<HTMLAnchorElement>} href={href} target={target} rel={rel ?? (target === '_blank' ? 'noreferrer' : undefined)} onClick={onClick} {...rest} />;
  }
  if (as === 'button' || onClick) {
    return (
      <button ref={ref as Ref<HTMLButtonElement>} type={type} name={name} value={value} form={form} disabled={disabled} onClick={onClick} {...rest} />
    );
  }
  const Tag = as;
  return <Tag ref={ref as Ref<never>} {...rest} />;
}
