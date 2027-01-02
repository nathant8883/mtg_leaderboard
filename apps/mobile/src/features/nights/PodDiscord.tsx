/**
 * A pod's Discord, on its Settings tab (admins): connect a server, choose the channel its game
 * nights are posted in, disconnect. Nothing when the server has no Discord bot set up.
 */
import { discordConnectUrl } from '@podpal/api-client';
import { router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';

import { LeadIcon, SettingValue } from '@/features/admin/parts';
import { apiErrorMessage } from '@/features/manage/apiError';
import { discordReturn, type DiscordConnectResult } from '@/features/nights/nightLogic';
import { useDiscordChannels, useDiscordMutations, usePodDiscord } from '@/features/nights/queries';
import { useTheme } from '@/theme';
import { Button, Group, Icon, Loading, Row, Sheet, showToast, Text } from '@/ui';

/** The device's timezone: the pod reads times typed in Discord in it. */
function deviceTimezone(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;
  } catch {
    return undefined;
  }
}

export function PodDiscord({ podId, style }: { podId: string; style?: StyleProp<ViewStyle> }) {
  const { colors, size } = useTheme();
  const status = usePodDiscord(podId);
  const { setChannel, disconnect } = useDiscordMutations(podId);
  // Back from Discord with the app reopened on this page (it was closed meanwhile)
  const { discord } = useLocalSearchParams<{ discord?: string }>();
  const [picking, setPicking] = useState(discord === 'connected');
  const [connecting, setConnecting] = useState(false);
  const channels = useDiscordChannels(podId, picking);

  const settle = (result: DiscordConnectResult) => {
    void status.refetch();
    if (result === 'connected') setPicking(true);
    else if (result === 'failed') showToast("Couldn't connect Discord");
  };

  useEffect(() => {
    if (!discord) return;
    router.setParams({ discord: undefined });
    if (discord !== 'connected' && discord !== 'cancelled') showToast("Couldn't connect Discord");
  }, [discord]);

  if (!status.data?.available) return null;
  const pod = status.data;

  const connect = async () => {
    setConnecting(true);
    try {
      const { data } = await discordConnectUrl({
        path: { pod_id: podId },
        query: { return_to: 'app', timezone: deviceTimezone() },
        throwOnError: true,
      });
      const back = await WebBrowser.openAuthSessionAsync(data.url, `podpal://pod/${podId}`);
      const read = back.type === 'success' ? discordReturn(back.url) : null;
      settle(read?.result ?? 'cancelled');
    } catch (error) {
      showToast(apiErrorMessage(error, "Couldn't connect Discord"));
    } finally {
      setConnecting(false);
    }
  };

  const choose = (channelId: string) =>
    setChannel.mutate(
      { path: { pod_id: podId }, body: { channel_id: channelId } },
      {
        onSuccess: () => setPicking(false),
        onError: (error) => showToast(apiErrorMessage(error, "Couldn't set the channel")),
      },
    );

  const leave = () =>
    disconnect.mutate({ path: { pod_id: podId } }, { onError: (error) => showToast(apiErrorMessage(error, "Couldn't disconnect Discord")) });

  return (
    <>
      <Group style={style}>
        <Row
          minHeight={52}
          leading={<LeadIcon name="link" />}
          title="Discord"
          sub={pod.connected ? (pod.guild_name ?? undefined) : undefined}
          trailing={
            pod.connected ? (
              <Button size="s" variant="secondary" onPress={leave} disabled={disconnect.isPending} accessibilityLabel="Disconnect Discord">
                Disconnect
              </Button>
            ) : (
              <Button size="s" variant="secondary" onPress={() => void connect()} disabled={connecting} accessibilityLabel="Connect Discord">
                Connect
              </Button>
            )
          }
        />
        {pod.connected ? (
          <Row
            minHeight={52}
            leading={<LeadIcon name="list" />}
            title="Channel"
            trailing={<SettingValue>{pod.channel_name ? `#${pod.channel_name}` : null}</SettingValue>}
            chevron
            onPress={() => setPicking(true)}
          />
        ) : null}
      </Group>

      <Sheet open={picking} onClose={() => setPicking(false)} title="Channel">
        {channels.isPending ? (
          <Loading />
        ) : channels.isError ? (
          <Text color="textSecondary">Channels didn&apos;t load</Text>
        ) : (
          <Group plain>
            {channels.data.map((channel) => (
              <Row
                key={channel.id}
                flush
                title={`#${channel.name}`}
                disabled={setChannel.isPending}
                trailing={channel.id === pod.channel_id ? <Icon name="check" size={size.iconS} color={colors.accent} /> : undefined}
                accessibilityLabel={channel.id === pod.channel_id ? `${channel.name}, chosen` : channel.name}
                onPress={() => choose(channel.id)}
              />
            ))}
          </Group>
        )}
      </Sheet>
    </>
  );
}
