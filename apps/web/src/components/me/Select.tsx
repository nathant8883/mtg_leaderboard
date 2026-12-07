import type { SelectHTMLAttributes } from 'react';

import { Icon } from '../../ui';

/** A native select in the look of the kit's input box. `className` lands on the box around it. */
export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <span className={className ? `me-select ${className}` : 'me-select'}>
      <select {...rest}>{children}</select>
      <Icon name="chevron" size={18} />
    </span>
  );
}
