// LATIDO · video.js — vídeo vertical 9:16 para redes (Reels, TikTok, Shorts, estados)
// Se dibuja en un canvas al ritmo del audio ya renderizado y se graba con MediaRecorder (tiempo real).
import * as M from './gen.js';
import { SECTION } from './genres.js';

export const canVideo = () => typeof MediaRecorder !== 'undefined' && !!HTMLCanvasElement.prototype.captureStream;
function pickMime() {
  const c = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1.4D401F,mp4a.40.2', 'video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  for (const t of c) { try { if (MediaRecorder.isTypeSupported(t)) return t; } catch (e) { } }
  return '';
}

// Qué trozo va al vídeo: el loop dos veces o, en canción, la subida y el primer estribillo (máx. ~1 min)
export function clipRange(p, mode) {
  if (mode === 'loop') return { k0: 0, k1: 128, end: false };
  const sd = 60 / p.bpm / 4, total = M.songBars(p);
  let acc = 0, hs = -1, hb = 0;
  for (const s of p.song) { if (s.t === 'hook') { hs = acc; hb = s.b; break; } acc += s.b; }
  const b0 = hs < 0 ? 0 : Math.max(0, hs - 2);
  let b1 = hs < 0 ? Math.min(total, 16) : Math.min(total, hs + hb);
  const maxBars = Math.max(4, Math.floor(58 / (sd * 16)));
  if (b1 - b0 > maxBars) b1 = b0 + maxBars;
  return { k0: b0 * 16, k1: b1 * 16, end: b1 === total };
}

const COL = { kick: '#ff4a3d', snare: '#f1ede4', hat: '#9fdcff', perc: '#b9d6c3', bass: '#ff9440', mel: '#7fe8d6', chords: '#e3c78f' };
const ROWS = [['kick', 'Kick'], ['snare', 'Caja'], ['hat', 'Hats'], ['perc', 'Perc'], ['bass', '808'], ['mel', 'Melodía']];
const SPEC = ['#ff4a3d', '#ff9440', '#e3c78f', '#7fe8d6', '#9fdcff', '#d9a6ff'];
const mix = (a, b, x) => { const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16), f = (s) => Math.round(((pa >> s) & 255) * (1 - x) + ((pb >> s) & 255) * x); return `rgb(${f(16)},${f(8)},${f(0)})`; };
const fmt = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');

export async function makeVideo({ ctx, p, mode, L, R, sr, title, sub, onprog, mount }) {
  const mime = pickMime(); if (!mime) throw new Error('este navegador no graba vídeo');
  const sd = 60 / p.bpm / 4, { k0, k1, end } = clipRange(p, mode);
  // audio del trozo (en loop: dos vueltas seguidas, empalman perfecto)
  let a, b;
  if (mode === 'loop') { const n = L.length; a = new Float32Array(n * 2); b = new Float32Array(n * 2); a.set(L); a.set(L, n); b.set(R); b.set(R, n); }
  else { const i0 = Math.round(k0 * sd * sr), i1 = Math.min(L.length, Math.round((k1 * sd + (end ? 2.2 : .5)) * sr)); a = L.slice(i0, i1); b = R.slice(i0, i1); }
  const n = a.length, fo = Math.min(n, Math.round((end ? 1.8 : 1.4) * sr)), fi = Math.min(n, Math.round((k0 ? .03 : .005) * sr));
  for (let i = 0; i < fi; i++) { const g = i / fi; a[i] *= g; b[i] *= g; }
  for (let i = 0; i < fo; i++) { const g = Math.pow(i / fo, 1.6), j = n - 1 - i; a[j] *= g; b[j] *= g; }
  const dur = n / sr;

  // qué suena en cada paso (para encender la rejilla) y dónde está cada golpe de bombo
  const hits = [], kicks = [], secs = [], chords = M.voicings(p).map(v => v.name);
  for (let k = k0; k < k1; k++) {
    const set = new Set();
    for (const e of M.eventsAt(p, k, mode)) set.add(e.tr === 'open' ? 'hat' : e.tr);
    hits.push(set); if (set.has('kick')) kicks.push((k - k0) * sd);
    if (k % 16 === 0) { const s = M.sectionAt(p, Math.floor(k / 16), mode); secs.push(s ? { n: (SECTION[s.t] || {}).n || '', i: Math.floor(k / 16) - s.start + 1, b: s.b } : null); }
  }
  const hitAt = k => (k >= k0 && k < k1) ? hits[k - k0] : null;

  try { await Promise.all([document.fonts.load('800 100px Syne'), document.fonts.load('700 40px Manrope')]); } catch (e) { }
  const W = 1080, H = 1920, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d');
  if (mount) mount(cv);

  const buf = ctx.createBuffer(2, n, sr); buf.copyToChannel(a, 0); buf.copyToChannel(b, 1);
  const src = ctx.createBufferSource(), md = ctx.createMediaStreamDestination(), an = ctx.createAnalyser(), mon = ctx.createGain();
  src.buffer = buf; an.fftSize = 2048; an.smoothingTimeConstant = .72; an.minDecibels = -88; an.maxDecibels = -14; mon.gain.value = .9;
  src.connect(md); src.connect(an); src.connect(mon); mon.connect(ctx.destination);
  const fd = new Uint8Array(an.frequencyBinCount), NB = 36;
  const bands = Array.from({ length: NB }, (_, i) => { const f0 = 40 * Math.pow(14000 / 40, i / NB), f1 = 40 * Math.pow(14000 / 40, (i + 1) / NB); return [Math.floor(f0 / sr * an.fftSize), Math.max(Math.floor(f0 / sr * an.fftSize) + 1, Math.ceil(f1 / sr * an.fftSize))]; });

  // título: se ajusta al ancho
  let tsize = 104; c.font = `800 ${tsize}px Syne`; while (c.measureText(title).width > 900 && tsize > 56) { tsize -= 4; c.font = `800 ${tsize}px Syne`; }
  let ki = 0;
  function draw(t) {
    const kf = k0 + Math.max(0, t) / sd, ks = Math.min(k1 - 1, Math.floor(kf)), bar = Math.floor(ks / 16), s = ks % 16, ph = kf - Math.floor(kf);
    while (ki + 1 < kicks.length && kicks[ki + 1] <= t) ki++;
    const pulse = kicks.length && kicks[ki] <= t ? Math.exp(-(t - kicks[ki]) / .17) : 0;
    c.fillStyle = '#0b0c0e'; c.fillRect(0, 0, W, H);
    const cx = 540, cy = 800, R0 = 168 + 20 * pulse;
    const gl = c.createRadialGradient(cx, cy, 40, cx, cy, 980);
    gl.addColorStop(0, `rgba(255,74,61,${.16 + .26 * pulse})`); gl.addColorStop(.45, 'rgba(255,148,64,.05)'); gl.addColorStop(1, 'rgba(11,12,14,0)');
    c.fillStyle = gl; c.fillRect(0, 0, W, H);
    // cabecera
    c.textBaseline = 'alphabetic'; c.textAlign = 'center';
    c.font = '800 34px Syne'; const lw = c.measureText('LATIDO').width, lx = cx - (lw + 38) / 2;
    c.fillStyle = '#ff4a3d'; c.shadowColor = '#ff4a3d'; c.shadowBlur = 18 + 20 * pulse;
    c.beginPath(); c.arc(lx + 11, 214, 10 + 4 * pulse, 0, 7); c.fill(); c.shadowBlur = 0;
    c.textAlign = 'left'; c.fillStyle = '#eef1f4'; c.fillText('LATIDO', lx + 38, 226); c.textAlign = 'center';
    c.font = `800 ${tsize}px Syne`; c.fillText(title, cx, 346);
    c.font = '600 38px Manrope'; c.fillStyle = '#8d949f'; c.fillText(sub, cx, 410);
    // espectro radial
    an.getByteFrequencyData(fd);
    for (let i = 0; i < NB; i++) {
      let m = 0; for (let j = bands[i][0]; j < bands[i][1] && j < fd.length; j++) m = Math.max(m, fd[j]);
      const v = Math.pow(m / 255, 1.5), len = 8 + v * 118, col = SPEC[Math.min(SPEC.length - 1, Math.floor(i / NB * SPEC.length))];
      for (const sg of [-1, 1]) {
        const ang = -Math.PI / 2 + sg * (i + .5) / NB * Math.PI, x0 = cx + Math.cos(ang) * (R0 + 18), y0 = cy + Math.sin(ang) * (R0 + 18);
        c.strokeStyle = col; c.globalAlpha = .3 + .7 * v; c.lineWidth = 11; c.lineCap = 'round';
        c.beginPath(); c.moveTo(x0, y0); c.lineTo(x0 + Math.cos(ang) * len, y0 + Math.sin(ang) * len); c.stroke();
      }
    }
    c.globalAlpha = 1;
    // el latido
    c.lineWidth = 10; c.strokeStyle = '#eef1f4'; c.shadowColor = '#ff4a3d'; c.shadowBlur = 30 + 40 * pulse;
    c.beginPath(); c.arc(cx, cy, R0, 0, 7); c.stroke(); c.shadowBlur = 0;
    c.fillStyle = 'rgba(255,74,61,' + (.06 + .14 * pulse) + ')'; c.beginPath(); c.arc(cx, cy, R0 - 5, 0, 7); c.fill();
    const ch = chords[((bar % 4) + 4) % 4] || '';
    c.fillStyle = '#e3c78f'; let cs = 96; c.font = `800 ${cs}px Syne`; while (c.measureText(ch).width > R0 * 1.6 && cs > 40) { cs -= 6; c.font = `800 ${cs}px Syne`; }
    c.fillText(ch, cx, cy + cs * .3);
    c.fillStyle = '#8d949f'; c.font = '700 30px Manrope'; c.fillText(p.bpm + ' BPM', cx, cy + cs * .3 + 58);
    // sección y compás
    const sec = secs[Math.floor((ks - k0) / 16)];
    c.textAlign = 'left'; c.fillStyle = '#eef1f4'; c.font = '800 34px Syne';
    c.fillText(mode === 'loop' ? 'LOOP' : (sec ? sec.n.toUpperCase() : ''), 90, 1166);
    c.textAlign = 'right'; c.fillStyle = '#8d949f'; c.font = '700 30px Manrope';
    c.fillText(mode === 'loop' ? `Compás ${(bar % 4) + 1}/4` : (sec ? `Compás ${sec.i}/${sec.b}` : ''), 990, 1166);
    // rejilla del compás que suena
    const gx = 236, cw = (990 - gx) / 16, y0 = 1196, rh = 50;
    c.fillStyle = 'rgba(238,241,244,.07)'; c.fillRect(gx + s * cw, y0 - 6, cw, ROWS.length * rh + 4);
    ROWS.forEach(([lane, nm], r) => {
      const y = y0 + r * rh;
      c.textAlign = 'left'; c.font = '800 28px Manrope'; c.fillStyle = COL[lane]; c.fillText(nm, 90, y + 30);
      for (let j = 0; j < 16; j++) {
        const h = hitAt(bar * 16 + j), on = h && h.has(lane), x = gx + j * cw + 3, w = cw - 6;
        let al = on ? (j < s ? .55 : .26) : .07, glow = 0;
        if (on && j === s) { al = 1; glow = 26 * (1 - ph); }
        c.globalAlpha = al; c.fillStyle = on ? COL[lane] : '#eef1f4'; c.shadowColor = COL[lane]; c.shadowBlur = glow;
        c.beginPath(); c.roundRect ? c.roundRect(x, y, w, rh - 10, 8) : c.rect(x, y, w, rh - 10); c.fill();
      }
      c.shadowBlur = 0; c.globalAlpha = 1;
    });
    // progreso
    const py = 1530, pr = Math.min(1, Math.max(0, t / dur));
    c.fillStyle = '#252930'; c.beginPath(); c.roundRect ? c.roundRect(90, py, 900, 10, 5) : c.rect(90, py, 900, 10); c.fill();
    c.fillStyle = mix('#ff4a3d', '#ff9440', pr); c.beginPath(); c.roundRect ? c.roundRect(90, py, Math.max(10, 900 * pr), 10, 5) : c.rect(90, py, 900 * pr, 10); c.fill();
    c.font = '700 28px Manrope'; c.fillStyle = '#8d949f'; c.textAlign = 'left'; c.fillText(fmt(Math.max(0, t)), 90, py + 52);
    c.textAlign = 'right'; c.fillText(fmt(dur), 990, py + 52);
  }

  draw(0);
  const stream = new MediaStream([...cv.captureStream(30).getVideoTracks(), ...md.stream.getAudioTracks()]);
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 5e6, audioBitsPerSecond: 192000 });
  const chunks = []; rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
  return await new Promise((ok, ko) => {
    let raf = 0, t0 = 0, done = false;
    const fin = err => {
      if (done) return; done = true; cancelAnimationFrame(raf); document.removeEventListener('visibilitychange', vis);
      try { src.onended = null; src.stop(); } catch (e) { }
      rec.onstop = () => {
        stream.getTracks().forEach(t => t.stop()); try { src.disconnect(); mon.disconnect(); } catch (e) { }
        if (err) return ko(err);
        const type = (rec.mimeType || mime).split(';')[0];
        ok({ blob: new Blob(chunks, { type }), ext: type.includes('mp4') ? 'mp4' : 'webm', type });
      };
      try { rec.stop(); } catch (e) { rec.onstop(); }
    };
    const vis = () => { if (document.hidden) fin(new Error('saliste de la app mientras se grababa. Vuelve a intentarlo sin salir')); };
    document.addEventListener('visibilitychange', vis);
    rec.onerror = e => fin(new Error((e.error && e.error.message) || 'fallo al grabar el vídeo'));
    rec.start(500);
    t0 = ctx.currentTime + .12; src.start(t0);
    src.onended = () => setTimeout(() => fin(), 250);
    const loop = () => { const t = ctx.currentTime - t0; draw(t); onprog && onprog(Math.min(1, Math.max(0, t / dur)), t, dur); if (!done) raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
  });
}
