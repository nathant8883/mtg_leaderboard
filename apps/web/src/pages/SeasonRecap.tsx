import { useEffect, useState } from 'react';
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';

import SeasonRecapModal from '../components/SeasonRecapModal';
import { routes } from '../routes';
import { seasonApi, type SeasonRecap as Recap } from '../services/api';

/**
 * PLACEHOLDER for the Me team. A season's recap at its own address, drawn by today's recap
 * modal. The full-bleed recap of the design replaces it.
 */
export function SeasonRecap() {
  const { season } = useParams<{ season: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const [recap, setRecap] = useState<Recap | null>(null);
  const [missing, setMissing] = useState(false);

  const number = Number(season);
  const known = season != null && Number.isInteger(number) && number >= 0;

  useEffect(() => {
    if (!known) return;
    let stale = false;
    setRecap(null);
    setMissing(false);
    seasonApi
      .getRecap(number)
      .then((data) => {
        if (!stale) setRecap(data);
      })
      .catch((err) => {
        console.error('Error loading season recap:', err);
        if (!stale) setMissing(true);
      });
    return () => {
      stale = true;
    };
  }, [known, number]);

  if (!known || missing) return <Navigate to={routes.seasons()} replace />;
  if (!recap) return null;

  // Back to where it was opened from; opened cold, to the seasons list
  const close = () => (location.key === 'default' ? navigate(routes.seasons(), { replace: true }) : navigate(-1));

  return <SeasonRecapModal recap={recap} onClose={close} />;
}
