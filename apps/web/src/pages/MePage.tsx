import { Navigate, Route, Routes, useParams } from 'react-router-dom';

import PlayerDetail from '../components/PlayerDetail';
import { useAuth } from '../contexts/AuthContext';
import { paths, routes } from '../routes';
import { IconButton, TopBar } from '../ui';
import { NotFound } from './NotFound';

/**
 * PLACEHOLDER for the Me team. Your own profile at /me: today's player page for the signed-in
 * player, under a bar with the way into settings. The profile of the design replaces it.
 *
 * Today's player page reads whose it is from the address, so it is mounted in a router of its
 * own that is told the address is /me/<your id>.
 */
export function MePage() {
  const { currentPlayer, isGuest } = useAuth();
  const rest = useParams()['*'];

  // A guest has no profile: Me is their settings
  if (isGuest || !currentPlayer) return <Navigate to={routes.settings()} replace />;
  if (rest) return <NotFound />;

  return (
    <>
      <TopBar actions={<IconButton icon="sliders" label="Settings" variant="plain" to={routes.settings()} />} />
      <Routes location={`${paths.me}/${encodeURIComponent(currentPlayer.id)}`}>
        <Route path=":playerId" element={<PlayerDetail />} />
      </Routes>
    </>
  );
}
