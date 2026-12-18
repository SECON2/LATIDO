// LATIDO · engine.js — motor de audio (Web Audio puro, sin librerías)
// Programador con lookahead en un Worker, mezcla por pistas, master con glue + saturación + limitador,
// y el mismo grafo sirve para el render offline (exportar WAV / stems).
import { renderDrum, pluckString, impulse, vinyl, riser } from './dsp.js';
import { FX } from './sounds.js';
import { eventsAt, sound, TRACKS, songBars, sectionAt } from './gen.js';
import { G } from './genres.js';

const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
const SETS = {
  piano: [33, 36, 39, 42, 45, 48, 51, 54, 57, 60, 63, 66, 69, 72, 75, 78, 81, 84, 87, 90, 93, 96],
  rhodes: [40, 45, 50, 55, 59, 62, 65, 71, 76, 81, 86, 91, 96],
};
const PAN = { kick: 0, snare: 0, hat: .14, open: -.1, perc: -.2, bass: 0, chords: 0, mel: .04, fx: 0 };
const LOOK = 0.16;
const SILENT = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';
export const volGain = v => v * v * 1.5625;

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
  }

  // Debe llamarse dentro de un gesto del usuario (toque)
  unlock() {
    try { if (navigator.audioSession && navigator.audioSession.type !== 'playback') navigator.audioSession.type = 'playback'; } catch (e) { }
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC({ latencyHint: 'interactive' });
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
    const [l, r] = impulse(ctx.sampleRate, 2.3, 11, .55);
    const b = ctx.createBuffer(2, l.length, ctx.sampleRate); b.copyToChannel(l, 0); b.copyToChannel(r, 1); return b;
  }
  makeNoise(ctx) { const n = ctx.sampleRate * 2, b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; return b; }

  async loadSet(name) {
    if (this.samples[name] || this.loading[name]) return this.loading[name];
    this.loading[name] = Promise.all(SETS[name].map(async m => {
      const r = await fetch(`assets/${name}/${m}.mp3`); const ab = await r.arrayBuffer();
      const buf = await new Promise((ok, ko) => this.ctx.decodeAudioData(ab, ok, ko));
      const d = buf.getChannelData(0); let i = 0; while (i < d.length && Math.abs(d[i]) < 0.003) i++;
      return { m, buf, off: Math.max(0, i - 24) / buf.sampleRate };
    })).then(list => { this.samples[name] = list; return list; }).catch(e => { console.warn('samples', name, e); this.loading[name] = null; });
    return this.loading[name];
  }

  // ── Buffers de batería (render JS, con caché) ──
  drumBuf(ctx, track, ref) {
    const s = sound(track, ref), key = ctx.sampleRate + '|' + JSON.stringify(s.p) + (s.seed || 1);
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
  }

  // ── Grafo ──
  graph(ctx, p, opt = {}) {
    const g = { ctx, tr: {}, nodes: [] }, gn = (v = 1) => { const n = ctx.createGain(); n.gain.value = v; return n; };
    g.sum = gn(); g.out = gn(opt.stem ? .5 : 0.94);
    g.sec = ctx.createBiquadFilter(); g.sec.type = 'lowpass'; g.sec.frequency.value = 20000; g.sec.Q.value = .5;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 26; hp.Q.value = .6;
    const mud = ctx.createBiquadFilter(); mud.type = 'peaking'; mud.frequency.value = 280; mud.Q.value = .9; mud.gain.value = -1.5;
    const air = ctx.createBiquadFilter(); air.type = 'highshelf'; air.frequency.value = 7500; air.gain.value = 2.5;
    g.sum.connect(g.sec); g.sec.connect(mud); mud.connect(air); air.connect(hp);
    if (opt.stem) { hp.connect(g.out); }
    else {
      g.trim = gn(.5);
      g.glue = ctx.createDynamicsCompressor(); g.glue.attack.value = .012; g.glue.release.value = .16; g.glue.knee.value = 8;
      g.make = gn(1);
      g.sat = ctx.createWaveShaper(); g.sat.oversample = '2x';
      g.lim = ctx.createDynamicsCompressor(); g.lim.threshold.value = -2; g.lim.ratio.value = 20; g.lim.attack.value = .001; g.lim.release.value = .07; g.lim.knee.value = 0;
      g.clip = ctx.createWaveShaper(); g.clip.curve = CLIP; g.clip.oversample = '4x';
      hp.connect(g.trim); g.trim.connect(g.glue); g.glue.connect(g.make); g.make.connect(g.sat); g.sat.connect(g.lim); g.lim.connect(g.clip); g.clip.connect(g.out);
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
      if (t === 'mel' || t === 'chords') { T.flt = ctx.createBiquadFilter(); T.flt.type = 'lowpass'; T.flt.frequency.value = 20000; T.flt.Q.value = .4; head.connect(T.flt); head = T.flt; }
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
    }
    g.tr.fx.vol.gain.value = opt.only && opt.only !== 'fx' ? 0 : .7;
    g.revRet.gain.value = .5 + m.space * .7;
    const beat = 60 / p.bpm; g.dlyL.delayTime.value = beat * .75; g.dlyR.delayTime.value = beat * .75;
    if (g.glue) {
      g.glue.threshold.value = -12 - m.punch * 10; g.glue.ratio.value = 2 + m.punch * 2;
      g.make.gain.value = (this.MK ?? 1) * (1 + m.punch * .25);
      g.sat.curve = softCurve(.6 + m.punch * .8);
    }
  }
  mix(p) { if (this.g) this.mixTo(this.g, p); }

  // ── Voces ──
  // R = { ctx, g, p, sd (duración de paso), lastOpen, lastBass, src:[] }
  track(R, t) { return R.g.tr[t].in; }
  keep(R, n) { if (R.src) { R.src.push(n); if (R.src.length > 600) R.src.splice(0, 200); } }

  drum(R, lane, v, t, k, rate = 1) {
    const { ctx } = R, b = this.drumBuf(ctx, lane, R.p.drums[lane].sound);
    const hits = v >= 3 ? v - 1 : 1;
    for (let i = 0; i < hits; i++) {
      const tt = t + i * R.sd / hits, s = ctx.createBufferSource(), gn = ctx.createGain();
      s.buffer = b;
      let vel = v === 2 ? .5 : 1;
      if (hits > 1) vel = .5 + .5 * (i + 1) / hits;
      if (lane === 'hat' && hits === 1 && k % 2 === 1) vel *= .74;
      if (lane === 'hat' || lane === 'perc') vel *= 1 + (Math.random() - .5) * .14;
      s.playbackRate.value = rate * (hits > 1 && lane === 'hat' ? 1 + i * .015 : 1);
      gn.gain.value = vel; s.connect(gn); gn.connect(this.track(R, lane));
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

  bass(R, e, t) {
    const { ctx } = R, P = sound('bass', R.p.bass.sound).p, f = mtof(e.midi), dur = e.len * R.sd;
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

  note(R, tr, midi, t, dur, vel, pan = 0) {
    const P = sound(tr, R.p[tr].sound).p;
    if (P.kind === 'synth') return this.synth(R, tr, P, midi, t, dur, vel, pan);
    const { ctx } = R; let buf, rate = 1, off = 0;
    if (P.kind === 'ks') buf = this.ksBuf(ctx, P, midi);
    else {
      const set = this.samples[P.set];
      if (!set) { this.loadSet(P.set); return this.synth(R, tr, { osc: [{ w: 'triangle', g: 1 }], amp: { a: .003, d: .6, s: .3, r: .3 }, gain: .4 }, midi, t, dur, vel); }
      let best = set[0]; for (const s of set) if (Math.abs(s.m - midi) < Math.abs(best.m - midi)) best = s;
      buf = best.buf; rate = Math.pow(2, (midi - best.m) / 12); off = best.off;
    }
    const s = ctx.createBufferSource(), lp = ctx.createBiquadFilter(), vca = ctx.createGain();
    s.buffer = buf; s.playbackRate.value = rate;
    lp.type = 'lowpass'; lp.frequency.value = Math.min(18000, P.tone * (.4 + .6 * vel) * (1 + (midi - 60) / 48)); lp.Q.value = .5;
    const peak = Math.pow(vel, 1.4) * (P.gain || 1);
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
    if (P.flt) {
      const F = P.flt, fl = ctx.createBiquadFilter(); fl.type = F.t || 'lowpass'; fl.Q.value = F.q || .7;
      const base = F.f * (1 + (midi - 60) / 60), pk = base + (F.env || 0) * vel, sus = base + (F.env || 0) * (F.s || 0) * vel;
      fl.frequency.setValueAtTime(base, t); fl.frequency.linearRampToValueAtTime(Math.min(18000, pk), t + Math.min(F.a || .003, dur));
      fl.frequency.setTargetAtTime(Math.min(18000, sus), t + Math.min(F.a || .003, dur), (F.d || .2) / 3);
      fl.frequency.setTargetAtTime(base, t + dur, rel / 3);
      fl.connect(dest); dest = fl;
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
      for (const L of P.osc || [{ w: 'sawtooth', g: 1 }]) {
        for (let u = 0; u < n; u++) {
          const o = ctx.createOscillator(), og = ctx.createGain();
          o.type = L.w; o.frequency.value = f * Math.pow(2, L.oct || 0);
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
    for (const o of oscs) { o.start(t); o.stop(end); this.keep(R, o); }
  }

  fx(R, e, t) {
    const { ctx } = R, s = ctx.createBufferSource(), gn = ctx.createGain();
    const bar = R.sd * 16;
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
    const hasOpen = evs.some(e => e.tr === 'open');
    for (const e of evs) {
      const tt = t + sw;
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
        default: this.drum(R, e.tr, e.v, tt, k); if (e.tr === 'kick' && this.onkick && !R.offline) this.onkick(tt);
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
    if (p.vinyl > 0) { const v = this.ctx.createBufferSource(), vg = this.ctx.createGain(); v.buffer = this.vinylBuf(this.ctx); v.loop = true; vg.gain.value = p.vinyl * .22; v.connect(vg); vg.connect(this.g.tr.fx.in); v.start(this.nextT); this.R.src.push(v); }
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
  previewBass(midi) { const R = this.previewR(); this.bass(R, { midi, glides: [], len: 8 }, this.ctx.currentTime + .02); }

  // ── Render offline: mezcla o stem de una pista ──
  async render(p, mode, opt = {}) {
    const sr = this.ctx ? this.ctx.sampleRate : 48000, sd = 60 / p.bpm / 4;
    const steps = mode === 'song' ? songBars(p) * 16 : 128, tail = mode === 'song' ? 2.5 : .1;
    const len = Math.ceil((steps * sd + tail + .05) * sr);
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const oc = new OAC({ numberOfChannels: 2, length: len, sampleRate: sr });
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
