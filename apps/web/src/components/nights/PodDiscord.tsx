import { useCallback, useEffect, useState } from 'react';

import { discordApi, type DiscordChannel, type DiscordPodStatus } from '../../services/api';
import { Button, Group, Icon, Loading, Row, Sheet, showToast } from '../../ui';
import { apiDetail } from '../home/apiDetail';

export interface PodDiscordProps {
  podId: string;
  /** Open the channel picker as soon as the pod shows as connected (back from adding the bot). */
  pick?: boolean;
  /** The picker was opened for `pick`. */
  onPicked?: () => void;
}

/**
 * The pod's Discord, for its admins: Connect sends them to Discord to add the bot; once it's in,
 * the row names the server with Disconnect, and the channel has a row of its own. Nothing when
 * the server has no Discord application.
 */
export function PodDiscord({ podId, pick, onPicked }: PodDiscordProps) {
  const [status, setStatus] = useState<DiscordPodStatus | null>(null);
  const [channels, setChannels] = useState<DiscordChannel[] | null>(null);
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let stale = false;
    setStatus(null);
    discordApi
      .getPod(podId)
      .then((answer) => {
        if (!stale) setStatus(answer);
      })
      .catch((err) => console.error('Error loading Discord:', err));
    return () => {
      stale = true;
    };
  }, [podId]);

  const openPicker = useCallback(() => {
    setPicking(true);
    setChannels(null);
    discordApi
      .channels(podId)
      .then(setChannels)
      .catch((err) => {
        console.error('Error loading channels:', err);
        setChannels([]);
        showToast("Couldn't load the channels");
      });
  }, [podId]);

  const connected = Boolean(status?.connected);
  useEffect(() => {
    if (pick && connected) {
      openPicker();
      onPicked?.();
    }
  }, [pick, connected, openPicker, onPicked]);

  if (!status?.available) return null;

  const connect = async () => {
    setBusy(true);
    try {
      const { url } = await discordApi.connectUrl(podId);
      window.location.assign(url);
    } catch (err) {
      console.error('Error connecting Discord:', err);
      showToast(apiDetail(err) ?? "Couldn't connect Discord");
      setBusy(false);
    }
  };

  const choose = async (channel: DiscordChannel) => {
    setBusy(true);
    try {
      setStatus(await discordApi.setChannel(podId, channel.id));
      setPicking(false);
    } catch (err) {
      console.error('Error setting the channel:', err);
      showToast(apiDetail(err) ?? "Couldn't set the channel");
    } finally {
      setBusy(false);
    }
  };

  const disconnect = async () => {
    setBusy(true);
    try {
      setStatus(await discordApi.disconnect(podId));
      setPicking(false);
      showToast('Discord disconnected');
    } catch (err) {
      console.error('Error disconnecting Discord:', err);
      showToast(apiDetail(err) ?? "Couldn't disconnect Discord");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Group className="mt-3.5">
        <Row
          className="admin-setting"
          leading={<Icon name="link" size={20} className="admin-lead" />}
          title="Discord"
          sub={status.connected ? status.guild_name : undefined}
          actions={
            <Button variant="secondary" size="s" onClick={status.connected ? disconnect : connect} disabled={busy}>
              {status.connected ? 'Disconnect' : 'Connect'}
            </Button>
          }
        />
        {status.connected ? (
          <Row
            className="admin-setting"
            leading={<Icon name="list" size={20} className="admin-lead" />}
            title="Channel"
            value={status.channel_name ? `#${status.channel_name}` : undefined}
            chevron
            onClick={openPicker}
          />
        ) : null}
      </Group>

      <Sheet open={picking} onClose={() => setPicking(false)} title="Channel">
        {channels === null ? (
          <Loading />
        ) : (
          channels.map((channel) => (
            <Row
              key={channel.id}
              flush
              title={`#${channel.name}`}
              trailing={channel.id === status.channel_id ? <Icon name="check" size={20} className="flex-none text-accent" /> : undefined}
              aria-current={channel.id === status.channel_id ? 'true' : undefined}
              disabled={busy}
              onClick={() => choose(channel)}
            />
          ))
        )}
      </Sheet>
    </>
  );
}
