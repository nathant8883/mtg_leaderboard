import { useCallback, useEffect, useState } from 'react';
import { matchPath, useLocation } from 'react-router-dom';

import { useAuth } from '../contexts/AuthContext';
import { usePod } from '../contexts/PodContext';
import { paths } from '../routes';
import { seasonApi, type SeasonRecap } from '../services/api';
import SeasonRecapModal from './SeasonRecapModal';

/**
 * Shows the recap of a season that has just ended, once. Closing it marks it seen on the
 * server; it stays on the Seasons page after that.
 */
function SeasonRecapPrompt() {
  const { currentPlayer, isGuest } = useAuth();
  const { currentPod } = usePod();
  const { pathname } = useLocation();
  const [recap, setRecap] = useState<SeasonRecap | null>(null);

  const playerId = currentPlayer?.id;
  const podId = currentPod?.id;

  useEffect(() => {
    if (!playerId || isGuest || !podId) return;
    let stale = false;
    seasonApi
      .getPendingRecap()
      .then((data) => {
        if (!stale) setRecap(data);
      })
      .catch((err) => console.debug('No season recap:', err));
    return () => {
      stale = true;
    };
  }, [playerId, isGuest, podId]);

  const dismiss = useCallback(() => {
    if (!recap) return;
    setRecap(null);
    seasonApi.markRecapSeen(recap.season.number).catch((err) => console.error('Error dismissing season recap:', err));
  }, [recap]);

  if (!recap) return null;
  // Its own page is already showing one
  if (matchPath(paths.seasonRecap, pathname)) return null;

  return <SeasonRecapModal recap={recap} onClose={dismiss} />;
}

export default SeasonRecapPrompt;
