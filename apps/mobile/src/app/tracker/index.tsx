import { router, useLocalSearchParams } from 'expo-router';

import { TrackerSession, type TrackerMode } from '@/features/tracker/TrackerSession';

const MODES: readonly TrackerMode[] = ['new', 'quick', 'resume'];

export default function TrackerScreen() {
  const { mode } = useLocalSearchParams<{ mode?: string }>();
  const resolved: TrackerMode = MODES.includes(mode as TrackerMode) ? (mode as TrackerMode) : 'new';

  const close = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  return <TrackerSession key={resolved} mode={resolved} onClose={close} />;
}
