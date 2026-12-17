import { useCallback, useEffect, useMemo, useState } from 'react';
import { Outlet, useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import toast from 'react-hot-toast';

import { useAuth } from '../contexts/AuthContext';
import { usePendingDecks } from '../contexts/PendingDecksContext';
import { usePod } from '../contexts/PodContext';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { usePortraitLock } from '../hooks/usePortraitLock';
import { useServiceWorkerUpdate } from '../hooks/useServiceWorkerUpdate';
import { useWakeLock } from '../hooks/useWakeLock';
import { routes, shellPlace } from '../routes';
import type { CreateMatchRequest, Deck, Player } from '../services/api';
import { usePodDecks, usePodPlayers } from '../hooks/usePodData';
import offlineQueue from '../services/offlineQueue';
import { Banner, TabBar, showToast, type TabBarKey } from '../ui';
import InstallPrompt from './InstallPrompt';
import type { Shell } from './MainLayout.context';
import MatchForm from './MatchForm';
import { PodCodeSheet } from './pod/PodCode';
import { PageTransition } from './PageTransition';
import SeasonRecapPrompt from './SeasonRecapPrompt';
import SyncQueue from './SyncQueue';

const NO_PLAYERS: Player[] = [];
const NO_DECKS: Deck[] = [];

const games = (count: number) => `${count} ${count === 1 ? 'game' : 'games'}`;

/**
 * The shell around every page of the signed-in app: one phone-wide column at any screen width,
 * the app's own banners above the page, and the tab bar under it. Pages draw their own titles.
 * `shellPlace` in routes.ts says which tab a path lights and which paths have no bar.
 */
export function MainLayout() {
  const location = useLocation();
  const navigationType = useNavigationType();
  const navigate = useNavigate();
  const { currentPlayer, isGuest, logout } = useAuth();
  const { currentPod, pendingInvites, loading: podLoading } = usePod();
  const { pendingCount: pendingDecks } = usePendingDecks();
  const { isOnline, isMetered, syncNow } = useOnlineStatus();
  const update = useServiceWorkerUpdate();

  // Prevent screen timeout while app is open
  useWakeLock();

  // Lock orientation to portrait outside the tracker (fails silently on iOS)
  usePortraitLock();

  const [showMatchForm, setShowMatchForm] = useState(false);
  const [showSyncQueue, setShowSyncQueue] = useState(false);
  const [showCode, setShowCode] = useState(false);
  const [unsynced, setUnsynced] = useState(0);

  const signedIn = !isGuest && !!currentPlayer && !currentPlayer.is_guest;
  const home = location.pathname === routes.home();
  const place = shellPlace(location.pathname);
  // Signed in with no pod: home is Everyone, and the bar is Everyone, the disc (a quick game) and Me
  const podless = !isGuest && !!currentPlayer && !currentPod && !podLoading;
  const bar = place.bar;

  const loadUnsynced = useCallback(async () => {
    try {
      setUnsynced(await offlineQueue.getPendingCount());
    } catch (err) {
      console.error('Error loading pending count:', err);
    }
  }, []);

  // The people and decks the record form chooses from; they belong to the current pod
  const players = usePodPlayers(currentPod?.id).data ?? NO_PLAYERS;
  const decks = usePodDecks(currentPod?.id).data ?? NO_DECKS;

  // The queue is local, so its count is polled
  useEffect(() => {
    loadUnsynced();
    const interval = setInterval(loadUnsynced, 3000);
    return () => clearInterval(interval);
  }, [loadUnsynced]);

  // Screens ask for the record form and the sync queue with window events
  useEffect(() => {
    const openMatchForm = () => setShowMatchForm(true);
    const openSyncQueue = () => setShowSyncQueue(true);
    window.addEventListener('openMatchForm', openMatchForm);
    window.addEventListener('openSyncQueue', openSyncQueue);
    return () => {
      window.removeEventListener('openMatchForm', openMatchForm);
      window.removeEventListener('openSyncQueue', openSyncQueue);
    };
  }, []);

  // A page reached by a link starts at its top; back and forward keep the browser's place
  useEffect(() => {
    if (navigationType !== 'POP') document.body.scrollTop = 0;
  }, [location.pathname, navigationType]);

  const refreshMatches = () => window.dispatchEvent(new CustomEvent('refreshMatches'));

  const handlePlay = useCallback(() => {
    const eventPointer = localStorage.getItem('mtg_active_event_match');
    if (eventPointer) {
      try {
        const { eventId, podIndex } = JSON.parse(eventPointer);
        navigate(routes.eventMatch(eventId, podIndex));
        return;
      } catch {
        localStorage.removeItem('mtg_active_event_match');
      }
    }
    navigate(routes.matchTracker());
  }, [navigate]);

  const handleUndoMatch = async (queuedId: string) => {
    try {
      const queued = await offlineQueue.getAllMatches();
      const match = queued.find((m) => m.id === queuedId);
      if (match) await offlineQueue.deleteMatch(match.id);
      toast.success('Game removed', { duration: 2000 });
      loadUnsynced();
      if (home) refreshMatches();
    } catch (err) {
      console.error('Error undoing match:', err);
      toast.error('Could not undo');
    }
  };

  const handleRecordMatch = async (matchRequest: CreateMatchRequest) => {
    try {
      // Into the local queue first; it refuses a game recorded twice
      const queuedMatch = await offlineQueue.addMatch(matchRequest, players, decks);
      if (!queuedMatch) {
        toast.error('Game already recorded', { duration: 4000 });
        return;
      }

      setShowMatchForm(false);
      showToast(isOnline ? 'Game saved' : 'Game saved offline', {
        actionLabel: 'Undo',
        onAction: () => handleUndoMatch(queuedMatch.id),
        duration: 5000,
      });

      if (isOnline) {
        await offlineQueue.syncMatch(queuedMatch.id, {
          onSuccess: () => {
            toast.success('Game synced', { duration: 2000 });
            loadUnsynced();
            if (home) refreshMatches();
          },
          onError: (error) => {
            console.error('Failed to sync match:', error);
            toast.error(`Sync failed: ${error.message}`, { duration: 4000 });
            loadUnsynced();
          },
        });
      }

      loadUnsynced();
    } catch (err) {
      console.error('Error recording match:', err);
      toast.error('Could not record the game');
      throw new Error('Failed to record match');
    }
  };

  const signIn = () => {
    logout(); // leaves guest mode
    navigate(routes.login());
  };

  const shell = useMemo<Shell>(
    () => ({ recordGame: () => setShowMatchForm(true), openUnsynced: () => setShowSyncQueue(true), unsynced }),
    [unsynced],
  );

  const onSelect = (key: TabBarKey) => {
    if (key !== 'play') return;
    if (podless) navigate(routes.quickPlay());
    else handlePlay();
  };

  return (
    <div className="pp-shell">
      <InstallPrompt />

      <div className="pp-shell__banners">
        {update.updateAvailable &&
          (update.waitingForSync ? (
            <Banner tone="accent" actionLabel="Update now" onAction={update.forceUpdate} onDismiss={update.dismissUpdate}>
              Update after {games(update.pendingCount)} sync
            </Banner>
          ) : (
            <Banner tone="accent" actionLabel="Update" onAction={update.forceUpdate} onDismiss={update.dismissUpdate}>
              Update available
            </Banner>
          ))}
        {home && !isOnline && !isGuest && <Banner tone="warn">You're offline</Banner>}
        {home && isOnline && isMetered && unsynced > 0 && (
          <Banner
            actionLabel="Sync now"
            onAction={async () => {
              await syncNow();
              loadUnsynced();
              refreshMatches();
            }}
          >
            {games(unsynced)} unsynced
          </Banner>
        )}
        {home && isGuest && (
          <Banner actionLabel="Sign in" onAction={signIn}>
            Offline mode
          </Banner>
        )}
      </div>

      <main className={bar ? 'pp-page pp-page--bar' : 'pp-page'}>
        <PageTransition>
          <Outlet context={shell} />
        </PageTransition>
      </main>

      <SeasonRecapPrompt />

      {currentPod?.id && !isGuest ? (
        <PodCodeSheet open={showCode} podId={currentPod.id} podName={currentPod.name} onClose={() => setShowCode(false)} />
      ) : null}

      {showMatchForm && (
        <MatchForm onSubmit={handleRecordMatch} onCancel={() => setShowMatchForm(false)} players={players} decks={decks} />
      )}

      {showSyncQueue && (
        <SyncQueue
          onClose={() => {
            setShowSyncQueue(false);
            loadUnsynced();
            refreshMatches();
          }}
          onEditMatch={(match) => {
            console.log('Edit match:', match);
          }}
          onReauth={() => {
            window.location.href = routes.login();
          }}
        />
      )}

      {bar &&
        (podless ? (
          <TabBar
            podless
            active={place.tab === 'pod' ? 'everyone' : place.tab}
            to={{ everyone: routes.home(), me: routes.me() }}
            onSelect={onSelect}
            counts={{ me: pendingDecks }}
            playLabel="Quick game"
          />
        ) : (
          <TabBar
            active={place.tab}
            to={{
              pod: routes.home(),
              stats: routes.stats(),
              events: routes.events(),
              // A guest has no profile: Me is their settings
              me: isGuest ? routes.settings() : routes.me(),
            }}
            onSelect={onSelect}
            counts={{ pod: signedIn ? pendingInvites.length : 0, me: isGuest ? 0 : pendingDecks }}
            hide={isGuest ? ['events'] : undefined}
            playLabel="Play"
            // Until it is known whether this player has a pod
            playDisabled={!isGuest && !!currentPlayer && !currentPod}
            onPlayHold={currentPod?.id && !isGuest ? () => setShowCode(true) : undefined}
          />
        ))}
    </div>
  );
}
