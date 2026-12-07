import { router, useLocalSearchParams } from 'expo-router';

import { EventMatchSession } from '@/features/events/match/EventMatchSession';

export default function EventMatchScreen() {
  const { eventId, podIndex } = useLocalSearchParams<{ eventId: string; podIndex: string }>();
  const index = Number.parseInt(podIndex ?? '', 10);

  const close = () => {
    if (router.canGoBack()) router.back();
    else router.replace({ pathname: '/events/[eventId]', params: { eventId } });
  };

  return (
    <EventMatchSession
      key={`${eventId}-${podIndex}`}
      eventId={eventId}
      podIndex={Number.isNaN(index) ? -1 : index}
      onClose={close}
    />
  );
}
