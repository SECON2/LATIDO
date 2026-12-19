// LATIDO · engine.js — motor de audio (Web Audio puro, sin librerías)
// Programador con lookahead en un Worker, mezcla por pistas, master con glue + saturación + limitador,
// y el mismo grafo sirve para el render offline (exportar WAV / stems).
import { renderDrum, pluckString, hall, vinyl, riser } from './dsp.js';
import { FX, DRUMS, BASS, USER, LANES, INST } from './sounds.js';
import { eventsAt, sound, TRACKS, songBars, sectionAt, bassRoot, cfg } from './gen.js';
const DRUM_SET = new Set(['kick', 'snare', 'hat', 'open', 'perc']);
import { getBytes } from './lib.js';
import { G } from './genres.js';
import { SND } from './snd.js';

const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
const SETS = {
  piano: [33, 36, 39, 42, 45, 48, 51, 54, 57, 60, 63, 66, 69, 72, 75, 78, 81, 84, 87, 90, 93, 96],
  rhodes: [40, 45, 50, 55, 59, 62, 65, 71, 76, 81, 86, 91, 96],
};
const PAN = { kick: 0, snare: 0, hat: .14, open: -.1, perc: -.2, bass: 0, chords: 0, mel: .04, fx: 0 };
const LOOK = 0.16;
const SILENT = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';
export const volGain = v => v * v * 1.5625;
const LIM_URL = new URL('./limiter.js', import.meta.url).href;
const CEIL = 0.891; // −1 dBFS
// empuje del limitador según la «Pegada» del master (dB)
const limDrive = punch => Math.pow(10, (2 + punch * 5.5) / 20);

const curveCache = new Map();
function satCurve(d) {
  const k = Math.round(d * 100) / 100; if (curveCache.has(k)) return curveCache.get(k);
  const n = 2048, c = new Float32Array(n), td = Math.tanh(k || .01);
  for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; c[i] = Math.tanh((k || .01) * x) / td; }
  curveCache.set(k, c); return c;
}
function clipCurve() {
  const n = 4096, c = new Float32Array(n);
  for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1, a = Math.abs(x); c[i] = Math.sign(x) * (a < .9 ? a : .9 + .09 * Math.tanh((a - .9) / .09)); }
  return c;
}
const CLIP = clipCurve();
// saturación suave de master: ganancia unitaria en señales bajas, redondea picos
const softCache = new Map();
function softCurve(d) {
  const k = Math.round(d * 100) / 100; if (softCache.has(k)) return softCache.get(k);
  const n = 2048, c = new Float32Array(n);
  for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; c[i] = Math.tanh(k * x) / k; }
  softCache.set(k, c); return c;
}

export class Engine {
  constructor() {
    this.ctx = null; this.g = null; this.playing = false; this.mode = 'loop';
    this.buf = new Map(); this.samples = {}; this.loading = {}; this.q = []; this.onstep = null; this.onend = null; this.onkick = null;
    this.wlOk = new WeakSet(); this.ubase = new Map(); this.uload = new Map(); this.smp = new Map(); this.sload = new Map();
  }

  // ── Mis sonidos: decodifica, recorta y normaliza el sample del usuario (una vez) ──
  decodeAny(ab) {
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const c = this.ctx || (this.dctx = this.dctx || new OAC(1, 1, 48000));
    return new Promise((ok, ko) => { const r = c.decodeAudioData(ab, ok, ko); if (r && r.catch) r.catch(ko); });
  }
  loadUser(id) {
    if (this.ubase.has(id)) return Promise.resolve(this.ubase.get(id));
    if (this.uload.has(id)) return this.uload.get(id);
    const m = USER[id]; if (!m) return Promise.resolve(null);
    const pr = getBytes(id).then(ab => ab ? this.decodeAny(ab) : null).then(buf => {
      if (!buf) return null;
      const sr = buf.sampleRate, s0 = Math.floor(m.start * sr), s1 = Math.min(buf.length, Math.ceil(m.end * sr)), n = Math.max(1, s1 - s0);
      const C = Math.min(2, buf.numberOfChannels), out = new AudioBuffer({ length: n, sampleRate: sr, numberOfChannels: C });
      const fi = Math.min(n, Math.round(.0005 * sr)), fo = Math.min(n, Math.round(.006 * sr));
      for (let c = 0; c < C; c++) {
        const d = buf.getChannelData(c), o = new Float32Array(n);
        for (let i = 0; i < n; i++) o[i] = (d[s0 + i] || 0) * m.gain;
        for (let i = 0; i < fi; i++) o[i] *= i / fi;
        for (let i = 0; i < fo; i++) o[n - 1 - i] *= i / fo;
        out.copyToChannel(o, c);
      }
      this.ubase.set(id, out); return out;
    }).catch(e => { console.warn('user sample', id, e); return null; }).finally(() => this.uload.delete(id));
    this.uload.set(id, pr); return pr;
  }
  // ── Sonidos de serie grabados (assets/snd): se descargan al usarlos y quedan en caché ──
  loadSmp(id) {
    if (this.smp.has(id)) return Promise.resolve(this.smp.get(id));
    if (this.sload.has(id)) return this.sload.get(id);
    const m = SND[id]; if (!m) return Promise.resolve(null);
    const pr = Promise.all(m.f.map(f => fetch(new URL(`../assets/snd/${f}`, import.meta.url)).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(ab => this.decodeAny(ab)).then(b => this.trimLead(b))))
      .then(list => { this.smp.set(id, list); this.sload.delete(id); if (id.startsWith('i/')) this.evict(id); return list; })
      .catch(e => { console.warn('snd', id, e); this.sload.delete(id); return null; });
    this.sload.set(id, pr); return pr;
  }
  evict(keep) {
    this.iuse = (this.iuse || []).filter(i => i !== keep); this.iuse.push(keep);
    const busy = new Set(this.p ? this.smpRefs(this.p) : []);
    while (this.iuse.length > 6) { const i = this.iuse.findIndex(x => !busy.has(x) && x !== keep); if (i < 0) break; this.smp.delete(this.iuse[i]); this.iuse.splice(i, 1); }
  }
  // zona más cercana de un instrumento multimuestra (si empata, mejor bajar que subir)
  zoneOf(id, midi) {
    const list = this.smp.get(id), m = SND[id]; if (!list || !m) return null;
    let bi = 0, bd = 1e9;
    for (let i = 0; i < m.n.length; i++) { const d = Math.abs(m.n[i] - midi) + (m.n[i] < midi ? .1 : 0); if (d < bd) { bd = d; bi = i; } }
    return { buf: list[bi], rate: Math.pow(2, (midi - m.n[bi]) / 12), g: m.g || 1 };
  }
  // quita el relleno inicial del MP3 (el golpe empieza en la muestra 0)
  trimLead(b) {
    const d = b.getChannelData(0); let pk = 0; for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > pk) pk = a; }
    let i0 = 0; const th = pk * .01; while (i0 < d.length && Math.abs(d[i0]) < th) i0++;
    i0 = Math.max(0, i0 - Math.round(b.sampleRate * .0004)); if (i0 < 2) return b;
    const n = b.length - i0, o = new AudioBuffer({ length: n, sampleRate: b.sampleRate, numberOfChannels: b.numberOfChannels });
    for (let c = 0; c < b.numberOfChannels; c++) o.copyToChannel(b.getChannelData(c).subarray(i0), c);
    return o;
  }
  smpRefs(p) {
    const ids = new Set();
    for (const l of LANES) { const s = sound(l, p.drums[l].sound); if (s.smp) { ids.add(s.smp); if (s.alt) ids.add(s.alt); } }
    const b = sound('bass', p.bass.sound); if (b.smp) ids.add(b.smp);
    for (const tr of ['chords', 'mel']) { const P = sound(tr, p[tr].sound).p; if (P.kind === 'ms') ids.add(P.set); if (P.soft) ids.add(P.soft); }
    ['fx/crash', 'fx/impact', 'fx/revcrash', 'fx/down'].forEach(i => ids.add(i));
    return [...ids].filter(i => SND[i]);
  }
  userRefs(p) {
    const ids = [];
    for (const l of LANES) { const s = sound(l, p.drums[l].sound); if (s.u && USER[s.u]) ids.push(s.u); }
    for (const t of ['bass', 'chords', 'mel']) { const b = sound(t, p[t].sound); if (b.u && USER[b.u]) ids.push(b.u); }
    return ids;
  }
  async ready(p) {
    const wl = this.wlp ? Promise.race([this.wlp, new Promise(r => setTimeout(r, 600))]) : null; // el limitador listo antes del primer golpe
    await Promise.all([wl, ...this.userRefs(p).map(id => this.loadUser(id)), ...this.smpRefs(p).map(id => this.loadSmp(id))]); if (this.ctx) this.warm(p);
  }
  // golpe propio con mutación (afinación va por playbackRate; cola, tono y saturación se hornean)
  userDrum(S) {
    const base = this.ubase.get(S.u); if (!base) { this.loadUser(S.u); return null; }
    return this.bake(base, S.p, 'u|' + S.u);
  }
  bake(base, p, id) {
    if (!((p.decay || 1) < 1) && !p.tone && !p.drive) return base;
    const key = id + JSON.stringify(p); let b = this.buf.get(key); if (b) return b;
    const sr = base.sampleRate, C = base.numberOfChannels;
    const n = Math.min(base.length, Math.max(Math.round(.03 * sr), Math.round(base.length * (p.decay || 1)))), fs = Math.round(n * .35);
    const t = p.tone || 0, klp = Math.exp(-2 * Math.PI * (20000 * Math.exp(Math.min(0, t) * 2.1)) / sr), khp = Math.exp(-2 * Math.PI * (30 * Math.exp(Math.max(0, t) * 2.3)) / sr);
    const k = 1 + (p.drive || 0) * 5, td = Math.tanh(k), chans = []; let pk = 0;
    for (let c = 0; c < C; c++) {
      const d = base.getChannelData(c), o = new Float32Array(n); let l1 = 0, l2 = 0, h1 = 0, h2 = 0;
      for (let i = 0; i < n; i++) {
        let v = d[i];
        if (t < 0) { l1 = v + (l1 - v) * klp; l2 = l1 + (l2 - l1) * klp; v = l2; }
        else if (t > 0) { h1 = v + (h1 - v) * khp; const a = v - h1; h2 = a + (h2 - a) * khp; v = a - h2; }
        if (p.drive) v = Math.tanh(k * v) / td;
        if (n < base.length && i > fs) { const f = (i - fs) / (n - fs); v *= (1 - f) * (1 - f); }
        o[i] = v; const a = Math.abs(v); if (a > pk) pk = a;
      }
      chans.push(o);
    }
    b = new AudioBuffer({ length: n, sampleRate: sr, numberOfChannels: C });
    const g = pk > 0 ? .9 / pk : 1;
    chans.forEach((o, c) => { for (let i = 0; i < n; i++) o[i] *= g; b.copyToChannel(o, c); });
    this.buf.set(key, b); return b;
  }
  async previewUser(id) {
    this.unlock(); const b = await this.loadUser(id); if (!b) return;
    if (this.pv) { try { this.pv.stop(); } catch (e) { } }
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = b; g.gain.value = .8;
    s.connect(g); g.connect(this.ctx.destination); s.start(this.ctx.currentTime + .01); this.pv = s;
  }

  // Limitador AudioWorklet: se carga por contexto (vivo y offline)
  async loadWorklet(ctx) {
    if (this.wlOk.has(ctx)) return true;
    if (!ctx.audioWorklet || typeof AudioWorkletNode === 'undefined') return false;
    try { await ctx.audioWorklet.addModule(LIM_URL); this.wlOk.add(ctx); return true; } catch (e) { console.warn('limiter', e); return false; }
  }
  attachLimiter(g, remix = true) {
    const node = new AudioWorkletNode(g.ctx, 'latido-limiter', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2], channelCount: 2, channelCountMode: 'explicit', channelInterpretation: 'speakers' });
    node.parameters.get('ceil').value = CEIL;
    try { g.limIn.disconnect(); } catch (e) { }
    g.limIn.connect(node); node.connect(g.out); g.wl = node;
    if (g.clip) { try { g.clip.disconnect(); } catch (e) { } g.lim = g.clip = null; }
    g.out.gain.value = 1;
    if (remix && g.p) this.mixTo(g, g.p);
  }

  // Debe llamarse dentro de un gesto del usuario (toque)
  unlock() {
    try { if (navigator.audioSession && !this.micOn && navigator.audioSession.type !== 'playback') navigator.audioSession.type = 'playback'; } catch (e) { }
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC({ latencyHint: 'interactive' });
      this.wlp = this.loadWorklet(this.ctx).then(ok => { if (ok && this.g && !this.g.wl && this.g.limIn) this.attachLimiter(this.g); });
      this.sr = this.ctx.sampleRate;
      this.noiseBuf = this.makeNoise(this.ctx);
      this.ctx.onstatechange = () => { if (this.ctx.state !== 'running' && document.visibilityState === 'visible') this.ctx.resume().catch(() => { }); };
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && this.ctx.state !== 'running') this.ctx.resume().catch(() => { }); });
      const w = new Blob(["let id=null;onmessage=e=>{if(e.data==='go'){if(!id)id=setInterval(()=>postMessage(0),20)}else{clearInterval(id);id=null}}"], { type: 'text/javascript' });
      this.worker = new Worker(URL.createObjectURL(w));
      this.worker.onmessage = () => this.tick();
      ['piano', 'rhodes'].forEach(s => this.loadSet(s));
    }
    const s = this.ctx.createBufferSource(); s.buffer = this.ctx.createBuffer(1, 1, 22050); s.connect(this.ctx.destination); s.start(0);
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => { });
    if (!navigator.audioSession && !this.html) { try { this.html = new Audio(SILENT); this.html.loop = true; this.html.play().catch(() => { }); } catch (e) { } }
    return this.ctx;
  }

  irFor(ctx) {
    this.irs = this.irs || {};
    return this.irs[ctx.sampleRate] || (this.irs[ctx.sampleRate] = this.makeIR(ctx));
  }
  makeIR(ctx) {
    const [l, r] = hall(ctx.sampleRate);
    const b = ctx.createBuffer(2, l.length, ctx.sampleRate); b.copyToChannel(l, 0); b.copyToChannel(r, 1); return b;
  }
  makeNoise(ctx) { const n = ctx.sampleRate * 2, b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; return b; }

  async loadSet(name) {
    if (this.samples[name] || this.loading[name]) return this.loading[name];
    this.loading[name] = Promise.all(SETS[name].map(async m => {
      const r = await fetch(new URL(`../assets/${name}/${m}.mp3`, import.meta.url)); const ab = await r.arrayBuffer();
      const buf = await new Promise((ok, ko) => this.ctx.decodeAudioData(ab, ok, ko));
      const d = buf.getChannelData(0); let i = 0; while (i < d.length && Math.abs(d[i]) < 0.003) i++;
      return { m, buf, off: Math.max(0, i - 24) / buf.sampleRate };
    })).then(list => { this.samples[name] = list; return list; }).catch(e => { console.warn('samples', name, e); this.loading[name] = null; });
    return this.loading[name];
  }

  // ── Buffers de batería (render JS, con caché) ──
  drumBuf(ctx, track, ref, vi, alt) {
    const s = sound(track, ref);
    if (s.u) return this.userDrum(s) || this.drumBuf(ctx, track, { id: Object.keys(DRUMS[track])[0] });
    if (s.smp) {
      const list = this.smp.get(alt && s.alt ? s.alt : s.smp);
      if (list) { const i = (vi || 0) % list.length; return this.bake(list[i], s.p, 's|' + (alt ? s.alt : s.smp) + i + '|'); }
      this.loadSmp(s.smp); if (s.alt) this.loadSmp(s.alt);
      return this.drumBuf(ctx, track, { id: s.fb || Object.keys(DRUMS[track])[0] });
    }
    const key = ctx.sampleRate + '|' + JSON.stringify(s.p) + (s.seed || 1);
    let b = this.buf.get(key);
    if (!b) {
      const f = renderDrum(s.fn, s.p, ctx.sampleRate, s.seed || 1);
      b = new AudioBuffer({ length: f.length, sampleRate: ctx.sampleRate, numberOfChannels: 1 }); b.copyToChannel(f, 0);
      this.buf.set(key, b);
    }
    return b;
  }
  fxBuf(ctx, kind, sec) {
    const key = ctx.sampleRate + '|fx|' + kind + (sec ? sec.toFixed(3) : '');
    let b = this.buf.get(key);
    if (!b) {
      const f = kind === 'riser' ? riser(sec, ctx.sampleRate) : renderDrum(FX[kind].fn, FX[kind].p, ctx.sampleRate, 3);
      b = new AudioBuffer({ length: f.length, sampleRate: ctx.sampleRate, numberOfChannels: 1 }); b.copyToChannel(f, 0); this.buf.set(key, b);
    }
    return b;
  }
  ksBuf(ctx, p, midi) {
    const key = ctx.sampleRate + '|ks|' + midi + JSON.stringify(p);
    let b = this.buf.get(key);
    if (!b) {
      const f = pluckString(midi, ctx.sampleRate, p);
      b = new AudioBuffer({ length: f.length, sampleRate: ctx.sampleRate, numberOfChannels: 1 }); b.copyToChannel(f, 0); this.buf.set(key, b);
    }
    return b;
  }
  vinylBuf(ctx) {
    const key = ctx.sampleRate + '|vinyl'; let b = this.buf.get(key);
    if (!b) { const f = vinyl(ctx.sampleRate); b = new AudioBuffer({ length: f.length, sampleRate: ctx.sampleRate, numberOfChannels: 1 }); b.copyToChannel(f, 0); this.buf.set(key, b); }
    return b;
  }
  // Pre-renderiza el kit para que el primer golpe no tenga retardo
  warm(p) {
    if (!this.ctx) return;
    for (const l of ['kick', 'snare', 'hat', 'open', 'perc']) this.drumBuf(this.ctx, l, p.drums[l].sound);
    for (const tr of ['chords', 'mel']) { const s = sound(tr, p[tr].sound).p; if (s.kind === 'sample') this.loadSet(s.set); }
    for (const id of this.smpRefs(p)) if (!this.smp.has(id)) this.loadSmp(id);
    for (const id of this.userRefs(p)) if (!this.ubase.has(id)) this.loadUser(id).then(() => { for (const l of ['kick', 'snare', 'hat', 'open', 'perc']) this.drumBuf(this.ctx, l, p.drums[l].sound); });
  }

  // ── Grafo ──
  graph(ctx, p, opt = {}) {
    const g = { ctx, tr: {}, nodes: [] }, gn = (v = 1) => { const n = ctx.createGain(); n.gain.value = v; return n; };
    g.sum = gn(); g.out = gn(opt.stem ? .5 : 0.94);
    g.sec = ctx.createBiquadFilter(); g.sec.type = 'lowpass'; g.sec.frequency.value = 20000; g.sec.Q.value = .5;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 26; hp.Q.value = .6;
    const mud = ctx.createBiquadFilter(); mud.type = 'peaking'; mud.frequency.value = 280; mud.Q.value = .9; mud.gain.value = -1.5;
    const air = ctx.createBiquadFilter(); air.type = 'highshelf'; air.frequency.value = 7500; air.gain.value = 2.5;
    // graves en mono (< 120 Hz): el lateral se filtra y se resta, el 808 y el kick quedan centrados y firmes
    const spl = ctx.createChannelSplitter(2), mrg = ctx.createChannelMerger(2), side = ctx.createGain(), sl = ctx.createBiquadFilter(), L2 = gn(), R2 = gn(), nL = gn(-1), half = gn(.5), nhalf = gn(-.5);
    side.channelCount = 1; side.channelCountMode = 'explicit'; sl.type = 'lowpass'; sl.frequency.value = 120; sl.Q.value = .5;
    g.sum.connect(spl); spl.connect(half, 0); spl.connect(nhalf, 1); half.connect(side); nhalf.connect(side); side.connect(sl);
    spl.connect(L2, 0); spl.connect(R2, 1); sl.connect(nL); nL.connect(L2); sl.connect(R2);
    L2.connect(mrg, 0, 0); R2.connect(mrg, 0, 1); mrg.connect(g.sec); g.sec.connect(mud); mud.connect(air); air.connect(hp);
    if (opt.stem) { hp.connect(g.out); }
    else {
      g.trim = gn(.5);
      g.glue = ctx.createDynamicsCompressor(); g.glue.attack.value = .012; g.glue.release.value = .16; g.glue.knee.value = 8;
      g.make = gn(1);
      g.sat = ctx.createWaveShaper(); g.sat.oversample = '2x';
      g.limIn = gn(1);
      hp.connect(g.trim); g.trim.connect(g.glue); g.glue.connect(g.make); g.make.connect(g.sat); g.sat.connect(g.limIn);
      g.p = p;
      if (this.wlOk.has(ctx)) this.attachLimiter(g, false);
      else { // reserva si no hay AudioWorklet: compresor rápido + recorte suave
        g.lim = ctx.createDynamicsCompressor(); g.lim.threshold.value = -2; g.lim.ratio.value = 20; g.lim.attack.value = .001; g.lim.release.value = .07; g.lim.knee.value = 0;
        g.clip = ctx.createWaveShaper(); g.clip.curve = CLIP; g.clip.oversample = '4x';
        g.limIn.connect(g.lim); g.lim.connect(g.clip); g.clip.connect(g.out);
      }
    }
    if (!opt.offline) { g.an = ctx.createAnalyser(); g.an.fftSize = 512; g.out.connect(g.an); }
    g.out.connect(ctx.destination);
    // reverb + delay (envíos)
    g.rev = ctx.createConvolver(); g.rev.buffer = this.irFor(ctx); g.revRet = gn(.8); g.rev.connect(g.revRet); g.revRet.connect(g.sum);
    const dl = ctx.createDelay(2), dr = ctx.createDelay(2), fb = gn(.32), fb2 = gn(.32), dlf = ctx.createBiquadFilter(), pl = ctx.createStereoPanner(), pr = ctx.createStereoPanner();
    dlf.type = 'lowpass'; dlf.frequency.value = 3200; pl.pan.value = -.7; pr.pan.value = .7;
    g.dly = gn(1); g.dlyL = dl; g.dlyR = dr; g.dly.connect(dlf); dlf.connect(dl); dl.connect(pl); dl.connect(fb); fb.connect(dr); dr.connect(pr); dr.connect(fb2); fb2.connect(dl);
    g.dlyRet = gn(.5); pl.connect(g.dlyRet); pr.connect(g.dlyRet); g.dlyRet.connect(g.sum);
    for (const t of [...TRACKS, 'fx']) {
      const T = { in: gn(), duck: gn(), vol: gn(), pan: ctx.createStereoPanner(), rs: gn(0), ds: gn(0) };
      T.pan.pan.value = PAN[t] || 0;
      let head = T.in;
      if (t === 'mel' || t === 'chords') {
        T.flt = ctx.createBiquadFilter(); T.flt.type = 'lowpass'; T.flt.frequency.value = 20000; T.flt.Q.value = .4; head.connect(T.flt); head = T.flt;
        // hueco para la voz: −1.5 dB en la zona de presencia, la voz entra sin pelearse con el beat
        const voc = ctx.createBiquadFilter(); voc.type = 'peaking'; voc.frequency.value = 2900; voc.Q.value = .9; voc.gain.value = t === 'chords' ? -1.8 : -1; head.connect(voc); head = voc;
        // chorus estéreo analógico (dos líneas moduladas); su mezcla depende del instrumento
        const dL = ctx.createDelay(.05), dR = ctx.createDelay(.05), l1 = ctx.createOscillator(), l2 = ctx.createOscillator(), a1 = gn(.0021), a2 = gn(.0027), pL = ctx.createStereoPanner(), pR = ctx.createStereoPanner();
        dL.delayTime.value = .012; dR.delayTime.value = .0165; l1.frequency.value = .41; l2.frequency.value = .29; pL.pan.value = -1; pR.pan.value = 1;
        l1.connect(a1); a1.connect(dL.delayTime); l2.connect(a2); a2.connect(dR.delayTime); l1.start(); l2.start();
        T.cw = gn(0); head.connect(dL); head.connect(dR); dL.connect(pL); dR.connect(pR); pL.connect(T.cw); pR.connect(T.cw); T.cw.connect(T.duck);
      }
      head.connect(T.duck); T.duck.connect(T.vol); T.vol.connect(T.pan); T.pan.connect(g.sum); T.vol.connect(T.rs); T.rs.connect(g.rev); T.vol.connect(T.ds); T.ds.connect(g.dly);
      g.tr[t] = T;
    }
    g.tr.fx.rs.gain.value = .25;
    this.mixTo(g, p, opt);
    return g;
  }

  mixTo(g, p, opt = {}) {
    if (!g) return;
    const anySolo = TRACKS.some(t => p.mix[t].s), m = p.mix.master || { space: .5, punch: .5 }, now = g.ctx.currentTime;
    for (const t of TRACKS) {
      const mx = p.mix[t], T = g.tr[t];
      let on = !mx.m && (!anySolo || mx.s);
      if (opt.only) on = opt.only === t;
      T.vol.gain.setTargetAtTime(on ? volGain(mx.v) : 0, now, .015);
      T.rs.gain.value = (mx.rev || 0) * (.4 + m.space * 1.2);
      T.ds.gain.value = t === 'mel' ? (.08 + m.space * .2) : 0;
      if (T.cw) T.cw.gain.value = (sound(t, p[t].sound).p.chorus || 0) * .7;
    }
    g.tr.fx.vol.gain.value = opt.only && opt.only !== 'fx' ? 0 : .7;
    g.revRet.gain.value = .5 + m.space * .7;
    const beat = 60 / p.bpm; g.dlyL.delayTime.value = beat * .75; g.dlyR.delayTime.value = beat * .75;
    g.p = p;
    if (g.limIn) g.limIn.gain.value = g.wl ? limDrive(m.punch) : 1;
    if (g.glue) {
      g.glue.threshold.value = -12 - m.punch * 10; g.glue.ratio.value = 2 + m.punch * 2;
      g.make.gain.value = (this.MK ?? 1) * (1 + m.punch * .25);
      g.sat.curve = softCurve(.6 + m.punch * .8);
    }
  }
  mix(p) { if (this.g) this.mixTo(this.g, p); if (this.playing && this.R && this.R.vg) this.R.vg.gain.setTargetAtTime((p.vinyl || 0) * .22, this.ctx.currentTime, .08); }

  // ── Voces ──
  // R = { ctx, g, p, sd (duración de paso), lastOpen, lastBass, src:[] }
  track(R, t) { return R.g.tr[t].in; }
  keep(R, n) { if (R.src) { R.src.push(n); if (R.src.length > 600) R.src.splice(0, 200); } }

  // afinación del kick al tono del beat (raíz o quinta más cercana, ±3 semitonos)
  kickTune(R, S) {
    const m = S.smp && SND[S.smp]; if (!m || !m.f0 || R.p.ktune === false) return 1;
    const km = 69 + 12 * Math.log2(m.f0 / 440) + (S.p.pitch || 0);
    let best = 0, bd = 99;
    for (const pc of [R.p.root, (R.p.root + 7) % 12]) { let d = ((pc - km) % 12 + 18) % 12 - 6; if (Math.abs(d) < Math.abs(bd)) { bd = d; } }
    if (Math.abs(bd) <= 3) best = bd;
    return Math.pow(2, best / 12);
  }
  drum(R, lane, v, t, k, rate = 1, pr = 0, po = 0) {
    const { ctx } = R, ref = R.p.drums[lane].sound, S = sound(lane, ref);
    const hits = v === 6 ? 3 : v >= 3 ? v - 1 : 1, span = v === 6 ? 2 : 1, alt = v === 2 && !!S.alt && this.smp.has(S.alt);
    const live = (S.u && this.ubase.has(S.u)) || (S.smp && this.smp.has(alt ? S.alt : S.smp));
    let pr0 = live ? Math.pow(2, (S.p.pitch || 0) / 12) : 1;
    if (lane === 'kick' && live && S.smp) pr0 *= this.kickTune(R, S);
    const mg = live && S.smp ? (SND[alt ? S.alt : S.smp].g || 1) : 1;
    R.rr = R.rr || {};
    const nv = live && S.smp ? this.smp.get(alt ? S.alt : S.smp).length : 1;
    for (let i = 0; i < hits; i++) {
      const tt = t + i * span * R.sd / hits, s = ctx.createBufferSource(), gn = ctx.createGain();
      const n = nv > 1 ? nv : 1, vi = R.rr[lane] = n > 1 ? ((R.rr[lane] || 0) + 1 + Math.floor(Math.random() * (n - 1))) % n : 0; // nunca el mismo golpe dos veces seguidas
      s.buffer = this.drumBuf(ctx, lane, ref, vi, alt);
      let vel = v === 2 && !alt ? .5 : 1;
      if (v === 6) vel = [.95, .7, .82][i];
      else if (hits > 1) vel = .5 + .5 * (i + 1) / hits;
      if (lane === 'hat' && hits === 1) vel *= R.p.hum ? [1, .7, .87, .73][k % 4] : k % 2 === 1 ? .74 : 1; // acentos de batería real
      if (lane === 'hat' || lane === 'perc') vel *= 1 + (Math.random() - .5) * .14;
      s.playbackRate.value = rate * pr0 * (hits > 1 && lane === 'hat' ? 1 + i * .015 : 1) * (pr || po ? Math.pow(2, (po + i * pr) / 12) : 1);
      gn.gain.value = vel * mg * (alt ? .9 : 1);
      if (v === 2 && !alt && live && lane !== 'kick') { const lpf = ctx.createBiquadFilter(); lpf.type = 'lowpass'; lpf.frequency.value = 6500; lpf.Q.value = .5; s.connect(lpf); lpf.connect(gn); }
      else s.connect(gn);
      gn.connect(this.track(R, lane));
      s.start(tt); this.keep(R, s);
      if (lane === 'open') R.lastOpen = { gn, t: tt };
      if (lane === 'hat' && R.lastOpen && R.lastOpen.t < tt) { R.lastOpen.gn.gain.setTargetAtTime(0, tt, .01); R.lastOpen = null; }
    }
    if (lane === 'kick') this.duck(R, t);
  }

  duck(R, t) {
    const d = (G[R.p.genre].duck || .2);
    const b = R.g.tr.bass.duck.gain; b.setTargetAtTime(1 - d * 1.4, t, .002); b.setTargetAtTime(1, t + .045, .05);
    for (const tr of ['chords', 'mel']) { const x = R.g.tr[tr].duck.gain; x.setTargetAtTime(1 - d * .7, t, .004); x.setTargetAtTime(1, t + .05, .08); }
  }

  // 808 propio: se afina solo (playbackRate) a cada nota del bajo, con glides incluidos
  bassUser(R, e, t, S, buf, root0) {
    const { ctx } = R, P = S.p, root = root0 ?? (USER[S.u] && USER[S.u].root) ?? 36, dur = e.len * R.sd;
    if (R.lastBass) { R.lastBass.vca.gain.setTargetAtTime(0, t, .006); R.lastBass = null; }
    const off = 12 * Math.max(-2, Math.min(2, Math.round((root - bassRoot(R.p, 0)) / 12)));
    const rate = m => Math.pow(2, (m + off - root) / 12);
    const src = ctx.createBufferSource(), vca = ctx.createGain(); src.buffer = buf;
    const r0 = rate(e.midi); let cur = r0;
    src.playbackRate.setValueAtTime(r0, t);
    for (const gl of e.glides) { const tg = t + gl.dt * R.sd, nr = rate(gl.midi); src.playbackRate.setValueAtTime(cur, tg); src.playbackRate.exponentialRampToValueAtTime(nr, tg + P.glide); cur = nr; }
    let head = src;
    if (P.drive > .02) { const sh = ctx.createWaveShaper(), post = ctx.createGain(); sh.curve = satCurve(.6 + P.drive * 5); sh.oversample = '2x'; post.gain.value = 1 / (1 + P.drive * .55); head.connect(sh); sh.connect(post); head = post; }
    if (P.tone < 19000) { const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = P.tone; lp.Q.value = .7; head.connect(lp); head = lp; }
    head.connect(vca); vca.connect(this.track(R, 'bass'));
    vca.gain.setValueAtTime(1, t);
    const natural = buf.duration / Math.min(r0, cur);
    if (P.decay < natural - .05) vca.gain.setTargetAtTime(0, t + P.decay * .45, P.decay * .2);
    const end = t + Math.min(dur, natural, P.decay * 1.6 + .05);
    vca.gain.setTargetAtTime(0, end, .012);
    src.start(t); src.stop(end + .1); this.keep(R, src);
    R.lastBass = { vca, end };
  }

  bass(R, e, t) {
    const S0 = sound('bass', R.p.bass.sound);
    if (S0.u) { const b = this.ubase.get(S0.u); if (b) return this.bassUser(R, e, t, S0, b); this.loadUser(S0.u); }
    if (S0.smp) { const l = this.smp.get(S0.smp); if (l) return this.bassUser(R, e, t, S0, l[0], SND[S0.smp].root); this.loadSmp(S0.smp); }
    const { ctx } = R, P = S0.u || S0.smp ? BASS[S0.fb || 'b_sucio'].p : S0.p, f = mtof(e.midi), dur = e.len * R.sd;
    if (R.lastBass) { R.lastBass.vca.gain.setTargetAtTime(0, t, .006); R.lastBass = null; }
    const vca = ctx.createGain(), sh = ctx.createWaveShaper(), lp = ctx.createBiquadFilter(), pre = ctx.createGain(), post = ctx.createGain();
    lp.type = 'lowpass'; lp.frequency.value = P.tone; lp.Q.value = .7;
    sh.curve = satCurve(.6 + P.drive * 5); sh.oversample = '2x';
    pre.gain.value = 1; post.gain.value = 1 / (1 + P.drive * .55);
    const oscs = [];
    if (P.wave === 'reese') {
      for (const det of [-14, 14]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.detune.value = det; const og = ctx.createGain(); og.gain.value = .35; o.connect(og); og.connect(pre); oscs.push(o); }
      const sub = ctx.createOscillator(); sub.type = 'sine'; const sg = ctx.createGain(); sg.gain.value = .7; sub.connect(sg); sg.connect(post); oscs.push(sub);
    } else { const o = ctx.createOscillator(); o.type = 'sine'; o.connect(pre); oscs.push(o); }
    pre.connect(sh); sh.connect(lp); lp.connect(post); post.connect(vca); vca.connect(this.track(R, 'bass'));
    for (const o of oscs) {
      const fr = o.frequency;
      fr.setValueAtTime(f * Math.pow(2, P.punch / 12), t); fr.exponentialRampToValueAtTime(f, t + P.pt);
      let cur = f;
      for (const gl of e.glides) { const tg = t + gl.dt * R.sd, nf = mtof(gl.midi); fr.setValueAtTime(cur, tg); fr.exponentialRampToValueAtTime(nf, tg + P.glide); cur = nf; }
    }
    vca.gain.setValueAtTime(0, t); vca.gain.linearRampToValueAtTime(1, t + .004);
    vca.gain.setTargetAtTime(0, t + .006, P.decay / 3);
    const end = t + Math.min(dur, P.decay * 2.4);
    vca.gain.setTargetAtTime(0, end, .012);
    for (const o of oscs) { o.start(t); o.stop(end + .12); this.keep(R, o); }
    R.lastBass = { vca, end };
  }

  note(R, tr, midi, t, dur, vel, pan = 0) { const S = sound(tr, R.p[tr].sound); return this.voice(R, tr, S, midi, t, dur, vel, pan); }
  voice(R, tr, S, midi, t, dur, vel, pan = 0) {
    const P = S.p, TRI = { osc: [{ w: 'triangle', g: 1 }], amp: { a: .003, d: .6, s: .3, r: .3 }, gain: .4 };
    if (P.kind === 'synth') return this.synth(R, tr, P, midi, t, dur, vel, pan);
    const { ctx } = R; let buf, rate = 1, off = 0, zg = 1, tone = P.tone || 18000;
    if (P.kind === 'ks') buf = this.ksBuf(ctx, P, midi);
    else if (P.kind === 'ms') {
      const z = this.zoneOf(P.set, midi);
      if (!z) { this.loadSmp(P.set); const F = INST[S.fb]; return F && F.p.kind !== 'ms' ? this.voice(R, tr, F, midi, t, dur, vel, pan) : this.synth(R, tr, TRI, midi, t, dur, vel, pan); }
      buf = z.buf; rate = z.rate; zg = z.g;
    } else if (P.kind === 'user') { // cualquier sonido propio convertido en instrumento: se afina a cada nota
      const b0 = this.ubase.get(S.u); if (!b0) { this.loadUser(S.u); return this.synth(R, tr, TRI, midi, t, dur, vel, pan); }
      buf = this.bake(b0, { decay: P.decay, tone: P.tone, drive: P.drive }, 'ui|' + S.u); tone = 18000;
      const m = USER[S.u], root = m && m.root != null ? m.root : 60, ctr = tr === 'mel' ? 72 : 62, r0 = root + 12 * Math.round((ctr - root) / 12);
      rate = Math.pow(2, (midi - r0 + (P.pitch || 0)) / 12);
    } else {
      const z = P.soft && vel < .62 ? this.zoneOf(P.soft, midi) : null; // capa suave: el piano cambia de color con la fuerza
      if (z) { buf = z.buf; rate = z.rate; zg = z.g; }
      else {
        if (P.soft && !this.smp.has(P.soft)) this.loadSmp(P.soft);
        const set = this.samples[P.set];
        if (!set) { this.loadSet(P.set); return this.synth(R, tr, TRI, midi, t, dur, vel, pan); }
        let best = set[0]; for (const s of set) if (Math.abs(s.m - midi) < Math.abs(best.m - midi)) best = s;
        buf = best.buf; rate = Math.pow(2, (midi - best.m) / 12); off = best.off;
      }
    }
    const s = ctx.createBufferSource(), lp = ctx.createBiquadFilter(), vca = ctx.createGain();
    s.buffer = buf; s.playbackRate.value = rate;
    lp.type = 'lowpass'; lp.frequency.value = Math.min(18000, tone * (.4 + .6 * vel) * (1 + (midi - 60) / 48)); lp.Q.value = .5;
    const peak = Math.pow(vel, 1.4) * (P.gain || 1) * zg;
    vca.gain.setValueAtTime(0, t); vca.gain.linearRampToValueAtTime(peak, t + .003);
    vca.gain.setTargetAtTime(0, t + dur, (P.rel || .3) / 3);
    s.connect(lp); lp.connect(vca);
    let last = vca;
    if (P.trem) { // trémolo + autopan tipo Rhodes
      const lfo = ctx.createOscillator(), lg = ctx.createGain(), tg = ctx.createGain(), pan = ctx.createStereoPanner(), pg = ctx.createGain();
      lfo.frequency.value = P.tremR || 4; lg.gain.value = P.trem * .5; tg.gain.value = 1 - P.trem * .5; pg.gain.value = P.trem;
      lfo.connect(lg); lg.connect(tg.gain); lfo.connect(pg); pg.connect(pan.pan);
      vca.connect(tg); tg.connect(pan); last = pan; lfo.start(t); lfo.stop(t + dur + (P.rel || .3) * 2); this.keep(R, lfo);
    }
    if (P.wow) { const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = .55; lg.gain.value = 9 * P.wow; lfo.connect(lg); lg.connect(s.detune); lfo.start(t); lfo.stop(t + dur + 1); }
    if (pan) { const pn = ctx.createStereoPanner(); pn.pan.value = pan; last.connect(pn); last = pn; }
    last.connect(this.track(R, tr));
    const stop = t + dur + (P.rel || .3) * 2.2;
    s.start(t, off); s.stop(Math.min(stop, t + (buf.duration - off) / rate)); this.keep(R, s);
  }

  synth(R, tr, P, midi, t, dur, vel, pan = 0) {
    const { ctx } = R, f = mtof(midi), A = P.amp || { a: .005, d: .3, s: .7, r: .2 };
    const a = Math.min(A.a, Math.max(.002, dur * .9)), rel = A.r || .2;
    const vca = ctx.createGain(); vca.gain.value = 0;
    let dest = vca, end = t + dur + rel * 2.5;
    let fx = null;
    if (P.drive) { const sh = ctx.createWaveShaper(); sh.curve = satCurve(1 + P.drive * 4); sh.connect(vca); dest = sh; }
    if (P.flt) { // slope 24 = dos etapas (24 dB/oct, carácter de filtro analógico en escalera)
      const F = P.flt, base = F.f * (1 + (midi - 60) / 60), pk = base + (F.env || 0) * vel, sus = base + (F.env || 0) * (F.s || 0) * vel;
      for (let k = 0; k < (F.slope === 24 ? 2 : 1); k++) {
        const fl = ctx.createBiquadFilter(); fl.type = F.t || 'lowpass'; fl.Q.value = k ? .6 : (F.q || .7);
        fl.frequency.setValueAtTime(base, t); fl.frequency.linearRampToValueAtTime(Math.min(18000, pk), t + Math.min(F.a || .003, dur));
        fl.frequency.setTargetAtTime(Math.min(18000, sus), t + Math.min(F.a || .003, dur), (F.d || .2) / 3);
        fl.frequency.setTargetAtTime(base, t + dur, rel / 3);
        fl.connect(dest); dest = fl;
      }
    }
    if (P.formant) {
      const pre = ctx.createGain(); pre.gain.value = 1;
      for (const [ff, q, gg] of P.formant) { const bp = ctx.createBiquadFilter(), bg = ctx.createGain(); bp.type = 'bandpass'; bp.frequency.value = ff; bp.Q.value = q; bg.gain.value = gg * 3; pre.connect(bp); bp.connect(bg); bg.connect(dest); }
      dest = pre;
    }
    const oscs = [];
    let vib = null;
    if (P.vib) {
      vib = ctx.createGain(); const lfo = ctx.createOscillator(); lfo.frequency.value = P.vib.r;
      vib.gain.setValueAtTime(0, t); vib.gain.linearRampToValueAtTime(P.vib.d, t + (P.vib.dl || .2) + .3);
      lfo.connect(vib); oscs.push(lfo);
    }
    if (P.fm) {
      const car = ctx.createOscillator(), mod = ctx.createOscillator(), mg = ctx.createGain();
      car.frequency.value = f; mod.frequency.value = f * P.fm.ratio;
      mg.gain.setValueAtTime(P.fm.index * f * (.5 + vel * .5), t); mg.gain.setTargetAtTime(P.fm.index * f * .06, t, P.fm.decay / 3);
      mod.connect(mg); mg.connect(car.frequency); car.connect(dest);
      if (vib) vib.connect(car.detune);
      oscs.push(car, mod);
    } else {
      const n = P.uni || 1, w = P.width || 0;
      let drift = null; // deriva analógica: el tono respira muy despacio
      if (P.drift) { const dl = ctx.createOscillator(); drift = ctx.createGain(); dl.frequency.value = .12 + Math.random() * .3; drift.gain.value = 3.5 * P.drift; dl.connect(drift); oscs.push(dl); }
      for (const L of P.osc || [{ w: 'sawtooth', g: 1 }]) {
        for (let u = 0; u < n; u++) {
          const o = ctx.createOscillator(), og = ctx.createGain();
          o.type = L.w; o.frequency.value = f * Math.pow(2, L.oct || 0);
          if (n > 1) o.ph = Math.random() / o.frequency.value; // fase libre por voz: unísono ancho sin «flanger» al atacar
          if (drift) drift.connect(o.detune);
          const sp = n > 1 ? (u / (n - 1) * 2 - 1) : 0;
          o.detune.value = (L.det || 0) + sp * (P.spread || 0) + (Math.random() - .5) * 3;
          og.gain.value = (L.g ?? 1) / Math.sqrt(n);
          o.connect(og);
          if (w && n > 1) { const pn = ctx.createStereoPanner(); pn.pan.value = sp * w; og.connect(pn); pn.connect(dest); }
          else og.connect(dest);
          if (vib) vib.connect(o.detune);
          oscs.push(o);
        }
      }
    }
    if (P.noise) {
      const ns = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), ng = ctx.createGain();
      ns.buffer = this.noiseBuf || this.makeNoise(ctx); ns.loop = true; bp.type = 'bandpass'; bp.frequency.value = P.noise.f * (f / 440 + .5); bp.Q.value = P.noise.q;
      ng.gain.value = P.noise.g * 4; ns.connect(bp); bp.connect(ng); ng.connect(vca); oscs.push(ns);
    }
    const peak = (P.gain || .5) * Math.pow(vel, 1.2);
    vca.gain.setValueAtTime(0, t); vca.gain.linearRampToValueAtTime(peak, t + a);
    vca.gain.setTargetAtTime(peak * (A.s || 0), t + a, Math.max(.01, (A.d || .3) / 3));
    vca.gain.setTargetAtTime(0, t + dur, rel / 3);
    if (pan) { const pn = ctx.createStereoPanner(); pn.pan.value = pan; vca.connect(pn); pn.connect(this.track(R, tr)); }
    else vca.connect(this.track(R, tr));
    for (const o of oscs) { o.start(o.ph ? Math.max(ctx.currentTime, t - o.ph) : t); o.stop(end); this.keep(R, o); }
  }

  fx(R, e, t) {
    const { ctx } = R, s = ctx.createBufferSource(), gn = ctx.createGain();
    const bar = R.sd * 16, sm = { crash: 'fx/crash', impact: 'fx/impact', revcrash: 'fx/revcrash', down: 'fx/down' }[e.kind], list = sm && this.smp.get(sm);
    if (sm && !list) { this.loadSmp(sm); if (e.kind === 'revcrash' || e.kind === 'down') return; }
    if (list) {
      s.buffer = list[0]; gn.gain.value = { crash: .42, impact: .6, revcrash: .5, down: .32 }[e.kind];
      s.connect(gn); gn.connect(this.track(R, 'fx')); this.keep(R, s);
      if (e.kind === 'revcrash') { const st = t + bar * (e.bars || 1) - s.buffer.duration; if (st >= t) s.start(st); else s.start(t, t - st); }
      else s.start(t);
      return;
    }
    s.buffer = e.kind === 'riser' ? this.fxBuf(ctx, 'riser', bar * (e.bars || 1)) : this.fxBuf(ctx, e.kind);
    gn.gain.value = e.kind === 'riser' ? .38 : e.kind === 'impact' ? .55 : .4;
    s.connect(gn); gn.connect(this.track(R, 'fx')); s.start(t); this.keep(R, s);
  }

  section(R, e, t) {
    const { g } = R, len = e.bars * 16 * R.sd, f = g.sec.frequency, mf = g.tr.mel.flt.frequency;
    f.cancelScheduledValues(t); mf.cancelScheduledValues(t);
    if (e.sec === 'intro') { f.setValueAtTime(450, t); f.exponentialRampToValueAtTime(19000, t + len); }
    else if (e.sec === 'outro') { f.setValueAtTime(19000, t); f.exponentialRampToValueAtTime(380, t + len); }
    else if (e.sec === 'puente') { f.setValueAtTime(1400, t); f.exponentialRampToValueAtTime(19000, t + len); }
    else f.setValueAtTime(20000, t);
    mf.setValueAtTime(e.sec === 'verso' ? 2600 : 20000, t);
  }

  step(R, k, t) {
    const evs = eventsAt(R.p, k, R.mode), sw = (k % 2) ? (R.p.swing - .5) * 2 * R.sd : 0;
    const hasOpen = evs.some(e => e.tr === 'open'), gr = R.p.hum ? cfg(R.p).groove : null;
    for (const e of evs) {
      let tt = t + sw;
      // groove humano: cada pista con su desfase (ms; + = detrás del tiempo) y un poco de imprecisión
      if (gr && DRUM_SET.has(e.tr)) tt = Math.max(R.ctx.currentTime, tt + ((gr[e.tr === 'open' ? 'hat' : e.tr] || 0) + (Math.random() - .5) * 2 * gr.jit * (e.tr === 'kick' ? .3 : 1)) / 1000);
      if (R.only && e.tr !== R.only && e.tr !== 'sec') { // stem: solo su pista (el kick sigue empujando el ducking)
        if (e.tr === 'kick' && e.v) this.duck(R, tt);
        if (e.tr === 'hat' && e.v && !hasOpen && R.lastOpen && R.lastOpen.t < tt) { R.lastOpen.gn.gain.setTargetAtTime(0, tt, .01); R.lastOpen = null; }
        continue;
      }
      switch (e.tr) {
        case 'sec': this.section(R, e, t); break;
        case 'fx': this.fx(R, e, t); break;
        case 'bass': this.bass(R, e, tt); break;
        case 'chords': case 'mel': this.note(R, e.tr, e.midi, tt + (e.off || 0) + (e.tr === 'mel' ? (Math.random() - .5) * .004 : 0), e.len * R.sd, e.v, e.pan || 0); break;
        case 'hat': if (hasOpen) break;
        default: this.drum(R, e.tr, e.v, tt, k, 1, e.pr, e.po); if (e.tr === 'kick' && this.onkick && !R.offline) this.onkick(tt);
      }
    }
  }

  // ── Transporte ──
  play(p, mode = 'loop', fromBar = 0) {
    this.unlock();
    if (this.playing) this.stop(true);
    this.p = p; this.mode = mode;
    if (!this.g) this.g = this.graph(this.ctx, p);
    this.warm(p);
    const sd = 60 / p.bpm / 4;
    this.R = { ctx: this.ctx, g: this.g, p, sd, mode, src: [] };
    this.k = fromBar * 16; this.nextT = this.ctx.currentTime + .06; this.q = [];
    { const v = this.ctx.createBufferSource(), vg = this.ctx.createGain(); v.buffer = this.vinylBuf(this.ctx); v.loop = true; vg.gain.value = (p.vinyl || 0) * .22; v.connect(vg); vg.connect(this.g.tr.fx.in); v.start(this.nextT); this.R.src.push(v); this.R.vg = vg; } // vinilo en vivo: se puede subir sin parar
    this.playing = true; this.worker.postMessage('go'); this.tick();
  }
  tick() {
    if (!this.playing) return;
    const R = this.R, ctx = this.ctx, total = this.mode === 'song' ? songBars(this.p) * 16 : Infinity;
    while (this.nextT < ctx.currentTime + LOOK) {
      if (this.k >= total) { const endT = this.nextT; setTimeout(() => { if (this.playing && this.mode === 'song') { this.stop(); this.onend && this.onend(); } }, Math.max(0, (endT - ctx.currentTime) * 1000 + 400)); this.nextT = Infinity; break; }
      R.sd = 60 / this.p.bpm / 4; R.p = this.p;
      this.step(R, this.k, this.nextT);
      this.q.push({ k: this.k, t: this.nextT });
      this.k++; this.nextT += R.sd;
    }
    if (this.q.length > 64) this.q.splice(0, this.q.length - 64);
  }
  // paso que está sonando ahora mismo (para la interfaz)
  now() {
    if (!this.playing || !this.ctx) return null;
    const t = this.ctx.currentTime - (this.ctx.outputLatency || this.ctx.baseLatency || 0);
    let cur = null; for (const e of this.q) { if (e.t <= t) cur = e; else break; }
    return cur;
  }
  stop(quick) {
    if (!this.ctx || !this.playing) return;
    this.playing = false; this.worker.postMessage('stop');
    const g = this.g, R = this.R, now = this.ctx.currentTime;
    g.out.gain.setTargetAtTime(0, now, quick ? .005 : .02);
    for (const s of R.src) { try { s.stop(now + .12); } catch (e) { } }
    setTimeout(() => { try { g.out.disconnect(); } catch (e) { } }, 300);
    this.g = this.graph(this.ctx, this.p);
    this.q = [];
  }
  setProject(p) { this.p = p; if (this.R) this.R.p = p; this.mix(p); }

  // ── Escuchas rápidas (al tocar pads o elegir sonidos) ──
  previewR() {
    this.unlock();
    if (!this.g) this.g = this.graph(this.ctx, this.p);
    if (this.playing) return this.R;
    return { ctx: this.ctx, g: this.g, p: this.p, sd: 60 / this.p.bpm / 4, mode: 'loop', src: [] };
  }
  previewDrum(lane, v = 1) { const R = this.previewR(); this.drum(R, lane, v, this.ctx.currentTime + .01, 0); }
  previewNote(tr, midis, len = 4) { const R = this.previewR(), t = this.ctx.currentTime + .02; [].concat(midis).forEach((m, i) => this.note(R, tr, m, t + (tr === 'chords' ? 0 : i * .12), len * R.sd, .85)); }
  // nota sostenida mientras se mantiene pulsada (teclado): devuelve la función que la suelta
  holdNote(tr, midi, vel = .86) {
    const R0 = this.previewR(), ctx = this.ctx, gate = ctx.createGain();
    gate.connect(R0.g.tr[tr].in);
    const R = { ...R0, g: { ...R0.g, tr: { ...R0.g.tr, [tr]: { ...R0.g.tr[tr], in: gate } } } };
    this.note(R, tr, midi, ctx.currentTime + .004, 32 * R0.sd, vel);
    return () => { gate.gain.setTargetAtTime(0, ctx.currentTime, .07); setTimeout(() => { try { gate.disconnect(); } catch (e) { } }, 1500); };
  }
  // posición que se oye ahora mismo, en pasos (con decimales)
  pos() {
    if (!this.playing || !this.ctx) return null;
    const t = this.ctx.currentTime - (this.ctx.outputLatency || this.ctx.baseLatency || 0);
    let cur = null; for (const e of this.q) { if (e.t <= t) cur = e; else break; }
    return cur ? cur.k + (t - cur.t) / this.R.sd : null;
  }
  // paso (con decimales) que sonaba en el instante t del contexto (t ya corregido de latencias)
  posAt(t) {
    if (!this.playing || !this.q.length) return null;
    let cur = this.q[0]; for (const e of this.q) { if (e.t <= t) cur = e; else break; }
    return cur.k + (t - cur.t) / this.R.sd;
  }
  // micro: la sesión de audio de iOS pasa a «grabar y reproducir» y vuelve a «reproducir» al terminar
  micSession(on) {
    this.micOn = on;
    try { if (navigator.audioSession) navigator.audioSession.type = on ? 'play-and-record' : 'playback'; } catch (e) { }
  }
  previewBass(midi) { const R = this.previewR(); this.bass(R, { midi, glides: [], len: 8 }, this.ctx.currentTime + .02); }

  // ── Render offline: mezcla o stem de una pista ──
  async render(p, mode, opt = {}) {
    const sr = this.ctx ? this.ctx.sampleRate : 48000, sd = 60 / p.bpm / 4;
    const steps = mode === 'song' ? songBars(p) * 16 : 128, tail = mode === 'song' ? 2.5 : .1;
    const len = Math.ceil((steps * sd + tail + .05) * sr);
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const oc = new OAC({ numberOfChannels: 2, length: len, sampleRate: sr });
    if (!opt.only) await this.loadWorklet(oc);
    await Promise.all([...this.userRefs(p).map(id => this.loadUser(id)), ...this.smpRefs(p).map(id => this.loadSmp(id))]);
    for (const tr of ['chords', 'mel']) { const s = sound(tr, p[tr].sound).p; if (s.kind === 'sample') await this.loadSet(s.set); }
    const g = this.graph(oc, p, { offline: true, stem: !!opt.only, only: opt.only });
    if (opt.only && opt.only !== 'fx') g.tr.fx.vol.gain.value = 0;
    const R = { ctx: oc, g, p, sd, mode, src: null, offline: true, only: opt.only };
    if (p.vinyl > 0 && (!opt.only || opt.only === 'fx')) { const v = oc.createBufferSource(), vg = oc.createGain(); v.buffer = this.vinylBuf(oc); v.loop = true; vg.gain.value = p.vinyl * .22; v.connect(vg); vg.connect(g.tr.fx.in); v.start(.05); }
    for (let k = 0; k < steps; k++) {
      this.step(R, k, .05 + k * sd);
      if (opt.progress && k % 64 === 0) { opt.progress(k / steps * .5); await new Promise(r => setTimeout(r, 0)); }
    }
    const out = await oc.startRendering();
    let L = out.getChannelData(0).slice(), Rr = out.getChannelData(1).slice();
    const s0 = Math.round(.05 * sr);
    if (mode === 'loop') { // loop perfecto: se queda con la 2ª vuelta, que ya incluye las colas de la 1ª
      const half = Math.round(64 * sd * sr);
      L = L.slice(s0 + half, s0 + 2 * half); Rr = Rr.slice(s0 + half, s0 + 2 * half);
    } else { L = L.subarray(s0); Rr = Rr.subarray(s0); }
    return { L, R: Rr, sr };
  }
}
