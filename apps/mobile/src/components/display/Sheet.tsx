import type { ReactNode } from 'react';

import { makeStyles } from '@/theme';
import { Sheet as KitSheet } from '@/ui';

/**
 * A bottom sheet over the dimmed page, with the old props (`visible`, a gap between its
 * children). It closes on a tap outside, a drag down and the back button. New screens use
 * `Sheet` from the kit (`open`).
 */
export function Sheet({
  visible,
  onClose,
  title,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  title?: ReactNode;
  children: ReactNode;
}) {
  const styles = useStyles();
  const words = typeof title === 'string' || typeof title === 'number' ? String(title) : undefined;
  return (
    // The old sheets bring their own lists, so the kit's scroll stays off
    <KitSheet open={visible} onClose={onClose} title={words} scroll={false} contentStyle={styles.body}>
      {words === undefined ? title : null}
      {children}
    </KitSheet>
  );
}

const useStyles = makeStyles(({ space }) => ({
  body: { gap: space[3], paddingTop: space[2] },
}));
