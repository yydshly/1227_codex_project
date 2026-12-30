// An older root-scoped game worker used to serve index.html for all
// navigations. Relinquish this scope while preserving its local saves.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (ev) => ev.waitUntil(self.registration.unregister()))
