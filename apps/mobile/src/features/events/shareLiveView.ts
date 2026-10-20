/**
 * The TV live view stays on the web; the app shares its link. Built on
 * API_URL so staging builds share the staging site.
 */
import { Share } from 'react-native';

import { liveViewUrl } from '@/features/events/eventLogic';
import { API_URL } from '@/lib/config';

export function shareLiveView(event: { id: string; name: string }): void {
  // The link goes in `message` alone: iOS would show `url` and `message` twice
  Share.share({ message: liveViewUrl(API_URL, event.id) }, { subject: event.name }).catch(() => {});
}
