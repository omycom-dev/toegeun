// 한 번 열면 다음부터 바로 열리게: 그림·소리는 저장해 두고, 화면과 편성표는 늘 새것을 먼저 본다
const V = 'toegeun-909b97db', CORE = ["./", "game.css?v=cec0f956", "game.js?v=3341a73c", "logo.webp?v=215ff01d", "skins.webp?v=f040808e", "atlas.webp?v=45efaa4f", "scene.webp?v=288ba83c", "bagel.woff2?v=e082dfb2", "jua.woff2?v=d154da5f"];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(V).then(c => c.addAll(CORE)).catch(() => {})); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('toegeun-') && n !== V).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url); if (r.method !== 'GET' || u.origin !== location.origin || r.headers.has('range')) return;
  const fresh = r.mode === 'navigate' || /show\.json$|\.html$/.test(u.pathname);
  e.respondWith(fresh ? fetch(r).then(x => { if (x.ok) { const y = x.clone(); caches.open(V).then(c => c.put(r, y)); } return x; }).catch(() => caches.match(r, { ignoreSearch: true }).then(x => x || caches.match('./'))) : caches.match(r).then(x => x || fetch(r).then(z => { if (z.ok && z.status === 200) { const y = z.clone(); caches.open(V).then(c => c.put(r, y)); } return z; })));
});
