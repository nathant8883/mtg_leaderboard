import { PageStack } from '@/ui';

export const unstable_settings = { anchor: 'index' };

/** The Events tab: the list, a new event, an event's page. A table's match is above the tabs (`/event-match/…`). */
export default function EventsLayout() {
  return <PageStack home="/events" />;
}
