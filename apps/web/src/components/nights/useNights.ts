import { useCallback, useEffect, useRef, useState } from 'react';

import { gameNightApi, type GameNight } from '../../services/api';

/** A pod's game nights as the API lists them (upcoming and live first). Null while they load. */
export function useNights(podId: string | null | undefined) {
  const [nights, setNights] = useState<GameNight[] | null>(null);
  const [failed, setFailed] = useState(false);
  // The latest request wins: a pod switched mid-load does not show the old pod's nights
  const latest = useRef(0);

  const load = useCallback(async () => {
    const ask = ++latest.current;
    if (!podId) {
      setNights([]);
      return;
    }
    try {
      setFailed(false);
      const answer = await gameNightApi.getByPod(podId);
      if (ask === latest.current) setNights(answer);
    } catch (err) {
      console.error('Error loading game nights:', err);
      if (ask === latest.current) setFailed(true);
    }
  }, [podId]);

  useEffect(() => {
    setNights(null);
    load();
  }, [load]);

  return { nights, failed, reload: load };
}
