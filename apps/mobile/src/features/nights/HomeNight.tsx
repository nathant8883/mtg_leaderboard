import { nightForHome } from '@podpal/core';
import type { StyleProp, ViewStyle } from 'react-native';

import { NightCard } from '@/features/nights/NightCard';
import { usePodNights } from '@/features/nights/queries';
import { Section } from '@/ui';

/** Home's game night: the one on now, or the next one, with the player's answer. Nothing when none is coming. */
export function HomeNight({ podId, myId, style }: { podId: string | null | undefined; myId?: string | null; style?: StyleProp<ViewStyle> }) {
  const nights = usePodNights(podId);
  const night = nightForHome(nights.data ?? []);
  if (!night) return null;
  return (
    <Section style={style} title="Game night" link={{ href: '/events', accessibilityLabel: 'Events' }}>
      <NightCard night={night} myId={myId} />
    </Section>
  );
}
