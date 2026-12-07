/**
 * Placeholder for a season's recap (Me team): a plain titled page. `season` is the season's
 * number, 0 for the Founder's Season. The full-bleed recap (placing, three figures, top
 * deck, Share) replaces this file's contents; `seasonsGetSeasonRecapOptions` has its data.
 */
import { seasonName } from '@podpal/core';
import { Stack, useLocalSearchParams } from 'expo-router';

import { makeStyles } from '@/theme';
import { Screen, Text } from '@/ui';

export default function SeasonRecapScreen() {
  const styles = useStyles();
  const { season } = useLocalSearchParams<{ season: string }>();
  const number = Number.parseInt(season ?? '', 10);

  return (
    <Screen contentStyle={styles.content}>
      <Stack.Screen options={{ title: 'Recap' }} />
      {Number.isNaN(number) ? null : <Text variant="displayM">{seasonName(number)}</Text>}
    </Screen>
  );
}

const useStyles = makeStyles(({ space }) => ({
  content: { paddingTop: space[4] },
}));
