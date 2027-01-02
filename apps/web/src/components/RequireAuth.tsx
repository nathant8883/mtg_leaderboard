import { useEffect } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { forgetReturnPath, rememberReturnPath, returnPath } from '../utils/returnPath';
import { LoadingScreen } from './LoadingScreen';

interface RequireAuthProps {
  children: React.ReactNode;
  allowGuest?: boolean;
  guestSignsIn?: boolean;
}

/**
 * Route guard component that protects routes based on authentication status
 *
 * @param allowGuest - If true, allows guest mode users to access the route (default: true)
 * @param guestSignsIn - If true, a guest is asked to sign in and then comes back here (a join link)
 * @param children - The protected content to render if authorized
 *
 * Behavior:
 * - Shows loading state while auth is being checked (prevents flash of login page)
 * - Redirects to /login if user is not authenticated (no currentPlayer and not guest)
 * - Redirects to / if guest mode user tries to access a protected route (allowGuest=false)
 * - Remembers the intended destination (utils/returnPath) so signing in comes back to it
 */
export function RequireAuth({ children, allowGuest = true, guestSignsIn = false }: RequireAuthProps) {
  const { currentPlayer, loading, isGuest, logout } = useAuth();
  const location = useLocation();
  const here = location.pathname + location.search;

  // Arrived where signing in was headed: done with it
  useEffect(() => {
    if (!loading && currentPlayer && returnPath() === here) forgetReturnPath();
  }, [loading, currentPlayer, here]);

  // Leaving guest mode makes them signed out, which is sent to sign in below
  const leaveGuest = isGuest && guestSignsIn;
  useEffect(() => {
    if (!loading && leaveGuest) logout();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- logout is new on every render
  }, [loading, leaveGuest]);

  // Show loading state while checking auth (prevents flash of login page)
  if (loading || leaveGuest) {
    return <LoadingScreen />;
  }

  // Not authenticated at all - redirect to login
  if (!currentPlayer && !isGuest) {
    rememberReturnPath(here);
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // Guest mode user trying to access protected route - redirect home
  if (isGuest && !allowGuest) {
    return <Navigate to="/" replace />;
  }

  // Authorized - render protected content
  return <>{children}</>;
}
