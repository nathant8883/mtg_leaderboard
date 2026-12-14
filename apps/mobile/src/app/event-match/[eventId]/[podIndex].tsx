import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { EventMatchSession } from '@/features/events/match/EventMatchSession';
import { useLandscapeScreen } from '@/features/tracker/orientation';
import { useTheme } from '@/theme';

export default function EventMatchScreen() {
  const { eventId, podIndex } = useLocalSearchParams<{ eventId: string; podIndex: string }>();
  const index = Number.parseInt(podIndex ?? '', 10);
  const { colors } = useTheme();
  const { ready, leave } = useLandscapeScreen();

  const close = () =>
    leave(() => {
      if (router.canGoBack()) router.back();
      else router.replace({ pathname: '/events/[eventId]', params: { eventId } });
    });

  if (!ready) return <View style={{ flex: 1, backgroundColor: colors.bgCanvas }} />;
  return (
    <EventMatchSession
      key={`${eventId}-${podIndex}`}
      eventId={eventId}
      podIndex={Number.isNaN(index) ? -1 : index}
      onClose={close}
    />
  );
}
