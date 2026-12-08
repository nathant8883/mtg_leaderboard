import { LAUNCH_INKS, LAUNCH_WORDMARK, launchFootLift, launchScene, launchWordmarkSize } from '@podpal/core';
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
// @ts-expect-error - Virtual module from vite-plugin-pwa
import { useRegisterSW } from 'virtual:pwa-register/react';
import { useAuth } from '../contexts/AuthContext';
import { authService } from '../services/auth';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { routes } from '../routes';
import { useTheme } from '../theme';
import { forgetReturnPath, returnPath } from '../utils/returnPath';
import { Button, Mascot } from '../ui';
import { LoginCards } from './LoginCards';

/** The screen's size and where the words start, for laying out the cards */
function useStage() {
  const col = useRef<HTMLDivElement>(null);
  const foot = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0, wordsTop: 0 });
  useLayoutEffect(() => {
    const measure = () => {
      if (!col.current || !foot.current) return;
      const width = col.current.clientWidth;
      const height = col.current.clientHeight;
      const wordsTop = foot.current.getBoundingClientRect().top - col.current.getBoundingClientRect().top;
      setSize((was) => (was.width === width && was.height === height && was.wordsTop === wordsTop ? was : { width, height, wordsTop }));
    };
    measure();
    const observer = new ResizeObserver(measure);
    if (col.current) observer.observe(col.current);
    if (foot.current) observer.observe(foot.current);
    return () => observer.disconnect();
  }, []);
  return { col, foot, ...size };
}

export const Login: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { login, loginAsGuest, currentPlayer, isGuest, loading } = useAuth();
  const { isOnline } = useOnlineStatus();
  const [skipRedirect, setSkipRedirect] = useState(false);
  const stage = useStage();
  const em = launchWordmarkSize(stage.width || LAUNCH_WORDMARK.fontSize * 5);
  const { resolved } = useTheme();
  const { rule } = LAUNCH_WORDMARK;
  const ruleStyle = { width: rule.width, height: rule.height };

  // The app is kept for offline from the first visit, which is this page. (Inside the app
  // the shell registers the same service worker and handles its updates.)
  useRegisterSW();

  useEffect(() => {
    // Handle OAuth callback: exchange the single-use code for a token pair
    const code = searchParams.get('code');
    if (code) {
      authService.exchangeCode(code)
        .then(login)
        .then(() => navigate(returnPath() ?? routes.home()))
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
      // A guest has no account to take where signing in was headed
      if (isGuest) forgetReturnPath();
      navigate((currentPlayer && returnPath()) || routes.home(), { replace: true });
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
      navigate(returnPath() ?? routes.home());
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
      <div className="play-login__col" ref={stage.col}>
        {stage.width ? (
          <LoginCards scene={launchScene(stage.width, stage.height, stage.wordsTop)} width={stage.width} height={stage.height} />
        ) : null}

        <div className="play-login__foot" style={{ '--pp-login-lift': `${launchFootLift(stage.width, stage.height)}px` } as React.CSSProperties}>
          <div className="play-login__brand" ref={stage.foot}>
            <h1
              className="play-login__wordmark"
              aria-label="PodPal"
              // Cream on the night canvas, the page's own ink by day
              style={{ fontSize: em, color: resolved === 'night' ? LAUNCH_INKS.cream : undefined }}
            >
              <span aria-hidden="true">P</span>
              <Mascot
                size={em * LAUNCH_WORDMARK.mascot}
                className="play-login__mascot"
                style={{
                  marginLeft: em * LAUNCH_WORDMARK.before,
                  marginRight: em * LAUNCH_WORDMARK.after,
                  transform: `translateY(${em * LAUNCH_WORDMARK.drop}px)`,
                }}
              />
              <span aria-hidden="true">dPal</span>
            </h1>
            <p className="play-login__tagline" style={{ gap: rule.gap }}>
              <span className="play-login__rule" style={ruleStyle} />
              <span className="play-login__tagline-words">{LAUNCH_WORDMARK.tagline}</span>
              <span className="play-login__rule" style={ruleStyle} />
            </p>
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
