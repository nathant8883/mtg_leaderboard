import type { ReactNode } from 'react';
import { useLocation } from 'react-router-dom';

interface PageTransitionProps {
  children: ReactNode;
}

/**
 * Brings a page in when the path changes: a short fade and rise on the motion tokens, nothing
 * under reduced motion. A change of `?tab=` alone is the same page and does not replay it.
 * The animation leaves nothing behind once it ends, so a page's own fixed layers are placed
 * against the screen as usual.
 */
export function PageTransition({ children }: PageTransitionProps) {
  const location = useLocation();

  return (
    <div key={location.pathname} className="pp-page-enter">
      {children}
    </div>
  );
}
