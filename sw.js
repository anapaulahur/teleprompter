// Opens without a connection: the newest copy when online, the last one when not.
const FILES = ['./', 'teleprompter.css', 'teleprompter.js', 'camera.js', 'awake.mp4', 'icon.png', 'manifest.webmanifest'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open('tp').then(c => c.addAll(FILES))); });
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { if (r.status === 200) { const copy = r.clone(); caches.open('tp').then(c => c.put(e.request, copy)); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
