// LATIDO · dsp.js
// DSP offline en JS puro (sin Web Audio): baterías sintetizadas, guitarra Karplus-Strong,
// respuestas de impulso para la reverb y textura de vinilo. Funciona igual en el navegador y en Node.

export function rng(seed) {
  let a = (seed >>> 0) || 1;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Biquad RBJ
class BQ {
  constructor(type, f, q, sr, g = 0) { this.x1 = this.x2 = this.y1 = this.y2 = 0; this.set(type, f, q, sr, g); }
  set(type, f, q, sr, g = 0) {
    const w = 2 * Math.PI * Math.min(f, sr * 0.45) / sr, c = Math.cos(w), s = Math.sin(w), al = s / (2 * q), A = Math.pow(10, g / 40);
    let b0, b1, b2, a0, a1, a2;
    if (type === 'lp') { b0 = (1 - c) / 2; b1 = 1 - c; b2 = b0; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
    else if (type === 'hp') { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = b0; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
    else if (type === 'bp') { b0 = al; b1 = 0; b2 = -al; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
    else if (type === 'pk') { b0 = 1 + al * A; b1 = -2 * c; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * c; a2 = 1 - al / A; }
    else { // hs
      const sq = 2 * Math.sqrt(A) * al;
      b0 = A * ((A + 1) + (A - 1) * c + sq); b1 = -2 * A * ((A - 1) + (A + 1) * c); b2 = A * ((A + 1) + (A - 1) * c - sq);
      a0 = (A + 1) - (A - 1) * c + sq; a1 = 2 * ((A - 1) - (A + 1) * c); a2 = (A + 1) - (A - 1) * c - sq;
    }
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = a1 / a0; this.a2 = a2 / a0;
    return this;
  }
  p(x) {
    const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y;
    return y;
  }
}

const filt = (b, type, f, q, sr, g) => { const bq = new BQ(type, f, q, sr, g); for (let i = 0; i < b.length; i++) b[i] = bq.p(b[i]); return b; };
const drive = (b, d) => { if (d <= 0.05) return b; const td = Math.tanh(d); for (let i = 0; i < b.length; i++) b[i] = Math.tanh(d * b[i]) / td; return b; };
const noise = (n, R) => { const o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = R() * 2 - 1; return o; };
const fadeOut = (b, sr, sec) => { const n = Math.min(b.length, Math.floor(sec * sr)); for (let i = 0; i < n; i++) b[b.length - 1 - i] *= i / n; return b; };
export function norm(b, peak = 0.9) {
  let m = 0; for (let i = 0; i < b.length; i++) { const a = Math.abs(b[i]); if (a > m) m = a; }
  if (m > 0) { const g = peak / m; for (let i = 0; i < b.length; i++) b[i] *= g; }
  return b;
}
// recorta el silencio final
function trim(b, sr) {
  let e = b.length - 1; while (e > 0 && Math.abs(b[e]) < 0.0004) e--;
  const out = b.slice(0, Math.min(b.length, e + Math.floor(0.005 * sr)));
  return fadeOut(out, sr, 0.004);
}

// Primeras reflexiones cortas: dan cuerpo "caro" a cajas y claps
function room(b, sr, amt, size = 1) {
  if (!amt) return b;
  const taps = [[0.0067, .52], [0.0109, .44], [0.0163, .36], [0.0229, .3], [0.0307, .24], [0.0419, .17], [0.0553, .11], [0.0701, .07]];
  const ext = Math.ceil(0.09 * size * sr);
  const r = new Float32Array(b.length + ext);
  for (const [t, g] of taps) { const d = Math.round(t * size * sr); for (let i = 0; i < b.length; i++) r[i + d] += b[i] * g; }
  filt(r, 'lp', 5200, 0.7, sr); filt(r, 'hp', 280, 0.7, sr);
  const o = new Float32Array(b.length + ext); o.set(b);
  for (let i = 0; i < r.length; i++) o[i] += r[i] * amt;
  return o;
}

// Lo-fi: reducción de frecuencia de muestreo y bits + polvo
function lofi(b, sr, amt, R) {
  if (!amt) return b;
  const hold = Math.max(1, Math.round(1 + amt * 3)); const bits = 16 - amt * 6; const q = Math.pow(2, bits - 1);
  let h = 0;
  for (let i = 0; i < b.length; i++) { if (i % hold === 0) h = Math.round(b[i] * q) / q; b[i] = h + (R() * 2 - 1) * 0.002 * amt; }
  filt(b, 'lp', 9000 - amt * 4000, 0.6, sr);
  return b;
}

// ───────────────────────── BATERÍA ─────────────────────────

function kick(p, sr, R) {
  const len = Math.min(1.8, (p.hold || 0) + p.dec * 6 + 0.05), n = Math.floor(len * sr);
  const o = new Float32Array(n); let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const f = p.f1 + (p.f0 - p.f1) * Math.exp(-t / p.pd) + p.f0 * 0.9 * Math.exp(-t / 0.0012);
    ph += 2 * Math.PI * f / sr;
    const env = Math.min(1, t / 0.0006) * (t < (p.hold || 0) ? 1 : Math.exp(-(t - (p.hold || 0)) / p.dec));
    o[i] = (Math.sin(ph) + (p.harm || 0) * Math.sin(2 * ph) * Math.exp(-t / 0.04)) * env;
  }
  if (p.click > 0) {
    const cn = Math.floor(0.014 * sr), c = noise(cn, R);
    for (let i = 0; i < cn; i++) c[i] *= Math.exp(-i / sr / 0.0016);
    filt(c, 'hp', 1600, 0.7, sr); filt(c, 'pk', p.clickF || 4200, 1.1, sr, 7);
    for (let i = 0; i < cn; i++) o[i] += c[i] * p.click * 0.55;
  }
  drive(o, p.drive);
  filt(o, 'lp', p.tone, 0.707, sr);
  filt(o, 'hp', 28, 0.707, sr);
  lofi(o, sr, p.lofi, R);
  return trim(norm(o, 0.95), sr);
}

function snare(p, sr, R) {
  const len = Math.max(p.nd * 6, p.td * 6) + 0.06, n = Math.floor(len * sr);
  const t1 = new Float32Array(n); let a = 0, b = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr, bend = 1 + 0.45 * Math.exp(-t / 0.009);
    a += 2 * Math.PI * p.ft * bend / sr; b += 2 * Math.PI * p.ft * 1.68 * bend / sr;
    t1[i] = (Math.sin(a) * Math.exp(-t / p.td) + 0.5 * Math.sin(b) * Math.exp(-t / (p.td * 0.6))) * Math.min(1, t / 0.0005);
  }
  const ns = noise(n, R);
  filt(ns, 'hp', p.nh, 0.7, sr); filt(ns, 'pk', p.nf || 5200, 0.9, sr, p.crisp || 4); filt(ns, 'lp', 13000, 0.7, sr);
  for (let i = 0; i < n; i++) { const t = i / sr; ns[i] *= Math.min(1, t / 0.0007) * (0.55 * Math.exp(-t / 0.011) + 0.45 * Math.exp(-t / p.nd)); }
  let o = new Float32Array(n);
  for (let i = 0; i < n; i++) o[i] = t1[i] * p.tg + ns[i] * p.ng;
  drive(o, p.drive);
  o = room(o, sr, p.room, p.size || 1);
  filt(o, 'lp', p.tone || 14000, 0.7, sr); filt(o, 'hp', 90, 0.7, sr);
  lofi(o, sr, p.lofi, R);
  return trim(norm(o, 0.92), sr);
}

function clap(p, sr, R) {
  const sp = p.sp, len = 3 * sp + p.cd * 6 + 0.08, n = Math.floor(len * sr);
  const ns = noise(n, R);
  filt(ns, 'hp', 650, 0.7, sr); filt(ns, 'bp', p.bf, p.bq, sr); filt(ns, 'pk', p.bf * 2.2, 1, sr, 3);
  const env = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / sr; let e = 0;
    for (let k = 0; k < 3; k++) { const dt = t - k * sp * (1 + 0.15 * k); if (dt >= 0) e = Math.max(e, (1 - 0.12 * k) * Math.exp(-dt / 0.0026)); }
    const dt = t - 3 * sp * 1.15; if (dt >= 0) e = Math.max(e, Math.min(1, dt / 0.0004) * Math.exp(-dt / p.cd));
    env[i] = e;
  }
  let o = new Float32Array(n);
  for (let i = 0; i < n; i++) o[i] = ns[i] * env[i];
  if (p.body) { // capa de caja debajo del clap
    let ph = 0; for (let i = 0; i < n; i++) { const t = i / sr; ph += 2 * Math.PI * 190 * (1 + .4 * Math.exp(-t / .01)) / sr; o[i] += Math.sin(ph) * Math.exp(-t / 0.05) * p.body * 0.5; }
  }
  drive(o, p.drive);
  o = room(o, sr, p.room, p.size || 1.2);
  filt(o, 'hp', 300, 0.7, sr);
  lofi(o, sr, p.lofi, R);
  return trim(norm(o, 0.92), sr);
}

function rim(p, sr, R) {
  const n = Math.floor(0.12 * sr), o = new Float32Array(n); let a = 0, b = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr; a += 2 * Math.PI * p.f / sr; b += 2 * Math.PI * p.f * 0.47 / sr;
    o[i] = (Math.sin(a) * Math.exp(-t / p.dec) + 0.6 * Math.sin(b) * Math.exp(-t / (p.dec * 1.6))) * Math.min(1, t / 0.0003);
  }
  const c = noise(Math.floor(0.01 * sr), R);
  filt(c, 'bp', 3200, 1.4, sr);
  for (let i = 0; i < c.length; i++) o[i] += c[i] * Math.exp(-i / sr / 0.0018) * 0.9;
  drive(o, p.drive || 1.5); filt(o, 'hp', 300, 0.7, sr);
  const r = room(o, sr, p.room || 0.15);
  return trim(norm(r, 0.9), sr);
}

function snap(p, sr, R) {
  const n = Math.floor(0.25 * sr), ns = noise(n, R);
  filt(ns, 'bp', p.bf || 2600, 2.2, sr); filt(ns, 'hp', 900, 0.7, sr);
  let o = new Float32Array(n);
  for (let i = 0; i < n; i++) { const t = i / sr; o[i] = ns[i] * (Math.exp(-t / 0.0022) * 0.9 + Math.exp(-t / (p.dec || 0.03)) * 0.6) * Math.min(1, t / 0.0003); }
  drive(o, 1.4); o = room(o, sr, p.room || 0.35, 1.1);
  return trim(norm(o, 0.9), sr);
}

const HAT_RATIOS = [1, 1.4471, 1.617, 1.9265, 2.5028, 2.6637];
function hat(p, sr, R) {
  const len = p.dec * 7 + 0.02, n = Math.floor(len * sr), o = new Float32Array(n);
  const ph = HAT_RATIOS.map(() => R());
  for (let i = 0; i < n; i++) {
    let m = 0;
    for (let k = 0; k < 6; k++) { ph[k] += p.base * HAT_RATIOS[k] / sr; m += (ph[k] % 1 < 0.5 ? 1 : -1); }
    o[i] = (m / 6) * (1 - p.noise) + (R() * 2 - 1) * p.noise;
  }
  filt(o, 'bp', p.bf, 0.8, sr); filt(o, 'hp', p.hp, 0.75, sr); filt(o, 'hp', p.hp, 0.75, sr);
  filt(o, 'pk', p.air || 12500, 0.8, sr, 3);
  for (let i = 0; i < n; i++) { const t = i / sr; o[i] *= Math.min(1, t / 0.0004) * (p.dec > 0.15 ? (0.35 * Math.exp(-t / 0.02) + 0.65 * Math.exp(-t / p.dec)) : Math.exp(-t / p.dec)); }
  drive(o, p.drive || 1.2);
  lofi(o, sr, p.lofi, R);
  return trim(norm(o, 0.88), sr);
}

function shaker(p, sr, R) {
  const n = Math.floor((p.dec * 6 + 0.03) * sr), o = noise(n, R);
  filt(o, 'bp', p.bf || 7200, 0.9, sr); filt(o, 'hp', 3800, 0.7, sr);
  for (let i = 0; i < n; i++) { const t = i / sr; o[i] *= Math.min(1, t / (p.att || 0.008)) * Math.exp(-t / p.dec); }
  return trim(norm(o, 0.85), sr);
}

// Membranas: conga, bongo, tom
function drum(p, sr, R) {
  const n = Math.floor((p.dec * 6 + 0.04) * sr), o = new Float32Array(n); let a = 0, b = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr, bend = 1 + (p.bend || 0.18) * Math.exp(-t / 0.018);
    a += 2 * Math.PI * p.f * bend / sr; b += 2 * Math.PI * p.f * 1.52 * bend / sr;
    o[i] = (Math.sin(a) * Math.exp(-t / p.dec) + 0.25 * Math.sin(b) * Math.exp(-t / (p.dec * 0.45))) * Math.min(1, t / 0.0005);
  }
  const s = noise(Math.floor(0.02 * sr), R); filt(s, 'bp', p.slapF || 1800, 1.2, sr);
  for (let i = 0; i < s.length; i++) o[i] += s[i] * Math.exp(-i / sr / 0.003) * (p.slap || 0.4);
  drive(o, p.drive || 1.3);
  const r = room(o, sr, p.room || 0.2, 1.3);
  return trim(norm(r, 0.9), sr);
}

// Timbal (casco metálico) y cencerro: parciales inarmónicos
function metal(p, sr, R) {
  const n = Math.floor((p.dec * 6 + 0.04) * sr), o = new Float32Array(n);
  const parts = p.parts, ph = parts.map(() => 0);
  for (let i = 0; i < n; i++) {
    const t = i / sr; let s = 0;
    for (let k = 0; k < parts.length; k++) {
      const [r, g, d, w] = parts[k]; ph[k] += p.f * r / sr;
      const x = w === 'sq' ? (ph[k] % 1 < 0.5 ? 1 : -1) : Math.sin(2 * Math.PI * ph[k]);
      s += x * g * Math.exp(-t / (p.dec * d));
    }
    o[i] = s * Math.min(1, t / 0.0004);
  }
  const c = noise(Math.floor(0.012 * sr), R); filt(c, 'bp', p.clickF || 4000, 1.3, sr);
  for (let i = 0; i < c.length; i++) o[i] += c[i] * Math.exp(-i / sr / 0.002) * (p.click || 0.5);
  if (p.bf) filt(o, 'bp', p.bf, p.bq || 1.2, sr);
  filt(o, 'hp', 250, 0.7, sr);
  drive(o, p.drive || 1.4);
  const r = room(o, sr, p.room || 0.18, 1.2);
  return trim(norm(r, 0.88), sr);
}

function crash(p, sr, R) {
  const len = p.dec * 4 + 0.1, n = Math.floor(len * sr), o = new Float32Array(n);
  const rat = [1, 1.483, 1.932, 2.546, 2.63, 3.897, 4.41, 5.11], ph = rat.map(() => R());
  for (let i = 0; i < n; i++) {
    let m = 0; for (let k = 0; k < rat.length; k++) { ph[k] += p.base * rat[k] / sr; m += (ph[k] % 1 < 0.5 ? 1 : -1); }
    const t = i / sr;
    o[i] = (m / rat.length * 0.5 + (R() * 2 - 1) * 0.7) * Math.min(1, t / 0.002) * (0.4 * Math.exp(-t / 0.08) + 0.6 * Math.exp(-t / p.dec));
  }
  filt(o, 'hp', 3200, 0.7, sr); filt(o, 'pk', 8000, 0.7, sr, 3); filt(o, 'lp', 15000, 0.7, sr);
  if (p.rev) o.reverse();
  return fadeOut(norm(o, 0.8), sr, 0.02);
}

function impact(p, sr, R) {
  const n = Math.floor(2.4 * sr), o = new Float32Array(n); let a = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr; a += 2 * Math.PI * (42 + 90 * Math.exp(-t / 0.05)) / sr;
    o[i] = Math.sin(a) * Math.exp(-t / 0.7) * Math.min(1, t / 0.001);
  }
  const ns = noise(n, R); filt(ns, 'lp', 900, 0.7, sr);
  for (let i = 0; i < n; i++) o[i] += ns[i] * Math.exp(-i / sr / 0.25) * 0.5;
  drive(o, 2);
  return fadeOut(norm(room(o, sr, 0.4, 2), 0.85), sr, 0.4);
}

// Riser: ruido con filtro que sube (duración depende del tempo)
export function riser(sec, sr, seed = 7) {
  const R = rng(seed), n = Math.floor(sec * sr), o = new Float32Array(n), bq = new BQ('bp', 300, 1.5, sr);
  for (let i = 0; i < n; i++) {
    const x = i / n; if (i % 64 === 0) bq.set('bp', 300 * Math.pow(40, x), 1.5 + x * 2, sr);
    o[i] = bq.p(R() * 2 - 1) * Math.pow(x, 1.6);
  }
  return fadeOut(norm(o, 0.7), sr, 0.01);
}

const FN = { kick, snare, clap, rim, snap, hat, shaker, drum, metal, crash, impact };
export function renderDrum(fn, p, sr, seed = 1) {
  const f = FN[fn]; if (!f) throw new Error('drum fn ' + fn);
  return f(p, sr, rng(seed));
}

// ───────────────────────── GUITARRA (Karplus-Strong extendido) ─────────────────────────
export function pluckString(midi, sr, p, seed = 3) {
  const R = rng(seed + midi * 31);
  const f = 440 * Math.pow(2, (midi - 69) / 12);
  const len = Math.floor((p.len || 3.2) * sr), out = new Float32Array(len);
  const S = p.damp; // 0.5 = más oscuro (clásico), 0.25 = más brillante
  const D = sr / f, N = Math.floor(D - S - 0.1), frac = D - S - N, C = (1 - frac) / (1 + frac);
  const t60 = (p.decay || 1) * 3.4 * Math.pow(110 / f, 0.42);
  const g = Math.pow(10, -3 / (t60 * f));
  const buf = new Float32Array(N);
  // excitación: ruido coloreado + posición de pulsación
  let lp = 0; const bc = p.bright;
  for (let i = 0; i < N; i++) { lp += bc * ((R() * 2 - 1) - lp); buf[i] = lp; }
  const pos = Math.max(1, Math.floor((p.pos || 0.15) * N)), ex = buf.slice();
  for (let i = 0; i < N; i++) buf[i] = ex[i] - 0.9 * ex[(i - pos + N) % N];
  let mean = 0; for (let i = 0; i < N; i++) mean += buf[i]; mean /= N; for (let i = 0; i < N; i++) buf[i] -= mean;
  let idx = 0, x1 = 0, apIn = 0, apOut = 0;
  for (let n = 0; n < len; n++) {
    const x = buf[idx];
    const l = (1 - S) * x + S * x1; x1 = x;
    const ap = C * l + apIn - C * apOut; apIn = l; apOut = ap;
    buf[idx] = ap * g; idx++; if (idx >= N) idx = 0;
    out[n] = x;
  }
  // cuerpo de la guitarra
  filt(out, 'pk', 100, 1.8, sr, 5 * (p.body || 0.6)); filt(out, 'pk', 210, 2, sr, 4 * (p.body || 0.6));
  filt(out, 'pk', 2600, 0.8, sr, -2); filt(out, 'lp', p.tone || 6500, 0.7, sr); filt(out, 'hp', 60, 0.7, sr);
  for (let i = 0; i < Math.floor(0.002 * sr); i++) out[i] *= i / (0.002 * sr);
  return fadeOut(norm(out, 0.8), sr, 0.3);
}

// ───────────────────────── REVERB (IR estéreo) ─────────────────────────
export function impulse(sr, sec = 2.2, seed = 11, bright = 0.6) {
  const n = Math.floor(sec * sr), pre = Math.floor(0.014 * sr), chans = [];
  for (let c = 0; c < 2; c++) {
    const R = rng(seed + c * 977), o = new Float32Array(n + pre); let s = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr, x = (R() * 2 - 1) * Math.exp(-6.9 * t / sec);
      const a = 0.08 + bright * 0.85 * Math.exp(-t / (sec * 0.28));
      s += a * (x - s); o[i + pre] = s * (1 + 2.5 * Math.exp(-t / 0.02));
    }
    const er = [[0.009, .7], [0.017, .55], [0.026, .45], [0.037, .35], [0.051, .25]];
    for (const [t, g] of er) { const d = Math.floor((t + c * 0.0031) * sr); o[d] += g * (c ? -1 : 1); }
    filt(o, 'hp', 180, 0.7, sr);
    chans.push(o);
  }
  return chans;
}

// Reverb de estudio: reflexiones tempranas estéreo + cola difusa con decaimiento por bandas
// (los graves duran más, los agudos se apagan antes, como una sala real) y densidad creciente.
export function hall(sr, sec = 2.4, seed = 23) {
  const pre = Math.floor(0.016 * sr), n = Math.floor(sec * sr), chans = [];
  const t60 = [sec * 1.0, sec * 0.78, sec * 0.38]; // grave, medio, agudo
  for (let c = 0; c < 2; c++) {
    const R = rng(seed + c * 7919), o = new Float32Array(n + pre);
    // tres bandas de ruido con su propio decaimiento
    const bands = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
    const lo = new BQ('lp', 380, 0.6, sr), hiA = new BQ('hp', 380, 0.6, sr), hiB = new BQ('lp', 3600, 0.6, sr), top = new BQ('hp', 3600, 0.6, sr);
    for (let i = 0; i < n; i++) {
      const w = R() * 2 - 1, t = i / sr;
      const build = 1 - Math.exp(-t / 0.035); // la densidad crece en los primeros ms
      bands[0][i] = lo.p(w) * Math.exp(-6.9 * t / t60[0]) * build;
      bands[1][i] = hiB.p(hiA.p(w)) * Math.exp(-6.9 * t / t60[1]) * build;
      bands[2][i] = top.p(w) * Math.exp(-6.9 * t / t60[2]) * build * 0.8;
    }
    for (let i = 0; i < n; i++) o[i + pre] = bands[0][i] * 0.9 + bands[1][i] + bands[2][i];
    // reflexiones tempranas (distintas en cada lado: imagen ancha)
    const er = [[.0043, .62], [.0081, .5], [.0127, .44], [.0171, .38], [.0236, .33], [.0298, .28], [.0365, .24], [.0447, .2], [.0531, .17], [.0642, .13]];
    for (const [t, g] of er) { const d = Math.floor((t * (c ? 1.13 : 1) + c * 0.0017) * sr); if (d < o.length) o[d] += g * (R() < .5 ? -1 : 1) * 2.2; }
    filt(o, 'hp', 140, 0.7, sr); filt(o, 'lp', 12000, 0.6, sr);
    chans.push(o);
  }
  // misma energía total que la reverb anterior: los envíos ya mezclados no cambian de nivel
  const ref = impulse(sr, 2.3, 11, .55); let er0 = 0, er1 = 0;
  for (let c = 0; c < 2; c++) { for (const v of ref[c]) er0 += v * v; for (const v of chans[c]) er1 += v * v; }
  const g = Math.sqrt(er0 / er1); for (const ch of chans) for (let i = 0; i < ch.length; i++) ch[i] *= g;
  return chans;
}

// ───────────────────────── VINILO ─────────────────────────
export function vinyl(sr, sec = 4, seed = 5) {
  const R = rng(seed), n = Math.floor(sec * sr), o = new Float32Array(n);
  const hiss = noise(n, R); filt(hiss, 'bp', 5000, 0.5, sr);
  for (let i = 0; i < n; i++) o[i] = hiss[i] * 0.025;
  const clicks = Math.floor(sec * 22);
  for (let k = 0; k < clicks; k++) {
    const at = Math.floor(R() * (n - 400)), amp = Math.pow(R(), 3) * 0.9 + 0.05, L = 30 + Math.floor(R() * 200);
    for (let i = 0; i < L; i++) o[at + i] += (R() * 2 - 1) * amp * Math.exp(-i / (L / 4));
  }
  filt(o, 'hp', 700, 0.7, sr); filt(o, 'lp', 9000, 0.7, sr);
  // cruce suave para que el loop no haga clic
  const xf = Math.floor(0.05 * sr); for (let i = 0; i < xf; i++) { const g = i / xf; o[i] = o[i] * g + o[n - xf + i] * (1 - g); }
  return norm(o.slice(0, n - xf), 0.5);
}
