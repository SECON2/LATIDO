// LATIDO · lib.js — «Mis sonidos»: importa, analiza y guarda tus samples SOLO en este dispositivo (IndexedDB).
// Clasifica cada archivo (kick, caja/clap, hat, open, perc, 808) por nombre/carpeta y, si no basta, por su sonido.
// A los 808 les detecta la nota para afinarlos solos al tono del beat.
import { USER } from './sounds.js';
import { POOL } from './gen.js';
import { zipEntries } from './unzip.js';

export const CATS = ['kick', 'snare', 'hat', 'open', 'perc', 'bass', 'inst'];
export const CAT_NAMES = { kick: 'Kick', snare: 'Caja / Clap', hat: 'Hi-hat', open: 'Open hat', perc: 'Perc', bass: '808', inst: 'Notas y voces' };
const AUDIO = /\.(wav|wave|aif|aiff|aifc|mp3|m4a|aac|flac|caf|ogg)$/i;
const MAXLEN = { kick: 2.5, snare: 2.5, hat: 1.5, open: 3, perc: 2.5, bass: 6, inst: 6 };

// ── IndexedDB ──
let dbp = null;
function db() {
  return dbp || (dbp = new Promise((ok, ko) => {
    const r = indexedDB.open('latido-lib', 1);
    r.onupgradeneeded = () => { const d = r.result; d.createObjectStore('meta', { keyPath: 'id' }); d.createObjectStore('data'); };
    r.onsuccess = () => ok(r.result); r.onerror = () => { dbp = null; ko(r.error); };
  }));
}
async function run(stores, mode, fn) {
  const d = await db();
  return new Promise((ok, ko) => {
    const t = d.transaction(stores, mode); let res;
    fn(t, v => { res = v; });
    t.oncomplete = () => ok(res); t.onerror = () => ko(t.error); t.onabort = () => ko(t.error || new Error('abort'));
  });
}
const req = (r, set) => { r.onsuccess = () => set(r.result); };

export async function loadLibrary() {
  try {
    const list = await run(['meta'], 'readonly', (t, set) => req(t.objectStore('meta').getAll(), set));
    for (const k in USER) delete USER[k];
    for (const m of list || []) USER[m.id] = m;
  } catch (e) { console.warn('lib', e); }
  syncPool();
  return Object.keys(USER).length;
}
export function getBytes(id) { return run(['data'], 'readonly', (t, set) => req(t.objectStore('data').get(id), set)); }
export async function setCat(id, cat) {
  const m = USER[id]; if (!m) return;
  m.cat = cat;
  if (cat === 'bass' && m.root == null) m.root = 36;
  if (cat === 'inst' && m.rsrc !== 'inst' && m.rsrc !== 'user') { // al pasarlo a instrumento, se vuelve a detectar su nota con el rango de una melodía
    try { const a = analyze(await decode((await getBytes(id)).slice(0))); if (a) { instPitch(a); Object.assign(m, rootOf(a, m.n, 'inst')); } } catch (e) { m.root = 60; m.rsrc = 'none'; }
  }
  await run(['meta'], 'readwrite', t => t.objectStore('meta').put(m)); syncPool();
}
// corrige la nota de un 808 (clase de nota 0-11), manteniendo la octava más cercana
export async function setRoot(id, pc) {
  const m = USER[id]; if (!m) return;
  const r = Math.round(m.root ?? (m.cat === 'inst' ? 60 : 36)); let best = r;
  for (let c = r - 6; c <= r + 6; c++) if (((c % 12) + 12) % 12 === pc) { best = c; break; }
  m.root = best; m.rsrc = 'user';
  await run(['meta'], 'readwrite', t => t.objectStore('meta').put(m));
}
export async function removeSamples(ids) {
  await run(['meta', 'data'], 'readwrite', t => { for (const id of ids) { t.objectStore('meta').delete(id); t.objectStore('data').delete(id); } });
  for (const id of ids) delete USER[id];
  syncPool();
}
// copia de seguridad: guarda un sonido tal cual (metadatos + bytes originales)
export async function putSample(m, bytes) {
  await run(['meta', 'data'], 'readwrite', t => { t.objectStore('meta').put(m); t.objectStore('data').put(bytes, m.id); });
  USER[m.id] = m;
}
export const byCat = cat => Object.values(USER).filter(m => m.cat === cat).sort((a, b) => a.n.localeCompare(b.n, 'es', { numeric: true }));
export const libCount = () => Object.keys(USER).length;

// El generador de ideas elige de aquí
export function syncPool() {
  for (const c of CATS) POOL[c] = [];
  for (const m of Object.values(USER)) if (POOL[m.cat]) POOL[m.cat].push({ id: m.id, tags: m.tags || [] });
}

// ── Importación ──
const okPath = p => { const b = p.split('/').pop(); return AUDIO.test(b) && !b.startsWith('.') && !/(^|\/)__MACOSX\//.test(p); };
let dctx = null;
function decode(ab) {
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  dctx = dctx || new OAC(1, 1, 48000);
  return new Promise((ok, ko) => { const r = dctx.decodeAudioData(ab, ok, ko); if (r && r.catch) r.catch(ko); });
}

// files: FileList/array (audio sueltos o ZIP). onProg(i, total, nombre)
export async function importFiles(files, onProg = () => { }) {
  const items = [], st = { added: 0, skipped: 0, dup: 0, bad: 0, cats: {} };
  for (const f of files) {
    if (/\.zip$/i.test(f.name) || f.type === 'application/zip') {
      try { for (const e of await zipEntries(f)) { if (okPath(e.name)) items.push({ path: e.name, size: e.size, read: e.read }); } }
      catch (e) { console.warn(e); st.bad++; }
    } else if (okPath(f.name)) items.push({ path: f.webkitRelativePath || f.name, size: f.size, read: () => f.arrayBuffer() });
    else st.skipped++;
  }
  const seen = new Set(Object.values(USER).map(m => m.n + '|' + m.size));
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { });
  for (let i = 0; i < items.length; i++) {
    const it = items[i], base = it.path.split('/').pop(), name = cleanName(base);
    onProg(i, items.length, name);
    if (i % 4 === 0) await new Promise(r => setTimeout(r, 0));
    const pre = byName(it.path);
    if (pre === 'skip' || it.size > 40e6) { st.skipped++; continue; }
    if (seen.has(name + '|' + it.size)) { st.dup++; continue; }
    try {
      const bytes = await it.read();
      const buf = await decode(bytes.slice(0));
      const a = analyze(buf);
      if (!a) { st.skipped++; continue; }
      let cat = pre || guess(a);
      if (!cat || a.dur > 8 || (!pre && a.dur > 3.2 && cat !== 'bass')) { st.skipped++; continue; }
      const m = {
        id: 'u:' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4),
        n: name, path: it.path.split('/').slice(0, -1).join('/').slice(-80), cat, size: it.size,
        start: a.start, end: Math.min(a.end, a.start + MAXLEN[cat]), dur: Math.min(a.dur, MAXLEN[cat]), gain: a.gain,
        tags: tagsOf(it.path), added: Date.now(),
      };
      if (cat === 'inst') instPitch(a);
      Object.assign(m, rootOf(a, base, cat));
      await run(['meta', 'data'], 'readwrite', t => { t.objectStore('meta').put(m); t.objectStore('data').put(bytes, m.id); });
      USER[m.id] = m; seen.add(name + '|' + it.size);
      st.added++; st.cats[cat] = (st.cats[cat] || 0) + 1;
    } catch (e) { console.warn('import', it.path, e); st.bad++; }
  }
  onProg(items.length, items.length, '');
  syncPool();
  return st;
}

const cleanName = b => b.replace(AUDIO, '').replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 48) || 'Sonido';

// ── Clasificación por nombre (archivo primero, luego carpetas de la más cercana a la más lejana) ──
const T = s => `(^|[^a-z])(${s})([^a-z]|$)`;
const HARD = new RegExp(T('loop|loops|bpm') + '|\\d{2,3} ?bpm|' + T('midi|preset|presets'));
const RX = [
  ['open', new RegExp('open ?hat|openhat|open-hat|' + T('oh|ohh|ophat|open'))],
  ['hat', new RegExp('hi-?hat|hihat|' + T('hh|hat|hats|chh|ch|closed'))],
  ['kick', new RegExp('kick|kik|kck|bombo|bass ?drum|' + T('bd|kicks'))],
  ['snare', new RegExp('snare|snr|clap|clp|snap|caja|' + T('sd|sn|claps|snaps'))],
  ['perc', new RegExp('perc|shaker|shaka|conga|bongo|cowbell|cencerro|tamb|timbal|guiro|güiro|clave|woodblock|bell|triangle|cabasa|maraca|tabla|djembe|cajon|cajón|agogo|' + T('tom|toms|rim|rims|rimshot'))],
  ['bass', new RegExp('808|' + T('sub|subs|bass|bajo|reese'))],
  ['skip', new RegExp('riser|sweep|uplifter|downlifter|transition|impact|crash|cymbal|ambience|atmos|texture|foley|' + T('ride|rides|fx|sfx'))],
  // notas sueltas y chops: se convierten en instrumento (acordes y melodía) y se afinan a cada nota
  ['inst', new RegExp('vocal|vox|voice|chop|chant|adlib|ad-lib|acapella|melod|guitar|guitarra|piano|synth|string|cuerda|brass|horn|flute|flauta|choir|coro|' + T('keys|pad|pads|lead|leads|pluck|plucks|stab|stabs|note|nota|one ?shot|oneshot|bells?'))],
];
// nombre del archivo primero; si no dice nada, la carpeta más cercana, y así hacia arriba
function byName(path) {
  const parts = path.toLowerCase().replace(AUDIO, '').split('/').reverse();
  for (const raw of parts) {
    const s = raw.replace(/[_]+/g, ' ');
    if (HARD.test(s)) return 'skip';
    for (const [cat, rx] of RX) if (rx.test(s)) return cat;
  }
  return null;
}
function guess(a) {
  if (a.low > .55) return a.tonal && (a.dur > 1.2 || (a.dur > .6 && a.sus > .8)) ? 'bass' : 'kick';
  if (a.high > .42) return a.dur > .32 ? 'open' : 'hat';
  if (a.dur > 3.2) return null;
  if (a.noisy && a.dur < .7) return 'snare';
  return 'perc';
}
const GTAG = [['trap', /trap/], ['drill', /drill/], ['reggaeton', /regg?ae?ton|reguet|perreo|dembow/], ['rnb', /r ?& ?b|rnb/], ['boombap', /boom ?bap|lo-?fi|90s|dusty|vinyl/], ['detroit', /detroit/], ['urbano', /latin|urbano/]];
function tagsOf(path) { const s = path.toLowerCase(); return GTAG.filter(([, rx]) => rx.test(s)).map(([g]) => g); }

// ── Análisis de audio ──
function analyze(buf) {
  const sr = buf.sampleRate, n = buf.length, C = buf.numberOfChannels;
  const x = new Float32Array(n);
  for (let c = 0; c < C; c++) { const d = buf.getChannelData(c); for (let i = 0; i < n; i++) x[i] += d[i] / C; }
  let peak = 0, pi = 0;
  for (let c = 0; c < C; c++) { const d = buf.getChannelData(c); for (let i = 0; i < n; i++) { const v = Math.abs(d[i]); if (v > peak) { peak = v; pi = i; } } }
  if (peak < 1e-4) return null;
  let s = 0; while (s < n && Math.abs(x[s]) < peak * .01) s++;
  let e = n - 1; while (e > s && Math.abs(x[e]) < peak * .0032) e--;
  s = Math.max(0, s - Math.round(.002 * sr)); e = Math.min(n, e + Math.round(.01 * sr));
  const dur = (e - s) / sr;
  // reparto de energía por bandas en los primeros 400 ms
  const w = Math.min(e, s + Math.round(.4 * sr));
  const kl = Math.exp(-2 * Math.PI * 150 / sr), kh = Math.exp(-2 * Math.PI * 5000 / sr);
  let l1 = 0, l2 = 0, h1 = 0, eT = 0, eL = 0, eH = 0, zc = 0, prev = 0;
  for (let i = s; i < w; i++) {
    const v = x[i];
    l1 = v + (l1 - v) * kl; l2 = l1 + (l2 - l1) * kl; h1 = v + (h1 - v) * kh;
    const hv = v - h1;
    eT += v * v; eL += l2 * l2; eH += hv * hv;
    if ((v >= 0) !== (prev >= 0)) zc++; prev = v;
  }
  const low = eL / (eT + 1e-12), high = eH / (eT + 1e-12), zcr = zc / Math.max(1, w - s);
  // ¿se sostiene? (808) o cae rápido (kick): nivel a ~300 ms frente al golpe
  const rms = (i0, i1) => { let q = 0, c = 0; for (let i = Math.max(0, i0); i < Math.min(n, i1); i++, c++) q += x[i] * x[i]; return c ? Math.sqrt(q / c) : 0; };
  const sus = rms(pi + .25 * sr, pi + .35 * sr) / (rms(pi, pi + .05 * sr) + 1e-9);
  const a = { sr, x, start: s / sr, end: e / sr, dur, peak, pi, low, high, zcr, sus, noisy: zcr > .05 && low < .35, gain: .9 / peak, si: s, ei: e };
  const f = pitch(x, sr, Math.max(s, pi), e);
  a.f0 = f.f0; a.conf = f.conf; a.tonal = f.conf > .6;
  return a;
}

// YIN sobre la parte sostenida (salta el golpe inicial, que baja de tono)
function instPitch(a) { const f = pitch(a.x, a.sr, Math.max(a.si, a.pi), a.ei, 50, 1500); a.f0 = f.f0; a.conf = f.conf; }
function pitch(x, sr, s, e, lo = 24, hi = 300) {
  const D = Math.max(1, Math.round(sr / (hi * 20))), fs = sr / D;
  let a0 = s + Math.round(.09 * sr); const a1 = Math.min(e, a0 + Math.round(.7 * sr));
  if (a1 - a0 < .15 * sr) a0 = Math.min(s + Math.round(.03 * sr), a1 - Math.round(.1 * sr));
  if (a1 - a0 < .08 * sr) return { f0: 0, conf: 0 };
  const len = Math.floor((a1 - a0) / D), y = new Float32Array(len);
  for (let i = 0; i < len; i++) { let v = 0; for (let j = 0; j < D; j++) v += x[a0 + i * D + j]; y[i] = v / D; }
  const minT = Math.floor(fs / hi), maxT = Math.ceil(fs / lo), W = Math.max(maxT * 2, Math.round(.11 * fs));
  const d = new Float32Array(maxT + 2), est = [];
  for (let o = 0; o + W + maxT + 1 <= len; o += Math.round(W / 2)) {
    let en = 0; for (let j = o; j < o + W; j++) en += y[j] * y[j];
    if (en / W < 1e-7) break;
    d[0] = 1; let run = 0;
    for (let t = 1; t <= maxT + 1; t++) {
      let sum = 0; for (let j = o; j < o + W; j++) { const df = y[j] - y[j + t]; sum += df * df; }
      run += sum; d[t] = run > 0 ? sum * t / run : 1;
    }
    let tau = -1;
    for (let t = minT; t <= maxT; t++) if (d[t] < .2) { while (t + 1 <= maxT && d[t + 1] < d[t]) t++; tau = t; break; }
    if (tau < 0) { let b = minT; for (let t = minT; t <= maxT; t++) if (d[t] < d[b]) b = t; if (d[b] < .35) tau = b; }
    if (tau < 0) continue;
    const a = d[tau - 1], b = d[tau], c = d[tau + 1], den = a - 2 * b + c;
    const tt = tau + (den !== 0 ? .5 * (a - c) / den : 0);
    est.push({ f: fs / tt, c: 1 - b });
  }
  if (!est.length) return { f0: 0, conf: 0 };
  const fl = est.map(q => Math.log2(q.f)).sort((p, q) => p - q), med = Math.pow(2, fl[Math.floor(fl.length / 2)]);
  const near = est.filter(q => Math.abs(Math.log2(q.f / med)) < .04);
  return { f0: med, conf: (near.length / est.length) * (near.reduce((s, q) => s + q.c, 0) / Math.max(1, near.length)) };
}

const NOTE_PC = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
function noteFromName(base) {
  const m = base.replace(AUDIO, '').match(/(?:^|[\s_\-([])([A-Ga-g])(#|♯|b|♭|s(?=[\s_\-)\]]|$)|sharp|flat)?\s?(-?[0-7])?(?:m|min|maj)?(?=$|[\s_\-)\].])/);
  if (!m) return null;
  let pc = NOTE_PC[m[1].toLowerCase()]; const acc = m[2] || '';
  if (/#|♯|s|sharp/.test(acc)) pc += 1; else if (/^(b|♭|flat)$/.test(acc)) pc -= 1;
  return ((pc % 12) + 12) % 12;
}
// nota raíz del 808 (MIDI con decimales). Si el análisis duda, usa la nota del nombre del archivo.
function rootOf(a, base, cat) {
  const nm = noteFromName(base);
  if (cat === 'inst') { // nota de un sonido melódico (chop, nota suelta): rango de voz/instrumento
    if (a.f0 > 45 && a.conf > .45) return { root: Math.round((69 + 12 * Math.log2(a.f0 / 440)) * 100) / 100, rsrc: 'inst' };
    return nm != null ? { root: 60 + nm, rsrc: 'name' } : { root: 60, rsrc: 'none' };
  }
  if (a.f0 > 20 && a.conf > .45) {
    const midi = 69 + 12 * Math.log2(a.f0 / 440);
    if (nm != null && a.conf < .7) { const r = Math.round(midi); const d = ((nm - r) % 12 + 18) % 12 - 6; if (d !== 0) return { root: r + d, rsrc: 'name' }; }
    return { root: Math.round(midi * 100) / 100, rsrc: 'detect' };
  }
  if (nm != null) { let r = 24 + nm; if (r < 30) r += 12; return { root: r, rsrc: 'name' }; }
  return { root: 36, rsrc: 'none' };
}
