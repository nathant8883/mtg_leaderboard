import { finishedForHome, nightForHome } from '@podpal/core';
import { space } from '@podpal/tokens';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { NightCard } from '@/features/nights/NightCard';
import { usePodNights } from '@/features/nights/queries';
import { Section } from '@/ui';

/** Home's game nights: the one on now, or the next one, with the player's answer; and one just finished, through the day after. */
export function HomeNight({ podId, myId, style }: { podId: string | null | undefined; myId?: string | null; style?: StyleProp<ViewStyle> }) {
  const nights = usePodNights(podId);
  const night = nightForHome(nights.data ?? []);
  const finished = finishedForHome(nights.data ?? []);
  if (!night && !finished) return null;
  return (
    <Section style={style} title="Game night" link={{ href: '/events', accessibilityLabel: 'Events' }}>
      {night ? <NightCard night={night} myId={myId} /> : null}
      {finished ? <NightCard night={finished} myId={myId} style={night ? styles.second : undefined} /> : null}
    </Section>
  );
}

const styles = StyleSheet.create({
  second: { marginTop: space[4] },
});
