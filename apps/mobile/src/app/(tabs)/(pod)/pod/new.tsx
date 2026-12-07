import { router, Stack } from 'expo-router';

import { FormScroll } from '@/features/manage/parts';
import { NewPodForm } from '@/features/manage/pods/PodForm';

/** New pod as a page: the form the New pod sheet holds. */
export default function NewPodScreen() {
  return (
    <>
      <Stack.Screen options={{ title: 'New pod' }} />
      <FormScroll>
        <NewPodForm autoFocus onCreated={() => router.dismissTo('/')} />
      </FormScroll>
    </>
  );
}
