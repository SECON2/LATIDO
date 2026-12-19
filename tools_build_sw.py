import os, hashlib, json
root = os.path.dirname(os.path.abspath(__file__))
files = []
for d, _, fs in os.walk(root):
    if '/.git' in d: continue
    for f in fs:
        p = os.path.relpath(os.path.join(d, f), root)
        if p.startswith(('.', '_', 'tools/', 'assets/snd/')) or p in ('sw.js', 'tools_build_sw.py', 'README.md', 'LICENSE-SAMPLES.md') or p.endswith('.py'): continue
        files.append(p)
files.sort()
h = hashlib.sha1()
for p in files: h.update(open(os.path.join(root, p), 'rb').read())
ver = h.hexdigest()[:10]
assets = ['./'] + files
sw = f"""// LATIDO · service worker (generado por tools_build_sw.py) — funciona sin conexión
const V = 'latido-{ver}';
const ASSETS = {json.dumps(assets)};
// los sonidos (assets/snd) son inmutables (llevan hash en el nombre): caché propia que sobrevive a las actualizaciones
const SND = 'latido-snd';
// instala saltándose la caché HTTP (si no, podría guardar archivos viejos)
self.addEventListener('install', e => {{ e.waitUntil(caches.open(V).then(c => c.addAll(ASSETS.map(u => new Request(u, {{ cache: 'reload' }})))).then(() => self.skipWaiting())); }});
// al activar una versión nueva: borra la vieja y recarga las ventanas abiertas para que se vea ya
self.addEventListener('activate', e => {{ e.waitUntil((async () => {{
  const old = (await caches.keys()).filter(k => k !== V && k !== SND);
  await Promise.all(old.map(k => caches.delete(k)));
  await self.clients.claim();
  if (!old.length) return;
  for (const c of await self.clients.matchAll({{ type: 'window' }})) {{
    c.postMessage('reload');
    if (c.navigate) c.navigate(c.url).catch(() => {{ }});
  }}
}})()); }});
self.addEventListener('fetch', e => {{
  if (e.request.method !== 'GET') return;
  if (e.request.url.includes('/assets/snd/')) {{
    e.respondWith(caches.open(SND).then(c => c.match(e.request).then(r => r || fetch(e.request).then(res => {{ if (res.ok) c.put(e.request, res.clone()); return res; }}))));
    return;
  }}
  e.respondWith(caches.match(e.request, {{ ignoreSearch: true }}).then(r => r || fetch(e.request).then(res => {{
    if (res.ok && new URL(e.request.url).origin === location.origin) {{ const c = res.clone(); caches.open(V).then(x => x.put(e.request, c)); }}
    return res;
  }})).catch(() => caches.match('./')));
}});
"""
open(os.path.join(root, 'sw.js'), 'w').write(sw)
print('sw version', ver, len(assets), 'assets')
