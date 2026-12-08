/** Settings' Notifications switch and the linked Discord account. */
import { discordUnlinkMutation } from '@podpal/api-client/query';
import { useMutation } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { apiErrorMessage } from '@/features/manage/apiError';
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

/** The player's linked Discord account with Unlink; nothing when there is none. */
export function DiscordAccount() {
  const { player, refreshPlayer } = useAuth();
  const unlink = useMutation({
    ...discordUnlinkMutation(),
    onSuccess: () => refreshPlayer(),
    onError: (error) => showToast(apiErrorMessage(error, "Couldn't unlink Discord")),
  });

  if (!player?.discord_username) return null;
  return (
    <Group>
      <Row
        plain
        title="Discord"
        sub={player.discord_username}
        trailing={
          <Button variant="secondary" size="s" loading={unlink.isPending} onPress={() => unlink.mutate({})}>
            Unlink
          </Button>
        }
      />
    </Group>
  );
}
