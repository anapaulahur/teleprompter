// Always the newest copy when online, the last one when not. One copy per file, whatever the ?v= in its address.
const FILES = ['./', 'teleprompter.css', 'teleprompter.js', 'camera.js', 'awake.mp4', 'icon.png', 'manifest.webmanifest'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open('tp').then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))); });
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || e.request.headers.has('range')) return;
  const own = u.pathname.match(/\/save\/(t\d+)\/([^/]+)$/); if (own) { e.respondWith(take(own[1], own[2])); return; }
  const key = u.origin + u.pathname;
  e.respondWith(fetch(e.request.url, { cache: 'no-cache' }).then(r => { if (r.status === 200) { const copy = r.clone(); e.waitUntil(caches.open('tp').then(c => c.put(key, copy))); } return r; }).catch(() => caches.match(key)));
});
// save/<take>/<name>.mp4: a take from this phone, handed over as an ordinary download. It never leaves the phone.
function take(id, name) {
  return new Promise(done => {
    const gone = () => done(Response.redirect(self.registration.scope)), r = indexedDB.open('teleprompter', 1); r.onerror = gone;
    r.onsuccess = () => { try { const g = r.result.transaction('takes').objectStore('takes').get(id); g.onerror = gone; g.onsuccess = () => { r.result.close(); const t = g.result; if (!t) return gone(); done(new Response(t.blob, { headers: { 'Content-Type': t.blob.type.split(';')[0] || 'video/mp4', 'Content-Length': t.blob.size, 'Content-Disposition': `attachment; filename*=UTF-8''${name}` } })); }; } catch { gone(); } };
  });
}
