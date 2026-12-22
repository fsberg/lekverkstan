// Manakeep service worker: appen och kortbilder finns kvar utan nät.
// Appens egna filer hämtas alltid från nätet först (så att uppdateringar syns direkt),
// bibliotek och kortbilder tas från cachen först.
const APP = 'lv-app-86', LIB = 'lv-lib-1', IMG = 'lv-img-2';
const SHELL = ['./', 'index.html', 'style.css', 'app.js', 'life.js', 'rules.js', 'tour.js', 'sets.js', 'start.js', 'backend.js', 'config.js', 'vendor/supabase-2.45.4.js', 'i18n.js', 'lang-en.js', 'icon-96.png', 'favicon-32.png', 'fonts/cinzel-latin.woff2', 'manifest.webmanifest'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(APP).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => ![APP, LIB, IMG, 'lv-rules'].includes(k)).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

async function trim(cache, max) {
  const keys = await cache.keys();
  for (const k of keys.slice(0, Math.max(0, keys.length - max))) await cache.delete(k);
}
async function cacheFirst(req, name, max, get = fetch) {
  const cache = await caches.open(name);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await get(req);
  if (res.ok || res.type === 'opaque') { cache.put(req, res.clone()); if (max) trim(cache, max); }
  return res;
}
async function networkFirst(req) {
  const cache = await caches.open(APP);
  try {
    const res = await fetch(req);
    if (res.ok) cache.put(req, res.clone());
    return res;
  } catch {
    return (await cache.match(req, { ignoreSearch: true })) || (req.mode === 'navigate' ? cache.match('index.html') : Response.error());
  }
}

// push-notiser: visa dem, och öppna rätt sida i appen vid tryck
self.addEventListener('push', e => {
  let m = {};
  try { m = e.data ? e.data.json() : {}; } catch { m = { body: e.data?.text() || '' }; }
  e.waitUntil(self.registration.showNotification(m.title || 'Manakeep', { body: m.body || '', icon: 'icon-192.png', badge: 'icon-96.png', tag: m.tag || undefined, data: { url: m.url || './' } }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = e.notification.data?.url || './';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const c = list.find(x => x.url.startsWith(self.registration.scope));
    if (c) { c.focus(); return c.navigate ? c.navigate(url).catch(() => {}) : null; }
    return self.clients.openWindow(url);
  }));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    if (url.pathname.includes('/api/')) return; // lokala serverns api
    // filer med versionsnummer (?v=…) ändras aldrig: ta dem direkt ur cachen, det gör starten snabb
    // direkt efter en uppdatering finns de bara under sitt namn utan versionsnummer (från install): använd dem utan nät
    if (url.searchParams.has('v')) e.respondWith(cacheFirst(req, APP).catch(async () => (await (await caches.open(APP)).match(req, { ignoreSearch: true })) || Response.error()));
    else e.respondWith(networkFirst(req));
  } else if (url.hostname === 'cdn.jsdelivr.net') {
    e.respondWith(cacheFirst(req, LIB));
  } else if (url.hostname === 'cards.scryfall.io') {
    // hämtas öppet (cors): annars räknar webbläsaren varje bild som flera MB av appens lagring
    e.respondWith(cacheFirst(req, IMG, 400, r => fetch(r.url, { mode: 'cors', credentials: 'omit' }).catch(() => fetch(r))));
  }
});
