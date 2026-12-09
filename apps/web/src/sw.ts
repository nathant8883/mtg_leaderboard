/// <reference lib="webworker" />
/**
 * The app's service worker (vite-plugin-pwa, injectManifest). The caching is what the plugin's
 * generateSW made from vite.config.ts before: the precached shell, the SPA fallback, the same
 * runtime routes; it waits for the app's Update (SKIP_WAITING) and does not claim open pages.
 * On top of that: push notifications, and opening the night (or any url) a notification is for.
 */
import { CacheableResponsePlugin } from 'workbox-cacheable-response';
import { setCacheNameDetails } from 'workbox-core';
import { ExpirationPlugin } from 'workbox-expiration';
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute, type PrecacheEntry } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { NetworkFirst, NetworkOnly } from 'workbox-strategies';

import { APP_VERSION } from './version';

declare let self: ServiceWorkerGlobalScope & { __WB_MANIFEST: (string | PrecacheEntry)[] };

// Version-based cache naming
setCacheNameDetails({ prefix: `pod-pal-v${APP_VERSION}` });

// registerType 'prompt': the new worker waits until the app says to go ahead
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

// The app shell
precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();

// Every page address opens the shell; the API is never a page
registerRoute(new NavigationRoute(createHandlerBoundToURL('index.html'), { denylist: [/^\/api\//] }));

// Auth must never be cached (OAuth redirects)
registerRoute(({ url }) => url.pathname.startsWith('/api/auth'), new NetworkOnly(), 'GET');

// Decklists: always fresh, and never kept on the device (hidden lists are owner-only)
registerRoute(({ url }) => /^\/api\/decks\/[^/]+\/decklist/.test(url.pathname), new NetworkOnly(), 'GET');

// Players and decks: the server's answer whenever there is one, so the app's own saved data
// (services/queryCache) is refreshed with what is current; the copy kept here answers offline
registerRoute(
  ({ url }) => url.pathname.startsWith('/api/players'),
  new NetworkFirst({
    cacheName: 'api-players-cache',
    plugins: [new ExpirationPlugin({ maxEntries: 50, maxAgeSeconds: 60 * 60 * 24 }), new CacheableResponsePlugin({ statuses: [0, 200] })],
  }),
  'GET',
);

registerRoute(
  ({ url }) => url.pathname.startsWith('/api/decks'),
  new NetworkFirst({
    cacheName: 'api-decks-cache',
    plugins: [new ExpirationPlugin({ maxEntries: 100, maxAgeSeconds: 60 * 60 * 24 }), new CacheableResponsePlugin({ statuses: [0, 200] })],
  }),
  'GET',
);

// ─── Push ───────────────────────────────────────────────────────

interface PushMessage {
  title?: string;
  body?: string;
  /** A path in the app, such as /events/nights/<id>. */
  url?: string;
}

self.addEventListener('push', (event) => {
  let message: PushMessage = {};
  try {
    message = (event.data?.json() as PushMessage | null) ?? {};
  } catch {
    message = { body: event.data?.text() };
  }
  event.waitUntil(
    self.registration.showNotification(message.title || 'Pod Pal', {
      body: message.body,
      icon: '/icons/icon-192x192.png',
      badge: '/icons/icon-192x192.png',
      data: { url: message.url || '/' },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const path = (event.notification.data as { url?: string } | null)?.url || '/';
  const url = new URL(path, self.location.origin).href;

  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const open = windows.find((client) => new URL(client.url).origin === self.location.origin);
      if (open) {
        const focused = await open.focus();
        try {
          // A page this worker doesn't control can't be navigated from here: open a window instead
          if (await focused.navigate(url)) return;
        } catch {
          // Falls through to a new window
        }
      }
      await self.clients.openWindow(url);
    })(),
  );
});
