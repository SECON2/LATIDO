// LATIDO · taste.js — aprende tu gusto: ♥ y exportar suman, «Nueva idea» al momento resta
import { LANES } from './sounds.js';

const KEY = 'latido.taste';
let T = null;
function load() {
  if (T) return T;
  try { T = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { T = {}; }
  if (!T.w || typeof T.w !== 'object') T.w = {};
  T.n = T.n || 0;
  return T;
}
function store() { try { localStorage.setItem(KEY, JSON.stringify(T)); } catch (e) { } }

// Rasgos de un beat: vibe, escala, progresión, ritmo de acordes y cada sonido
export function feats(p) {
  const f = ['g:' + p.genre + '/' + (p.sub || ''), 'sc:' + p.scale, 'pr:' + p.genre + ':' + p.prog.map(c => c.d).join(''), 'cs:' + p.chords.style, 'x:' + p.prog[0].x];
  for (const l of LANES) { const r = p.drums[l] && p.drums[l].sound; if (r && r.id) f.push('s:' + l + ':' + r.id); }
  for (const t of ['bass', 'chords', 'mel']) { const r = p[t] && p[t].sound; if (r && r.id) f.push('s:' + t + ':' + r.id); }
  return f;
}
function add(p, amt) {
  const t = load();
  for (const k in t.w) { t.w[k] *= .985; if (Math.abs(t.w[k]) < .03) delete t.w[k]; }
  for (const f of feats(p)) t.w[f] = Math.max(-4, Math.min(4, (t.w[f] || 0) + amt));
  const keys = Object.keys(t.w);
  if (keys.length > 500) keys.sort((a, b) => Math.abs(t.w[a]) - Math.abs(t.w[b])).slice(0, keys.length - 500).forEach(k => delete t.w[k]);
  t.n++; store();
}
export const like = p => add(p, 1);
export const unlike = p => add(p, -1);
export const kept = p => add(p, .6);      // lo exportaste: buena señal
export const reject = p => add(p, -.3);   // lo descartaste en segundos
export const active = () => load().n > 0;
export const w = f => load().w[f] || 0;
export const score = p => feats(p).reduce((s, f) => s + w(f), 0);
export function bump(f, amt) { const t = load(); t.w[f] = Math.max(-4, Math.min(4, (t.w[f] || 0) + amt)); t.n++; store(); }
export const dump = () => load();
export function restore(x) { if (x && x.w && !active()) { T = { w: x.w, n: x.n || 1 }; store(); } }
export function reset() { T = { w: {}, n: 0 }; store(); }

// Elige de una lista con preferencia por los primeros (como pickFront) y por lo que te gusta
export function tpick(list, prefix, front = 1.7) {
  if (!list || !list.length) return undefined;
  const n = list.length, e = 1 / front, t = load();
  const ws = list.map((x, i) => (Math.pow((i + 1) / n, e) - Math.pow(i / n, e)) * Math.exp(.45 * (t.w[prefix + x] || 0)));
  let r = Math.random() * ws.reduce((a, b) => a + b, 0);
  for (let i = 0; i < n; i++) if ((r -= ws[i]) <= 0) return list[i];
  return list[n - 1];
}
