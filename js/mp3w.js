// LATIDO · mp3w.js — codifica MP3 en segundo plano (Web Worker clásico) con LAME (vendor/lame.min.js, LGPL)
importScripts('vendor/lame.min.js');

// Etiqueta ID3v2.3: título, BPM y tonalidad (los DAW y apps de música los leen)
function id3(tags) {
  const frames = [];
  for (const [id, txt] of Object.entries(tags)) {
    if (!txt) continue;
    const s = String(txt), b = [1, 0xff, 0xfe]; // UTF-16 con BOM
    for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); b.push(c & 255, c >> 8); }
    const n = b.length;
    frames.push(...[...id].map(c => c.charCodeAt(0)), (n >>> 24) & 255, (n >> 16) & 255, (n >> 8) & 255, n & 255, 0, 0, ...b);
  }
  const n = frames.length;
  return new Uint8Array([0x49, 0x44, 0x33, 3, 0, 0, (n >> 21) & 127, (n >> 14) & 127, (n >> 7) & 127, n & 127, ...frames]);
}

onmessage = e => {
  const { L, R, sr, kbps, tags } = e.data;
  try {
    const enc = new lamejs.Mp3Encoder(2, sr, kbps || 320), n = L.length, BLK = 1152 * 8;
    const parts = [id3(tags || {})], l16 = new Int16Array(BLK), r16 = new Int16Array(BLK);
    // float → 16 bits con dither triangular (sin distorsión de cuantización en colas y fundidos)
    const q = x => { const d = (Math.random() - Math.random()) / 32768; let v = Math.round(Math.max(-1, Math.min(1, x + d)) * 32767); return v < -32768 ? -32768 : v; };
    for (let i = 0; i < n; i += BLK) {
      const m = Math.min(BLK, n - i);
      for (let j = 0; j < m; j++) { l16[j] = q(L[i + j]); r16[j] = q(R[i + j]); }
      const out = enc.encodeBuffer(m === BLK ? l16 : l16.subarray(0, m), m === BLK ? r16 : r16.subarray(0, m));
      if (out.length) parts.push(new Uint8Array(out));
      if ((i / BLK) % 40 === 0) postMessage({ progress: i / n });
    }
    const end = enc.flush(); if (end.length) parts.push(new Uint8Array(end));
    postMessage({ done: new Blob(parts, { type: 'audio/mpeg' }) });
  } catch (err) { postMessage({ error: String(err && err.message || err) }); }
};
