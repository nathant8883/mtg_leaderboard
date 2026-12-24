/** Settings' Notifications switch and the player's Discord account. */
import { discordLinkMutation, discordLinkStartOptions, discordUnlinkMutation } from '@podpal/api-client/query';
import { useMutation, useQuery } from '@tanstack/react-query';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useRef, useState } from 'react';

import { apiErrorMessage } from '@/features/manage/apiError';
import { discordLinkReturn } from '@/features/nights/nightLogic';
import { pushAvailable, pushIsOn, turnPushOff, turnPushOn } from '@/features/nights/push';
import { useAuth } from '@/lib/auth/AuthProvider';
import { Button, Group, Row, showToast, Switch } from '@/ui';

export function NotificationsSwitch() {
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);

  // Read again on coming back: permission may have been changed in the phone's settings
  useFocusEffect(
    useCallback(() => {
      let active = true;
      void pushIsOn()
        .then((value) => active && setOn(value))
        .catch(() => {});
      return () => {
        active = false;
      };
    }, []),
  );

  if (!pushAvailable) return null;

  const change = async (next: boolean) => {
    setBusy(true);
    try {
      if (next) setOn(await turnPushOn());
      else {
        await turnPushOff();
        setOn(false);
      }
    } catch (error) {
      showToast(apiErrorMessage(error, next ? "Couldn't turn on notifications" : "Couldn't turn off notifications"));
    } finally {
      setBusy(false);
    }
  };

  return <Switch label="Notifications" checked={on} onChange={(next) => void change(next)} disabled={busy} />;
}

/** The player's Discord account: Link, or the linked one with Unlink. Nothing to link when the server has no Discord bot set up. */
export function DiscordAccount() {
  const { player, refreshPlayer } = useAuth();
  const linked = player?.discord_username;
  const start = useQuery({
    ...discordLinkStartOptions({ query: { return_to: 'app' } }),
    enabled: !!player && !linked,
  });
  const link = useMutation({
    ...discordLinkMutation(),
    onSuccess: async () => {
      await refreshPlayer();
      showToast('Discord linked');
    },
    onError: (error) => showToast(apiErrorMessage(error, "Couldn't link Discord")),
  });
  const unlink = useMutation({
    ...discordUnlinkMutation(),
    onSuccess: () => refreshPlayer(),
    onError: (error) => showToast(apiErrorMessage(error, "Couldn't unlink Discord")),
  });
  const [opening, setOpening] = useState(false);

  const settle = (result: string) => {
    if (result === 'failed') showToast("Couldn't link Discord");
    else if (result !== 'cancelled') link.mutate({ body: { token: result } });
  };

  // Back from Discord with the app reopened on Settings (it was closed meanwhile)
  const { discord } = useLocalSearchParams<{ discord?: string }>();
  const handled = useRef<string | null>(null);
  useEffect(() => {
    if (!discord || !player || handled.current === discord) return;
    handled.current = discord;
    router.setParams({ discord: undefined });
    settle(discord);
    // Once per return: settle is new on every render
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [discord, player]);

  const url = start.data?.url;
  if (!player || (!linked && !url)) return null;

  const open = async () => {
    if (!url) return;
    setOpening(true);
    try {
      const back = await WebBrowser.openAuthSessionAsync(url, 'podpal://me/settings');
      settle((back.type === 'success' && discordLinkReturn(back.url)) || 'cancelled');
    } catch (error) {
      showToast(apiErrorMessage(error, "Couldn't link Discord"));
    } finally {
      setOpening(false);
    }
  };

  return (
    <Group>
      <Row
        plain
        title="Discord"
        sub={linked ?? undefined}
        trailing={
          linked ? (
            <Button variant="secondary" size="s" loading={unlink.isPending} onPress={() => unlink.mutate({})}>
              Unlink
            </Button>
          ) : (
            <Button variant="secondary" size="s" loading={opening || link.isPending} onPress={() => void open()}>
              Link
            </Button>
          )
        }
      />
    </Group>
  );
}
