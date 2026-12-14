import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { useLandscapeScreen } from '@/features/tracker/orientation';
import { TrackerSession, type TrackerMode } from '@/features/tracker/TrackerSession';
import { useTheme } from '@/theme';

const MODES: readonly TrackerMode[] = ['new', 'quick', 'resume'];

export default function TrackerScreen() {
  const { mode } = useLocalSearchParams<{ mode?: string }>();
  const resolved: TrackerMode = MODES.includes(mode as TrackerMode) ? (mode as TrackerMode) : 'new';
  const { colors } = useTheme();
  const { ready, leave } = useLandscapeScreen();

  const close = () =>
    leave(() => {
      if (router.canGoBack()) router.back();
      else router.replace('/');
    });

  if (!ready) return <View style={{ flex: 1, backgroundColor: colors.bgCanvas }} />;
  return <TrackerSession key={resolved} mode={resolved} onClose={close} />;
}
