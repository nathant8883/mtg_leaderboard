export type ShareOutcome = 'shared' | 'copied' | 'dismissed' | 'failed';

/**
 * Hands a link to the platform's share sheet. Where there is none (most desktop browsers), or
 * it refuses, the link is copied instead. The caller says what happened: nothing after a share
 * or a dismissed sheet, a toast after a copy.
 */
export async function shareLink(link: { title: string; url: string }): Promise<ShareOutcome> {
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share(link);
      return 'shared';
    } catch (err) {
      // The person closed the sheet: that is an answer, not a failure
      if (err instanceof DOMException && err.name === 'AbortError') return 'dismissed';
    }
  }
  try {
    await navigator.clipboard.writeText(link.url);
    return 'copied';
  } catch {
    return 'failed';
  }
}
