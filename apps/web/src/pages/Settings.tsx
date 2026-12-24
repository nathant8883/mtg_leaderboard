import { LEARN_TITLE } from '@podpal/core';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { apiDetail } from '../components/home/apiDetail';
import { useShell } from '../components/MainLayout.context';
import { NotificationsRow } from '../components/nights/NotificationsRow';
import ProfileEditModal from '../components/ProfileEditModal';
import { useAuth } from '../contexts/AuthContext';
import { usePod } from '../contexts/PodContext';
import { routes } from '../routes';
import { discordApi } from '../services/api';
import { authService } from '../services/auth';
import { useTheme, type ThemePreference } from '../theme';
import { Button, Field, Group, Icon, Row, Segmented, Sheet, showToast, TopBar } from '../ui';
import { APP_VERSION } from '../version';

/*
 * Installing. Chrome, Edge and Android hand the app an event it can use once to show the
 * browser's own install dialog; it arrives at start-up, long before this page is open, so it is
 * kept here. iOS has no such thing: there the app is added from Safari's share menu.
 */
interface InstallEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let installEvent: InstallEvent | null = null;
const installListeners = new Set<() => void>();

function setInstallEvent(event: InstallEvent | null) {
  installEvent = event;
  installListeners.forEach((listener) => listener());
}

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  setInstallEvent(event as InstallEvent);
});
window.addEventListener('appinstalled', () => setInstallEvent(null));

function subscribeInstall(listener: () => void) {
  installListeners.add(listener);
  return () => {
    installListeners.delete(listener);
  };
}

const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
const isInstalled = () =>
  window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

const THEMES: { value: ThemePreference; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'night', label: 'Night' },
  { value: 'day', label: 'Day' },
];

/** Settings, under Me: the theme, your profile, recording and syncing games, installing, sign out. */
export function Settings() {
  const navigate = useNavigate();
  const { currentPlayer, isGuest, logout, refreshPlayer } = useAuth();
  const { userPods } = usePod();
  const adminOfAPod = userPods.some((pod) => pod.is_admin);
  const { preference, setPreference } = useTheme();
  const { recordGame, openUnsynced, unsynced } = useShell();
  const browserInstall = useSyncExternalStore(subscribeInstall, () => installEvent);
  const [editingProfile, setEditingProfile] = useState(false);
  const [showSteps, setShowSteps] = useState(false);
  const [unlinking, setUnlinking] = useState(false);
  const [linkUrl, setLinkUrl] = useState<string | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const discordResult = searchParams.get('discord');
  const handledResult = useRef<string | null>(null);

  const signedIn = !isGuest && !!currentPlayer;
  const unlinked = signedIn && !currentPlayer.discord_username;

  useEffect(() => {
    if (!unlinked) return;
    let stale = false;
    discordApi
      .linkUrl()
      .then(({ url }) => {
        if (!stale) setLinkUrl(url);
      })
      .catch((err) => console.error('Error loading the Discord link:', err));
    return () => {
      stale = true;
    };
  }, [unlinked]);

  // Back from Discord: link the account it named, then the address is Settings' again
  useEffect(() => {
    if (!discordResult || handledResult.current === discordResult) return;
    handledResult.current = discordResult;
    setSearchParams(
      (params) => {
        params.delete('discord');
        return params;
      },
      { replace: true },
    );
    if (discordResult === 'cancelled') return;
    if (discordResult === 'failed') {
      showToast("Couldn't link Discord");
      return;
    }
    discordApi
      .link(discordResult)
      .then(async () => {
        await refreshPlayer();
        showToast('Discord linked');
      })
      .catch((err) => {
        console.error('Error linking Discord:', err);
        showToast(apiDetail(err) ?? "Couldn't link Discord");
      });
  }, [discordResult, setSearchParams, refreshPlayer]);
  const canInstall = browserInstall != null || (isIOS && !isInstalled());

  const install = async () => {
    if (!browserInstall) {
      setShowSteps(true);
      return;
    }
    try {
      await browserInstall.prompt();
      await browserInstall.userChoice;
    } catch (err) {
      // The event was already used, by the install card or an earlier press
      console.debug('Install prompt unavailable:', err);
    }
    setInstallEvent(null);
  };

  const unlinkDiscord = async () => {
    setUnlinking(true);
    try {
      await discordApi.unlink();
      await refreshPlayer();
      showToast('Discord unlinked');
    } catch (err) {
      console.error('Error unlinking Discord:', err);
      showToast("Couldn't unlink Discord");
    } finally {
      setUnlinking(false);
    }
  };

  const signOut = async () => {
    await authService.logout();
    logout();
    navigate(routes.login());
  };

  const signIn = () => {
    logout(); // leaves guest mode
    navigate(routes.login());
  };

  return (
    <>
      <TopBar title="Settings" backTo={signedIn ? routes.me() : routes.home()} />

      <div className="mt-4 flex flex-col gap-6">
        <Field label="Theme">
          <Segmented options={THEMES} value={preference} onChange={setPreference} label="Theme" />
        </Field>

        {signedIn && (
          <Group>
            <Row plain title="Edit profile" chevron onClick={() => setEditingProfile(true)} />
            <Row plain title="Customize" chevron to={routes.customize()} />
            <Row plain title={LEARN_TITLE} chevron to={routes.learn()} />
            <NotificationsRow />
            {currentPlayer.discord_username ? (
              <Row
                plain
                title="Discord"
                sub={`@${currentPlayer.discord_username}`}
                actions={
                  <Button variant="secondary" size="s" onClick={unlinkDiscord} disabled={unlinking}>
                    Unlink
                  </Button>
                }
              />
            ) : linkUrl ? (
              <Row
                plain
                title="Discord"
                actions={
                  <Button variant="secondary" size="s" onClick={() => window.location.assign(linkUrl)}>
                    Link
                  </Button>
                }
              />
            ) : null}
          </Group>
        )}

        <Group>
          <Row plain title="Record a game" chevron onClick={recordGame} />
          <Row plain title="Unsynced games" value={unsynced} chevron onClick={openUnsynced} />
          {canInstall && <Row plain title="Install app" chevron onClick={install} />}
        </Group>

        <Group>
          {signedIn && (currentPlayer.is_superuser || adminOfAPod) && <Row plain title="Admin" chevron to={routes.admin()} />}
          <Row plain title="Privacy" chevron to={routes.privacy()} />
          <Row plain title="Terms" chevron to={routes.terms()} />
          <Row plain title="Version" value={APP_VERSION} />
        </Group>

        {signedIn ? (
          <Button variant="secondary" block onClick={signOut}>
            Sign out
          </Button>
        ) : (
          <Button block onClick={signIn}>
            Sign in
          </Button>
        )}
      </div>

      {editingProfile && currentPlayer && (
        <ProfileEditModal
          currentName={currentPlayer.name}
          currentPicture={currentPlayer.picture}
          currentCustomAvatar={currentPlayer.custom_avatar}
          currentKillMessages={currentPlayer.kill_messages}
          onClose={() => setEditingProfile(false)}
          onSuccess={refreshPlayer}
        />
      )}

      <Sheet open={showSteps} onClose={() => setShowSteps(false)} title="Install PodPal">
        <Row plain className="pl-0" leading={<Icon name="share" />} title="Share" />
        <Row plain className="pl-0" leading={<Icon name="plus" />} title="Add to Home Screen" />
        <Row plain className="pl-0" leading={<Icon name="check" />} title="Add" />
      </Sheet>
    </>
  );
}
