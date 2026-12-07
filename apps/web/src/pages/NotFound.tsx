import { useLocation } from 'react-router-dom';
import { useEffect } from 'react';
import { routes } from '../routes';
import { Button, EmptyState } from '../ui';

/**
 * 404 Not Found page
 * Shown when user navigates to an invalid route
 */
export function NotFound() {
  const location = useLocation();

  // If user somehow ended up here on an API route, force a full page reload
  // This ensures API requests aren't caught by React Router
  useEffect(() => {
    if (location.pathname.startsWith('/api')) {
      // Force a full page navigation to the API endpoint
      // This will bypass React Router and hit the backend
      window.location.href = location.pathname + location.search;
    }
  }, [location]);

  return (
    <EmptyState icon="search" title="Page not found" className="mt-6">
      <Button size="s" to={routes.home()}>
        Home
      </Button>
    </EmptyState>
  );
}
