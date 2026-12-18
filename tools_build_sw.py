import os, hashlib, json
root = os.path.dirname(os.path.abspath(__file__))
files = []
for d, _, fs in os.walk(root):
    if '/.git' in d: continue
    for f in fs:
        p = os.path.relpath(os.path.join(d, f), root)
        if p.startswith(('.', '_')) or p in ('sw.js', 'tools_build_sw.py', 'README.md', 'LICENSE-SAMPLES.md') or p.endswith('.py'): continue
        files.append(p)
files.sort()
h = hashlib.sha1()
for p in files: h.update(open(os.path.join(root, p), 'rb').read())
ver = h.hexdigest()[:10]
assets = ['./'] + files
sw = f"""// LATIDO · service worker (generado por tools_build_sw.py) — funciona sin conexión
const V = 'latido-{ver}';
const ASSETS = {json.dumps(assets)};
self.addEventListener('install', e => {{ e.waitUntil(caches.open(V).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting())); }});
self.addEventListener('activate', e => {{ e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())); }});
self.addEventListener('fetch', e => {{
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.match(e.request, {{ ignoreSearch: true }}).then(r => r || fetch(e.request).then(res => {{
    if (res.ok && new URL(e.request.url).origin === location.origin) {{ const c = res.clone(); caches.open(V).then(x => x.put(e.request, c)); }}
    return res;
  }})).catch(() => caches.match('./')));
}});
"""
open(os.path.join(root, 'sw.js'), 'w').write(sw)
print('sw version', ver, len(assets), 'assets')
