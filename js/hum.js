// LATIDO · hum.js — tararear → melodía
// Micro → detector de tono YIN en tiempo real → notas encajadas en la escala, el registro y la rejilla del beat.

// ── Detector de tono (YIN) en streaming ──
export class PitchTrack {
  constructor(sr) {
    this.D = Math.max(1, Math.round(sr / 12000)); this.fs = sr / this.D; this.sr = sr;
    this.W = Math.round(this.fs * .032); this.H = Math.round(this.fs * .01);
    this.tmin = Math.max(2, Math.floor(this.fs / 1300)); this.tmax = Math.ceil(this.fs / 75);
    this.x = new Float32Array(this.W + this.tmax + 4096); this.n = 0; this.t0 = null; // t0 = tiempo de x[0]
    this.acc = 0; this.accN = 0; this.d = new Float32Array(this.tmax + 2); this.next = null;
    // paso alto de 2º orden a 100 Hz: quita el bombo y el 808 que se cuelan por el micro
    const w = 2 * Math.PI * 100 / this.fs, cs = Math.cos(w), al = Math.sin(w) / Math.SQRT2, a0 = 1 + al;
    this.hb = [(1 + cs) / 2 / a0, -(1 + cs) / a0, (1 + cs) / 2 / a0, -2 * cs / a0, (1 - al) / a0]; this.hz = [0, 0, 0, 0];
  }
  hp(x) { const [b0, b1, b2, a1, a2] = this.hb, z = this.hz, y = b0 * x + b1 * z[0] + b2 * z[1] - a1 * z[2] - a2 * z[3]; z[1] = z[0]; z[0] = x; z[3] = z[2]; z[2] = y; return y; }
  // chunk: muestras del micro; t: tiempo del contexto de la primera muestra
  push(chunk, t) {
    const D = this.D, out = [], need = this.W + this.tmax;
    const exp = this.t0 == null ? null : this.t0 + (this.n * D + this.accN) / this.sr;
    if (exp == null || Math.abs(exp - t) > .05) { this.n = 0; this.acc = 0; this.accN = 0; this.t0 = t; this.next = 0; this.hz = [0, 0, 0, 0]; } // hueco: se reengancha
    for (let i = 0; i < chunk.length; i++) {
      this.acc += chunk[i];
      if (++this.accN === D) {
        if (this.n === this.x.length) { // desplaza el búfer
          const drop = this.next; this.x.copyWithin(0, drop, this.n); this.n -= drop; this.next = 0; this.t0 += drop * D / this.sr;
        }
        this.x[this.n++] = this.hp(this.acc / D); this.acc = 0; this.accN = 0;
      }
    }
    while (this.next + need <= this.n) { out.push(this.frame(this.next)); this.next += this.H; }
    return out;
  }
  frame(off) {
    const { x, W, tmin, tmax, d, fs } = this;
    let e = 0; for (let j = 0; j < W; j++) e += x[off + j] * x[off + j];
    e = Math.sqrt(e / W);
    const t = this.t0 + (off + W / 2) * this.D / this.sr;
    if (e < 1e-4) return { t, f: 0, c: 0, e };
    let run = 0; d[0] = 1;
    for (let tau = 1; tau <= tmax; tau++) {
      let s = 0; for (let j = 0; j < W; j++) { const v = x[off + j] - x[off + j + tau]; s += v * v; }
      run += s; d[tau] = run ? s * tau / run : 1;
    }
    let tau = -1;
    for (let k = tmin; k <= tmax; k++) if (d[k] < .18) { while (k + 1 <= tmax && d[k + 1] < d[k]) k++; tau = k; break; }
    if (tau < 0) return { t, f: 0, c: 0, e };
    const a = d[tau - 1], b = d[tau], c = tau + 1 <= tmax ? d[tau + 1] : b, den = a + c - 2 * b;
    const sh = den > 0 ? Math.max(-1, Math.min(1, (a - c) / (2 * den))) : 0;
    return { t, f: fs / (tau + sh), c: 1 - b, e };
  }
}

const med = a => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const pct = (a, q) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };

// frames: [{ s (paso relativo al inicio, con decimales), f, c, e }]
// opt: { len (pasos grabados), quant (1|2|4), row(r) → midi de la fila, rows, pcs (Set de clases de tono de la escala), start (posición en el loop) }
export function humNotes(frames, opt) {
  const { len, quant: q, row, rows, pcs, start } = opt;
  frames = frames.filter(f => f.s > -.6 && f.s < len + .2).sort((a, b) => a.s - b.s);
  const gate = Math.max(.004, .1 * pct(frames.map(f => f.e), .9));
  const M = frames.map(f => f.f > 70 && f.f < 1400 && f.c > .78 && f.e > gate ? 69 + 12 * Math.log2(f.f / 440) : null);
  const vm = M.filter(m => m != null);
  if (vm.length < 8) return { notes: [], voiced: vm.length };
  // 1) afinación global (si tarareas todo un poco alto o bajo, se corrige)
  let cx = 0, cy = 0; for (const m of vm) { const a = 2 * Math.PI * (m - Math.round(m)); cx += Math.cos(a); cy += Math.sin(a); }
  const tune = Math.hypot(cx, cy) / vm.length > .3 ? Math.atan2(cy, cx) / (2 * Math.PI) : 0;
  // 2) ¿lo has tarareado en otra tonalidad? se transporta respetando la forma de la melodía
  const sm = vm.filter((_, i) => i % 2 === 0);
  const err = sh => { let t = 0; for (const v of sm) { const m = v - tune + sh, r = Math.round(m); let best = 9; for (let d = -2; d <= 2; d++) if (pcs.has((((r + d) % 12) + 12) % 12)) best = Math.min(best, Math.abs(m - (r + d))); t += best; } return t / sm.length; };
  let shift = 0, be = err(0);
  for (let sh = -5; sh <= 6; sh++) { if (!sh) continue; const e = err(sh); if (e < be - .1) { be = e; shift = sh; } }
  // 3) octava que mejor cabe en el registro de la melodía
  const lo = row(0), hi = row(rows - 1), mid = row(Math.floor(rows / 2) - 1), mm = med(sm) - tune + shift;
  let oct = 0, bestFit = -1;
  for (let o = -48; o <= 48; o += 12) { const fit = sm.filter(v => v - tune + shift + o >= lo - 1 && v - tune + shift + o <= hi + 1).length - Math.abs(mm + o - mid) / 100; if (fit > bestFit) { bestFit = fit; oct = o; } }
  const fix = m => { m += shift + oct - tune; while (m < lo - 1) m += 12; while (m > hi + 1) m -= 12; return m; };
  const snap = m => { let br = 0, bd = 99; for (let r = 0; r < rows; r++) { const d = Math.abs(row(r) - m); if (d < bd) { bd = d; br = r; } } return br; };
  const R = M.map(m => m == null ? null : snap(fix(m)));
  // 4) trocea por fotogramas: silencio, cambio de nota estable (≥ 40 ms) o nuevo ataque de la voz
  const segs = []; let cur = null, gap = 0, cand = -1, candN = 0, candI = 0;
  const close = (i1) => { if (cur && i1 >= cur.i0) { cur.i1 = i1; segs.push(cur); } cur = null; cand = -1; candN = 0; };
  const refRow = (c, i) => { const a = []; for (let j = Math.max(c.i0, i - 6); j < i; j++) if (R[j] != null) a.push(fix(M[j])); return a.length ? snap(med(a)) : R[c.i0]; };
  for (let i = 0; i < frames.length; i++) {
    const r = R[i];
    if (r == null) { if (cur && ++gap >= 3) close(i - gap); continue; }
    gap = 0;
    if (!cur) { cur = { i0: i, pk: frames[i].e }; continue; }
    // nuevo ataque: la energía se dispara tras un valle claro
    if (i - cur.i0 >= 8) {
      let mi = i - 1; for (let j = i - 6; j < i; j++) if (j > cur.i0 && frames[j].e < frames[mi].e) mi = j;
      if (frames[i].e > 2.2 * frames[mi].e && frames[mi].e < .4 * cur.pk && mi - cur.i0 >= 5) { close(mi); cur = { i0: mi + 1, pk: frames[i].e }; continue; }
    }
    cur.pk = Math.max(cur.pk, frames[i].e);
    const ref = refRow(cur, i);
    if (r !== ref) { if (r === cand) candN++; else { cand = r; candN = 1; candI = i; } if (candN >= 4) { close(candI - 1); cur = { i0: candI, pk: frames[i].e }; for (let j = candI; j <= i; j++) cur.pk = Math.max(cur.pk, frames[j].e); } }
    else { cand = -1; candN = 0; }
  }
  if (cur) close(frames.length - 1);
  // trozos muy cortos (el deslizamiento al empezar una nota): se unen al siguiente si va pegado, si no se descartan
  for (let i = 0; i < segs.length; i++) {
    const g = segs[i];
    if (g.i1 - g.i0 + 1 < 5) { const n = segs[i + 1]; if (n && n.i0 - g.i1 <= 2) n.i0 = g.i0; segs.splice(i, 1); i--; }
  }
  if (!segs.length) return { notes: [], voiced: vm.length };
  const notes = segs.map(g => {
    const a = []; for (let j = g.i0 + (g.i1 - g.i0 >= 10 ? 3 : 0); j <= g.i1; j++) if (M[j] != null) a.push(fix(M[j]));
    return { on: frames[g.i0].s, off: frames[g.i1].s, r: snap(med(a)), pk: g.pk };
  });
  // 5) tu retraso al cantar (o el del micro) se mide y se compensa: casi nadie entra justo en el golpe
  let px = 0, py = 0; for (const n of notes) { const a = 2 * Math.PI * n.on; px += Math.cos(a); py += Math.sin(a); }
  let lag = Math.atan2(py, px) / (2 * Math.PI);
  if (Math.hypot(px, py) / notes.length < .35) lag = .25;
  else { // ¿un paso antes o después? gana el desfase que deja las notas en tiempos y corcheas (como se compone de verdad)
    const wpos = L => notes.reduce((a, n) => { const p = ((Math.round(n.on - L) % 16) + 16) % 16; return a + (p % 4 === 0 ? 1 : p % 2 === 0 ? .7 : .25); }, 0) / notes.length + (L >= -.12 && L <= .92 ? .12 : L <= 1.92 ? .05 : 0);
    // hasta ~2,5 pasos de retraso: cubre auriculares Bluetooth
    let best = -1, bl = lag; for (const L of [lag - 1, lag, lag + 1, lag + 2]) if (L > -.4 && L < 2.6) { const w = wpos(L); if (w > best + 1e-9) { best = w; bl = L; } }
    lag = bl;
  }
  // 6) cuantizar: inicio a la rejilla, duración mínima una celda, sin solapes
  const pkMax = Math.max(...notes.map(n => n.pk));
  let out = notes.map(n => { const s0 = Math.round((n.on - lag) / q) * q, e0 = n.off - lag + .2; return { s: s0, l: Math.max(q, Math.round((e0 - s0) / q) * q), r: n.r, v: Math.round((.72 + .28 * n.pk / pkMax) * 100) / 100 }; })
    .filter(n => n.s >= 0 && n.s < len);
  out.sort((a, b) => a.s - b.s || b.l - a.l);
  for (let i = 1; i < out.length; i++) if (out[i].s === out[i - 1].s) { // dos notas al mismo golpe: la segunda pasa a la siguiente celda si cabe
    if (out[i].l > q) { out[i].s += q; out[i].l -= q; } else { out.splice(i, 1); i--; }
  }
  out.sort((a, b) => a.s - b.s);
  for (let i = 0; i < out.length; i++) { const nx = out[i + 1]; if (nx && out[i].s + out[i].l > nx.s) out[i].l = nx.s - out[i].s; if (out[i].s + out[i].l > len) out[i].l = len - out[i].s; }
  out = out.filter(n => n.l > 0);
  return { notes: out.map(n => ({ t: (start + n.s) % 64, r: n.r, l: Math.min(n.l, 64 - (start + n.s) % 64, 16), v: n.v })), voiced: vm.length, shift, tune, lag };
}

// ── Micro: AudioWorklet (o ScriptProcessor si no hay) ──
export async function openMic(ctx, onchunk) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: false, channelCount: 1 } });
  const src = ctx.createMediaStreamSource(stream), sink = ctx.createGain(); sink.gain.value = 0; sink.connect(ctx.destination);
  let node;
  try {
    node = new AudioWorkletNode(ctx, 'latido-cap', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1] });
    node.port.onmessage = e => onchunk(e.data.d, e.data.t);
  } catch (e) {
    node = ctx.createScriptProcessor(2048, 1, 1);
    node.onaudioprocess = ev => onchunk(ev.inputBuffer.getChannelData(0).slice(), ev.playbackTime - ev.inputBuffer.duration);
  }
  src.connect(node); node.connect(sink);
  return () => {
    try { if (node.port) node.port.postMessage('stop'); } catch (e) { }
    try { src.disconnect(); node.disconnect(); sink.disconnect(); } catch (e) { }
    stream.getTracks().forEach(t => t.stop());
  };
}
