/* Registers the instant-load service worker and redraws when it brings fresher data.
   <script src="sw-client.js" data-sw="/sw.js"></script>; the app sets window.appRefresh(url, kind) to redraw.
   A page change (new deploy) applies on the next open, so nothing jumps while you use it. */
(() => {
  if (!('serviceWorker' in navigator) || location.protocol !== 'https:') return;
  const me = document.currentScript, url = (me && me.dataset.sw) || '/sw.js';
  navigator.serviceWorker.register(url).catch(() => {});
  let t = 0, urls = new Set();
  navigator.serviceWorker.addEventListener('message', e => {
    const m = e.data || {};
    if (m.type === 'sw-auth' && me && me.dataset.login) { location.href = me.dataset.login; return; }
    if (m.type === 'sw-update' && m.kind === 'page' && me && me.dataset.pageRefresh && !document.hidden) { location.reload(); return; }
    // a newer version arrived and the saved copy never finished starting (e.g. a broken deploy was saved): reload once
    if (m.type === 'sw-update' && m.kind === 'page' && !window.__appOk) {
      let done = false; try { done = sessionStorage.getItem('sw-healed') === '1'; sessionStorage.setItem('sw-healed', '1'); } catch (_) {}
      if (!done) { location.reload(); return; }
    }
    if (m.type !== 'sw-update' || m.kind !== 'data') return;
    urls.add(m.url); clearTimeout(t);
    t = setTimeout(() => { const list = [...urls]; urls.clear(); if (typeof window.appRefresh === 'function') list.forEach(u => window.appRefresh(u)); }, 120);
  });
})();
