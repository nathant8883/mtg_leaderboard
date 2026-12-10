import { Navigate, useSearchParams } from 'react-router-dom';

import { routes } from '../routes';

/** The rankings' old address, `/stats/power?deck=`, now Stats' Power tab. */
export function PowerRedirect() {
  const [params] = useSearchParams();
  return <Navigate replace to={routes.power(params.get('deck') ?? undefined)} />;
}
