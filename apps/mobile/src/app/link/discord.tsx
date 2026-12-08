import { useLocalSearchParams } from 'expo-router';

import { DiscordLink } from '@/features/nights/DiscordLink';

/** `podpal://link/discord?t=…`, from the Pod Pal bot in Discord. */
export default function DiscordLinkRoute() {
  const { t } = useLocalSearchParams<{ t?: string }>();
  return <DiscordLink token={t ?? ''} />;
}
