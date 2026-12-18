// LATIDO · unzip.js — lector de ZIP mínimo (sin librerías) para importar carpetas de samples
// Lee el índice del final del archivo y descomprime cada entrada por separado (poca memoria),
// con DecompressionStream('deflate-raw'). Admite ZIP64.
const u16 = (v, o) => v.getUint16(o, true), u32 = (v, o) => v.getUint32(o, true);
const u64 = (v, o) => Number(v.getBigUint64(o, true));

export async function zipEntries(file) {
  const tailLen = Math.min(file.size, 65557 + 20);
  const tail = new DataView(await file.slice(file.size - tailLen).arrayBuffer());
  let e = -1;
  for (let i = tailLen - 22; i >= 0; i--) if (u32(tail, i) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error('No es un ZIP válido');
  let count = u16(tail, e + 10), cdSize = u32(tail, e + 12), cdOff = u32(tail, e + 16);
  if (cdOff === 0xffffffff || cdSize === 0xffffffff || count === 0xffff) { // ZIP64
    const li = e - 20;
    if (li >= 0 && u32(tail, li) === 0x07064b50) {
      const recOff = u64(tail, li + 8);
      const rec = new DataView(await file.slice(recOff, recOff + 56).arrayBuffer());
      if (u32(rec, 0) === 0x06064b50) { count = u64(rec, 32); cdSize = u64(rec, 40); cdOff = u64(rec, 48); }
    }
  }
  const cd = new DataView(await file.slice(cdOff, cdOff + cdSize).arrayBuffer());
  const out = [], td8 = new TextDecoder('utf-8');
  let p = 0;
  while (p + 46 <= cd.byteLength && u32(cd, p) === 0x02014b50) {
    const method = u16(cd, p + 10), nl = u16(cd, p + 28), xl = u16(cd, p + 30), cl = u16(cd, p + 32);
    let csize = u32(cd, p + 20), usize = u32(cd, p + 24), loff = u32(cd, p + 42);
    const name = td8.decode(new Uint8Array(cd.buffer, cd.byteOffset + p + 46, nl));
    // campo extra ZIP64 (0x0001)
    let x = p + 46 + nl; const xe = x + xl;
    while (x + 4 <= xe) {
      const id = u16(cd, x), sz = u16(cd, x + 2); let q = x + 4;
      if (id === 1) {
        if (usize === 0xffffffff) { usize = u64(cd, q); q += 8; }
        if (csize === 0xffffffff) { csize = u64(cd, q); q += 8; }
        if (loff === 0xffffffff) { loff = u64(cd, q); q += 8; }
      }
      x += 4 + sz;
    }
    if (!name.endsWith('/')) out.push({ name, size: usize, read: () => readEntry(file, loff, csize, method) });
    p += 46 + nl + xl + cl;
  }
  return out;
}

async function readEntry(file, off, csize, method) {
  const h = new DataView(await file.slice(off, off + 30).arrayBuffer());
  if (u32(h, 0) !== 0x04034b50) throw new Error('Entrada ZIP dañada');
  const start = off + 30 + u16(h, 26) + u16(h, 28);
  const blob = file.slice(start, start + csize);
  if (method === 0) return blob.arrayBuffer();
  if (method === 8) {
    if (typeof DecompressionStream === 'undefined') throw new Error('Este navegador no descomprime ZIP');
    return new Response(blob.stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer();
  }
  throw new Error('Compresión ZIP no soportada');
}
