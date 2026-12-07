/**
 * Placeholder for welcome (home team): what a signed-in player with no pod can do today, at
 * its own address and with no tab bar. Home (`(tabs)/(pod)/index.tsx`) still shows its own
 * no-pod state; sending such a player here is the home team's to wire. The mock's knot,
 * invite code and Quick game replace this file's contents.
 */
import { router } from 'expo-router';
import { View } from 'react-native';

import { usePendingCounts } from '@/features/manage/queries';
import { makeStyles } from '@/theme';
import { Button, Screen, Text, TopBar } from '@/ui';

export default function WelcomeScreen() {
  const styles = useStyles();
  const { pendingInvites } = usePendingCounts();

  return (
    <Screen scroll={false} edges={['top', 'left', 'right', 'bottom']} contentStyle={styles.content}>
      {router.canGoBack() ? <TopBar onBack={() => router.back()} /> : null}
      <View style={styles.middle}>
        <Text variant="displayXl" accessibilityRole="header">
          PodPal
        </Text>
      </View>
      <View style={styles.actions}>
        <Button icon="plus" href="/pod/new">
          Start a pod
        </Button>
        {pendingInvites > 0 ? (
          <Button variant="secondary" href="/invites">
            {pendingInvites === 1 ? '1 invite' : `${pendingInvites} invites`}
          </Button>
        ) : null}
        <Button variant="secondary" icon="bolt" onPress={() => router.push({ pathname: '/tracker', params: { mode: 'quick' } })}>
          Quick game
        </Button>
      </View>
    </Screen>
  );
}

const useStyles = makeStyles(({ space }) => ({
  content: { paddingBottom: space[6] },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  actions: { gap: space[3] },
}));
