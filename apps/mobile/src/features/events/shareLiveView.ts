/**
 * The TV live view stays on the web; the app shares its link. Built on
 * API_URL so staging builds share the staging site.
 */
import * as Clipboard from 'expo-clipboard';
import { Share } from 'react-native';

import { liveViewUrl } from '@/features/events/eventLogic';
import { API_URL } from '@/lib/config';

export type ShareOutcome = 'shared' | 'copied' | 'failed';

/**
 * Hands the live view's link to the platform's share sheet. Where there is none, or it refuses,
 * the link is copied instead. The caller says what happened: nothing after a share or a dismissed
 * sheet, a toast after a copy.
 */
export async function shareLiveView(event: { id: string; name: string }): Promise<ShareOutcome> {
  const url = liveViewUrl(API_URL, event.id);
  try {
    // The link goes in `message` alone: iOS would show `url` and `message` twice
    await Share.share({ message: url }, { subject: event.name });
    return 'shared';
  } catch {
    try {
      await Clipboard.setStringAsync(url);
      return 'copied';
    } catch {
      return 'failed';
    }
  }
}
