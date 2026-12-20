// Always the newest copy when online, the last one when not. One copy per file, whatever the ?v= in its address.
const FILES = ['./', 'teleprompter.css', 'teleprompter.js', 'camera.js', 'awake.mp4', 'icon.png', 'manifest.webmanifest'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open('tp').then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))); });
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || e.request.headers.has('range')) return;
  const key = u.origin + u.pathname;
  e.respondWith(fetch(e.request.url, { cache: 'no-cache' }).then(r => { if (r.status === 200) { const copy = r.clone(); e.waitUntil(caches.open('tp').then(c => c.put(key, copy))); } return r; }).catch(() => caches.match(key)));
});
