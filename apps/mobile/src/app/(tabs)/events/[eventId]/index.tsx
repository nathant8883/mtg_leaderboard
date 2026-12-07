import { useLocalSearchParams } from 'expo-router';

import { EventDashboard } from '@/features/events/dashboard/EventDashboard';

export default function EventScreen() {
  const { eventId } = useLocalSearchParams<{ eventId: string }>();
  return <EventDashboard key={eventId} eventId={eventId} />;
}
