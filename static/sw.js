/* box: instant-load service worker (source: Ops/tools/sw) */
self.CONFIG = {"name": "box", "shell": ["./"], "api": ["https://34-60-66-205.sslip.io/api/"], "skip": ["https://34-60-66-205.sslip.io/api/pair", "https://34-60-66-205.sslip.io/api/auth"], "origins": ["https://34-60-66-205.sslip.io"]};
/* Instant-load service worker shared by every app (2026-12-25).
   Each app's sw.js starts with its own CONFIG, then this file.
   - The app opens from the copy on this device (pages, styles, scripts, the last data) without waiting for the network.
   - In the background it fetches the fresh copy; when data or a page changed it tells the open page
     ({type: 'sw-update', url, kind}) so the page can redraw. A signed-out answer posts {type: 'sw-auth'}.
   - Never cached: anything that is not GET, sign-in/out, live streams, and the paths in CONFIG.skip.
   CONFIG = { name, shell: [urls to keep ready], api: [path prefixes that are data], skip: [path prefixes], origins: [extra origins], max } */
const C = Object.assign({ name: 'app', shell: [], api: ['/api/'], skip: [], origins: [], max: 600 }, self.CONFIG || {});
const CACHE = `${C.name}-instant-v2`;   // bump to drop every saved copy on all devices (v2: after the broken Box deploy, 2026-12-25)
const SCOPE = new URL(self.registration ? self.registration.scope : self.location.href);

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(C.shell.map(u => c.add(new Request(new URL(u, SCOPE), { credentials: 'include' })).catch(() => {})))));
  self.skipWaiting();
});
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith(C.name + '-') && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

const isApi = u => C.api.some(p => u.pathname.startsWith(p) || u.href.startsWith(p));
const skipped = u => /\/(login|logout)\b/.test(u.pathname) || C.skip.some(p => u.pathname.startsWith(p) || u.href.startsWith(p));

async function trim(cache) {
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - C.max; i++) await cache.delete(keys[i]);
}
async function tell(msg) {
  for (const c of await self.clients.matchAll({ type: 'window', includeUncontrolled: true })) c.postMessage(msg);
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || req.headers.has('range')) return;
  const u = new URL(req.url);
  const sameOrigin = u.origin === SCOPE.origin;
  if (!sameOrigin && !C.origins.some(o => u.origin === o)) return;
  if (skipped(u) || (req.headers.get('accept') || '').includes('text/event-stream')) return;
  const data = isApi(u), page = req.mode === 'navigate';
  const key = page ? new Request(u.origin + u.pathname) : req;          // one copy per page, whatever the #hash/query
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(key);
    const fresh = fetch(req).then(async res => {
      if (res.status === 401 || res.status === 403) { if (data) tell({ type: 'sw-auth', url: u.href }); return res; }
      if (!res.ok || res.redirected || res.type === 'opaqueredirect') return res;
      if (data || page) {
        const body = await res.clone().text();
        const old = hit ? await hit.clone().text() : null;
        await cache.put(key, res.clone());
        if (hit && old !== body) tell({ type: 'sw-update', url: u.href, kind: page ? 'page' : 'data' });
      } else {
        await cache.put(key, res.clone());
      }
      trim(cache);
      return res;
    }).catch(() => hit || Response.error());
    if (hit) { e.waitUntil(fresh.catch(() => {})); return hit; }        // instant: the saved copy now, fresh one later
    return fresh;
  })());
});
