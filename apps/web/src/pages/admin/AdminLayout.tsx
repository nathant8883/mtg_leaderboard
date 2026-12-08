import { useEffect } from 'react';
import { Outlet } from 'react-router-dom';

import { paths } from '../../routes';
import { flushAdminDeletes, resetAdmin } from './adminStore';

/** Whether a path is in the admin area. */
const inAdmin = (pathname: string) => pathname === paths.admin || pathname.startsWith(`${paths.admin}/`);

/**
 * The admin area's frame. Moving between its pages keeps what they loaded; leaving it (or the
 * page) sends the deletes still waiting for Undo, and the next visit loads afresh.
 */
export function AdminLayout() {
  useEffect(() => {
    window.addEventListener('pagehide', flushAdminDeletes);
    return () => {
      window.removeEventListener('pagehide', flushAdminDeletes);
      // The router has already moved on: is it still in the admin area?
      if (!inAdmin(window.location.pathname)) {
        flushAdminDeletes();
        resetAdmin();
      }
    };
  }, []);
  return <Outlet />;
}
