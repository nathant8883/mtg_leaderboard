import { router, Stack } from 'expo-router';

import { NightForm } from '@/features/nights/NightForm';
import { NightMissingError, useNight } from '@/features/nights/queries';
import { makeStyles } from '@/theme';
import { Button, EmptyState, Loading, Screen } from '@/ui';

/** A night's details to change, once it has loaded. */
export function NightEdit({ nightId }: { nightId: string }) {
  const styles = useStyles();
  const query = useNight(nightId);
  if (query.data) return <NightForm night={query.data} />;
  return (
    <>
      <Stack.Screen options={{ title: 'Edit night' }} />
      <Screen>
        {query.isPending ? (
          <Loading />
        ) : query.error instanceof NightMissingError ? (
          <EmptyState icon="calendar" title="Night not found" style={styles.empty}>
            <Button size="s" onPress={() => router.replace('/events')}>
              Events
            </Button>
          </EmptyState>
        ) : (
          <EmptyState icon="calendar" title="Night didn't load" style={styles.empty}>
            <Button size="s" onPress={() => void query.refetch()}>
              Try again
            </Button>
          </EmptyState>
        )}
      </Screen>
    </>
  );
}

const useStyles = makeStyles(({ space }) => ({
  empty: { marginTop: space[4] },
}));
