import { router, Stack } from 'expo-router';

import { NewPodForm } from '@/features/manage/pods/PodForm';
import { Screen } from '@/ui';

/** New pod as a page: the form the New pod sheet holds. */
export default function NewPodScreen() {
  return (
    <>
      <Stack.Screen options={{ title: 'New pod' }} />
      <Screen form>
        <NewPodForm autoFocus onCreated={() => router.dismissTo('/')} />
      </Screen>
    </>
  );
}
