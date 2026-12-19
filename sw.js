// LATIDO · service worker (generado por tools_build_sw.py) — funciona sin conexión
const V = 'latido-c3ec3af258';
const ASSETS = ["./", "assets/fonts/manrope.woff2", "assets/fonts/syne.woff2", "assets/piano/33.mp3", "assets/piano/36.mp3", "assets/piano/39.mp3", "assets/piano/42.mp3", "assets/piano/45.mp3", "assets/piano/48.mp3", "assets/piano/51.mp3", "assets/piano/54.mp3", "assets/piano/57.mp3", "assets/piano/60.mp3", "assets/piano/63.mp3", "assets/piano/66.mp3", "assets/piano/69.mp3", "assets/piano/72.mp3", "assets/piano/75.mp3", "assets/piano/78.mp3", "assets/piano/81.mp3", "assets/piano/84.mp3", "assets/piano/87.mp3", "assets/piano/90.mp3", "assets/piano/93.mp3", "assets/piano/96.mp3", "assets/rhodes/40.mp3", "assets/rhodes/45.mp3", "assets/rhodes/50.mp3", "assets/rhodes/55.mp3", "assets/rhodes/59.mp3", "assets/rhodes/62.mp3", "assets/rhodes/65.mp3", "assets/rhodes/71.mp3", "assets/rhodes/76.mp3", "assets/rhodes/81.mp3", "assets/rhodes/86.mp3", "assets/rhodes/91.mp3", "assets/rhodes/96.mp3", "css/app.css", "icons/icon-180.png", "icons/icon-192.png", "icons/icon-512.png", "icons/icon-maskable-512.png", "index.html", "js/dsp.js", "js/engine.js", "js/export.js", "js/gen.js", "js/genres.js", "js/hum.js", "js/lib.js", "js/limiter.js", "js/main.js", "js/mp3w.js", "js/snd.js", "js/sounds.js", "js/taste.js", "js/ui.js", "js/unzip.js", "js/vendor/LAME-LICENSE.txt", "js/vendor/lame.min.js", "js/video.js", "js/zip.js", "manifest.webmanifest"];
// los sonidos (assets/snd) son inmutables (llevan hash en el nombre): caché propia que sobrevive a las actualizaciones
const SND = 'latido-snd';
// instala saltándose la caché HTTP (si no, podría guardar archivos viejos)
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(ASSETS.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())); });
// al activar una versión nueva: borra la vieja y recarga las ventanas abiertas para que se vea ya
self.addEventListener('activate', e => { e.waitUntil((async () => {
  const old = (await caches.keys()).filter(k => k !== V && k !== SND);
  await Promise.all(old.map(k => caches.delete(k)));
  await self.clients.claim();
  if (!old.length) return;
  for (const c of await self.clients.matchAll({ type: 'window' })) {
    c.postMessage('reload');
    if (c.navigate) c.navigate(c.url).catch(() => { });
  }
})()); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  if (e.request.url.includes('/assets/snd/')) {
    e.respondWith(caches.open(SND).then(c => c.match(e.request).then(r => r || fetch(e.request).then(res => { if (res.ok) c.put(e.request, res.clone()); return res; }))));
    return;
  }
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request).then(res => {
    if (res.ok && new URL(e.request.url).origin === location.origin) { const c = res.clone(); caches.open(V).then(x => x.put(e.request, c)); }
    return res;
  })).catch(() => caches.match('./')));
});
