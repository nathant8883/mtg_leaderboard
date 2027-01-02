import { useEffect } from 'react';
import { matchPath, Outlet } from 'react-router-dom';

import { paths } from '../../routes';
import { resetAdmin } from './adminStore';

const AREA = [paths.pod, paths.allPods, paths.adminNewGame, paths.adminGame, paths.adminNewDeck, paths.adminDeck];
const inArea = (pathname: string) => AREA.some((path) => matchPath({ path, end: true }, pathname));

/**
 * The frame of the pod page, All pods and the game and deck editors. Moving between them keeps what
 * they loaded; the next visit loads afresh.
 */
export function AdminLayout() {
  useEffect(
    () => () => {
      // The router has already moved on: is it still on one of them?
      if (!inArea(window.location.pathname)) resetAdmin();
    },
    [],
  );
  return <Outlet />;
}
