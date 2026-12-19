// LATIDO · export.js — WAV 24 bits, MIDI multipista (listo para FL Studio) y compartir
import { eventsAt, songBars, TRACKS } from './gen.js';
import { LANE_NAMES } from './sounds.js';

export function wav(L, R, sr, bits = 24) {
  const n = L.length, by = bits / 8, data = n * 2 * by, buf = new ArrayBuffer(44 + data), v = new DataView(buf);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + data, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true);
  v.setUint16(22, 2, true); v.setUint32(24, sr, true); v.setUint32(28, sr * 2 * by, true); v.setUint16(32, 2 * by, true); v.setUint16(34, bits, true);
  w(36, 'data'); v.setUint32(40, data, true);
  let o = 44; const max = bits === 24 ? 8388607 : 32767;
  for (let i = 0; i < n; i++) for (const ch of [L, R]) {
    const s = Math.max(-1, Math.min(1, ch[i])), x = Math.round(s * max);
    if (bits === 24) { v.setUint8(o, x & 255); v.setUint8(o + 1, (x >> 8) & 255); v.setUint8(o + 2, (x >> 16) & 255); o += 3; }
    else { v.setInt16(o, x, true); o += 2; }
  }
  return new Blob([buf], { type: 'audio/wav' });
}

// MP3 320 kbps (en un worker: no congela la app)
export function mp3(L, R, sr, tags, onprog) {
  return new Promise((ok, ko) => {
    const w = new Worker(new URL('./mp3w.js', import.meta.url));
    w.onmessage = e => { const d = e.data; if (d.progress != null) onprog && onprog(d.progress); else { w.terminate(); d.done ? ok(d.done) : ko(new Error(d.error || 'MP3')); } };
    w.onerror = e => { w.terminate(); ko(new Error(e.message || 'MP3')); };
    const l = L.slice(), r = R.slice();
    w.postMessage({ L: l, R: r, sr, kbps: 320, tags }, [l.buffer, r.buffer]);
  });
}

// ── MIDI ──
const PPQ = 96, T16 = PPQ / 4;
const vlq = n => { const b = [n & 127]; while ((n >>= 7)) b.unshift((n & 127) | 128); return b; };
const ascii = s => s.normalize('NFD').replace(/[^\x20-\x7e]/g, '');
function trackChunk(name, notes, ch, tempo) {
  const ev = [];
  const nm = [...ascii(name)].map(c => c.charCodeAt(0));
  ev.push({ t: 0, b: [0xff, 0x03, nm.length, ...nm] });
  if (tempo) { const us = Math.round(60e6 / tempo); ev.push({ t: 0, b: [0xff, 0x51, 3, (us >> 16) & 255, (us >> 8) & 255, us & 255] }, { t: 0, b: [0xff, 0x58, 4, 4, 2, 24, 8] }); }
  for (const n of notes) {
    ev.push({ t: n.t, b: [0x90 | ch, n.m, n.v], on: 1 });
    ev.push({ t: n.t + Math.max(1, n.d), b: [0x80 | ch, n.m, 0], on: 0 });
  }
  ev.sort((a, b) => a.t - b.t || a.on - b.on);
  const bytes = []; let last = 0;
  for (const e of ev) { bytes.push(...vlq(e.t - last), ...e.b); last = e.t; }
  bytes.push(0, 0xff, 0x2f, 0);
  const len = bytes.length;
  return [0x4d, 0x54, 0x72, 0x6b, (len >>> 24) & 255, (len >> 16) & 255, (len >> 8) & 255, len & 255, ...bytes];
}

export function midi(p, mode) {
  const steps = mode === 'song' ? songBars(p) * 16 : 64, sw = Math.round((p.swing - .5) * 2 * T16);
  const notes = Object.fromEntries(TRACKS.map(t => [t, []]));
  const vel = v => Math.max(1, Math.min(127, Math.round(v * 112)));
  for (let k = 0; k < steps; k++) {
    const t = k * T16 + (k % 2 ? sw : 0);
    for (const e of eventsAt(p, k, mode)) {
      if (!notes[e.tr]) continue;
      if (['kick', 'snare', 'hat', 'open', 'perc'].includes(e.tr)) {
        const hits = e.v === 6 ? 3 : e.v >= 3 ? e.v - 1 : 1, span = e.v === 6 ? 2 : 1;
        for (let i = 0; i < hits; i++) notes[e.tr].push({ t: t + Math.round(i * span * T16 / hits), m: 60, v: vel(e.v === 2 ? .5 : e.v === 6 ? [.95, .7, .82][i] : hits > 1 ? .5 + .5 * (i + 1) / hits : 1), d: Math.max(1, Math.round(span * T16 / hits) - 1) });
      } else if (e.tr === 'bass') {
        const pts = [{ dt: 0, midi: e.midi }, ...e.glides];
        pts.forEach((g, i) => { const nx = pts[i + 1] ? pts[i + 1].dt : e.len; notes.bass.push({ t: t + g.dt * T16, m: g.midi, v: 110, d: (nx - g.dt) * T16 }); });
      } else notes[e.tr].push({ t: t + Math.round((e.off || 0) * p.bpm / 60 * PPQ), m: e.midi, v: vel(e.v), d: e.len * T16 - 2 });
    }
  }
  const chunks = [];
  const used = TRACKS.filter(t => notes[t].length);
  used.forEach((t, i) => chunks.push(...trackChunk(t === 'bass' ? '808' : t === 'chords' ? 'Acordes' : t === 'mel' ? 'Melodia' : LANE_NAMES[t], notes[t], i % 16 === 9 ? 10 : i % 16, i === 0 ? p.bpm : 0)));
  const head = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 1, 0, used.length, 0, PPQ];
  return new Blob([new Uint8Array([...head, ...chunks])], { type: 'audio/midi' });
}

export async function share(files, title) {
  try {
    if (navigator.canShare && navigator.canShare({ files })) { await navigator.share({ files, title }); return 'shared'; }
  } catch (e) { if (e && e.name === 'AbortError') return 'cancel'; }
  for (const f of files) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 120000);
  }
  return 'download';
}
