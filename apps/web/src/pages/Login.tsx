import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
// @ts-expect-error - Virtual module from vite-plugin-pwa
import { useRegisterSW } from 'virtual:pwa-register/react';
import { useAuth } from '../contexts/AuthContext';
import { authService } from '../services/auth';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { routes } from '../routes';
import { Button, Knot } from '../ui';
import teysa from './login-art/teysa-karlov.jpg';
import xenagos from './login-art/xenagos-god-of-revels.jpg';
import zur from './login-art/zur-the-enchanter.jpg';
import krenko from './login-art/krenko-mob-boss.jpg';
import narset from './login-art/narset-enlightened-maste.jpg';
import yidris from './login-art/yidris-maelstrom-wielder.jpg';
import kozilek from './login-art/kozilek-the-great-distor.jpg';
import marath from './login-art/marath-will-of-the-wild.jpg';
import rakdos from './login-art/rakdos-lord-of-riots.jpg';
import nivMizzet from './login-art/niv-mizzet-parun.jpg';
import mimeoplasm from './login-art/the-mimeoplasm.jpg';
import rhys from './login-art/rhys-the-redeemed.jpg';

/** The art wall, three to a row, in the design's order */
const WALL = [teysa, xenagos, zur, krenko, narset, yidris, kozilek, marath, rakdos, nivMizzet, mimeoplasm, rhys];

export const Login: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { login, loginAsGuest, currentPlayer, isGuest, loading } = useAuth();
  const { isOnline } = useOnlineStatus();
  const [skipRedirect, setSkipRedirect] = useState(false);

  // The app is kept for offline from the first visit, which is this page. (Inside the app
  // the shell registers the same service worker and handles its updates.)
  useRegisterSW();

  useEffect(() => {
    // Handle OAuth callback: exchange the single-use code for a token pair
    const code = searchParams.get('code');
    if (code) {
      authService.exchangeCode(code)
        .then(login)
        .then(() => navigate(routes.home()))
        .catch((err) => console.error('Login code exchange failed:', err));
    }

    // Handle error from OAuth
    const error = searchParams.get('error');
    if (error) {
      console.error('Authentication error:', error);
    }
  }, [searchParams, login, navigate]);

  useEffect(() => {
    // Only redirect after auth has been initialized (loading complete)
    // and user is already logged in or in guest mode
    // Skip redirect if we're manually navigating elsewhere (e.g., quick play)
    if (!loading && (currentPlayer || isGuest) && !skipRedirect) {
      navigate(routes.home(), { replace: true });
    }
  }, [loading, currentPlayer, isGuest, navigate, skipRedirect]);

  const handleGoogleLogin = () => {
    authService.initiateGoogleLogin();
  };

  const handleDevLogin = async () => {
    try {
      const response = await fetch('/api/auth/dev/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error('Dev login failed');
      }

      const data = await response.json();
      await login(data);
      navigate(routes.home());
    } catch (error) {
      console.error('Dev login error:', error);
    }
  };

  const handleGuestLogin = () => {
    loginAsGuest();
    // Don't manually navigate - let the useEffect handle it
  };

  const handleQuickPlay = () => {
    // Set flag to prevent automatic redirect
    setSkipRedirect(true);
    // Enable guest mode
    loginAsGuest();
    // Navigate to quick play
    navigate(routes.quickPlay(), { replace: true });
  };

  return (
    <div className="play-login">
      <div className="play-login__col">
        <div className="play-login__wall" aria-hidden="true">
          {WALL.map((art) => (
            <img key={art} src={art} alt="" draggable={false} />
          ))}
        </div>
        <div className="play-login__fade" />

        <div className="play-login__foot">
          <div className="play-login__brand">
            <Knot className="play-login__logo" />
            <h1>PodPal</h1>
          </div>

          <div className="play-login__actions">
            {isOnline ? (
              <>
                <Button block icon="google" iconSize={20} onClick={handleGoogleLogin}>
                  Continue with Google
                </Button>
                {/* Only in a development environment */}
                {import.meta.env.VITE_ENVIRONMENT === 'development' && (
                  <Button block variant="secondary" onClick={handleDevLogin}>
                    Dev login
                  </Button>
                )}
              </>
            ) : (
              <Button block onClick={handleGuestLogin}>
                Continue offline
              </Button>
            )}
            <Button block variant="secondary" onClick={handleQuickPlay}>
              Play without signing in
            </Button>
          </div>

          <nav className="play-login__legal">
            <Link to={routes.privacy()}>Privacy</Link>
            <Link to={routes.terms()}>Terms</Link>
          </nav>
        </div>
      </div>
    </div>
  );
};
