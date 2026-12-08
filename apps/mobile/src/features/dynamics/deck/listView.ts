/** How the player last chose to show, group and sort a list, kept on the device. */
import { normalizeDecklistView, type DecklistView } from '@podpal/core';
import Storage from 'expo-sqlite/kv-store';

const LIST_VIEW_KEY = 'podpal_decklist_view';

export function loadListView(): DecklistView {
  try {
    return normalizeDecklistView(JSON.parse(Storage.getItemSync(LIST_VIEW_KEY) || '{}'));
  } catch {
    return normalizeDecklistView(null);
  }
}

export function saveListView(view: DecklistView): void {
  // Without storage the choice lasts as long as the page
  Storage.setItemAsync(LIST_VIEW_KEY, JSON.stringify(view)).catch(() => {});
}
