// LATIDO · gen.js — teoría musical, generación de ideas y línea de tiempo (eventos por paso)
import { G, CHORD_STYLES, SONGS, SECTION } from './genres.js';
import { DRUMS, BASS, INST, LANES, userSound } from './sounds.js';
import { tpick, w as tw, active as tasteOn, score as tscore } from './taste.js';

export const SCALES = { minor: [0, 2, 3, 5, 7, 8, 10], harmonicMinor: [0, 2, 3, 5, 7, 8, 11], phrygian: [0, 1, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], major: [0, 2, 4, 5, 7, 9, 11] };
export const SCALE_NAMES = { minor: 'Menor', harmonicMinor: 'Menor armónica', phrygian: 'Frigia', dorian: 'Dórica', major: 'Mayor' };
export const NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const TRACKS = ['kick', 'snare', 'hat', 'open', 'perc', 'bass', 'chords', 'mel'];
export const BASS_ROWS = ['Raíz', '3ª', '5ª', '7ª', 'Oct'];
export const EXT_NAMES = { t: 'Tríada', '7': 'Séptima', '9': 'Novena', '11': 'Undécima', s: 'Sus' };

const rnd = Math.random;
const pick = a => a[Math.floor(rnd() * a.length)];
// elige con preferencia por los primeros elementos
const pickFront = a => a[Math.min(a.length - 1, Math.floor(Math.pow(rnd(), 1.7) * a.length))];

// «Mis sonidos»: lib.js lo rellena; si use=true las ideas nuevas tiran de aquí
export const POOL = { use: true, kick: [], snare: [], hat: [], open: [], perc: [], bass: [] };
export function poolPick(lane, genre) {
  const l = POOL.use && POOL[lane];
  if (!l || !l.length) return null;
  const tagged = l.filter(x => x.tags.includes(genre));
  return pick(tagged.length && rnd() < .8 ? tagged : l).id;
}
const pickW = list => { let t = list.reduce((s, x) => s + x[1], 0), r = rnd() * t; for (const [v, w] of list) { if ((r -= w) <= 0) return v; } return list[0][0]; };
export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
const TRAPPY = /trap|drill|urbano/;

// ── Configuración: género + subestilo («vibe»). Sin p.sub = el género tal cual (beats antiguos) ──
const CFG = {};
export function cfg(p) {
  const g = G[p.genre], key = g.id + '/' + (p.sub || '');
  if (CFG[key]) return CFG[key];
  const s = (p.sub && g.subs.find(x => x.id === p.sub)) || {};
  const c = {
    ...g, ...s, id: g.id, name: g.name, sub: g.sub, subId: s.id || null, subName: s.n || '',
    kit: { ...g.kit, ...(s.kit || {}) }, drums: { ...g.drums, ...(s.drums || {}) }, mel: { ...g.mel, ...(s.mel || {}) },
    groove: { kick: 0, snare: 0, hat: 0, perc: 0, jit: 0, ...(s.groove || {}) }, roll: s.roll || 1, subBpm: !!s.bpm,
  };
  if (s.bpm) c.def = Math.round((s.bpm[0] + s.bpm[1]) / 2);
  return CFG[key] = c;
}
const scalePick = g => pickW(g.scales.map(([s, x]) => [s, x * Math.exp(.45 * tw('sc:' + s))]));
const bpmFor = g => Math.round(g.subBpm ? g.bpm[0] + (g.bpm[1] - g.bpm[0]) * (.2 + .6 * rnd()) : g.def + (rnd() - .5) * 4);
export const hitsOf = v => v === 6 ? 3 : v >= 3 ? v - 1 : 1;

export function semis(scale, deg) { const sc = SCALES[scale], o = Math.floor(deg / 7), i = ((deg % 7) + 7) % 7; return o * 12 + sc[i]; }

// ── Acordes ──
export function chordInfo(p, slot) {
  const { d, x } = p.prog[slot], s = p.scale, r = semis(s, d);
  const third = semis(s, d + 2) - r, fifth = semis(s, d + 4) - r, sev = semis(s, d + 6) - r;
  // la 11ª solo en acordes menores con 9ª y 11ª limpias; si no, novena
  let e = x === '11' && !(third === 3 && fifth === 7 && semis(s, d + 8) - r === 14 && semis(s, d + 10) - r === 17) ? '9' : x;
  if (e === '9' && p.v >= 3 && semis(s, d + 8) - r !== 14) e = '7'; // una 9ª menor suena a error: séptima
  let iv = [0, third, fifth];
  if (e === '7' || e === '9') iv.push(sev);
  if (e === '9') { iv.push(semis(s, d + 8) - r); iv.splice(2, 1); }
  if (e === '11') iv = [third, sev, 14, 17]; // sin raíz (ya la toca el 808): b3 b7 9 11
  if (x === 's') iv = [0, third === 3 ? 2 : 5, fifth];
  const rootPc = (p.root + r) % 12;
  let q = fifth === 6 ? 'dim' : fifth === 8 ? 'aug' : third === 3 ? 'm' : '';
  let name = NOTES[rootPc];
  if (x === 's') name += third === 3 ? 'sus2' : 'sus4';
  else if (e === '7') name += q === 'm' ? 'm7' : q === 'dim' ? 'm7b5' : sev === 11 ? 'maj7' : '7';
  else if (e === '9') name += q === 'm' ? 'm9' : q === 'dim' ? 'm7b5' : sev === 11 ? 'maj9' : '9';
  else if (e === '11') name += 'm11';
  else name += q;
  return { rootPc, iv, name, q, deg: d };
}
export const okDeg = (scale, d) => { const r = semis(scale, d), f = semis(scale, d + 4) - r; return f === 7; };
export const validProg = (scale, prog) => prog.every(d => okDeg(scale, d));

// Voicing con conducción de voces (notas MIDI)
function voice(pcs, prev, center) {
  const cands = [];
  for (let inv = 0; inv < pcs.length; inv++) {
    const order = pcs.slice(inv).concat(pcs.slice(0, inv));
    for (let base = center - 14; base <= center + 2; base++) {
      if (((base % 12) + 12) % 12 !== order[0]) continue;
      const v = [base]; for (let i = 1; i < order.length; i++) { let n = v[i - 1] + 1; while (((n % 12) + 12) % 12 !== order[i]) n++; v.push(n); }
      cands.push(v);
      if (v.length >= 4) { const d2 = v.slice(); const x = d2.splice(d2.length - 2, 1)[0] - 12; cands.push([x, ...d2]); }
    }
  }
  let best = null, bs = 1e9;
  for (const v of cands) {
    const span = v[v.length - 1] - v[0];
    let s = span > 14 ? 50 : 0;
    for (let i = 1; i < v.length; i++) if (v[i] - v[i - 1] === 1) s += v[i] < 61 ? 7 : 3;
    if (prev) for (const n of v) s += Math.min(...prev.map(m => Math.abs(m - n)));
    else s += Math.abs(v.reduce((a, b) => a + b, 0) / v.length - center) * 2;
    s += Math.abs(v[0] - (center - 6)) * 0.15;
    if (s < bs) { bs = s; best = v; }
  }
  return best;
}
let vMemo = { k: '', v: null };
export function voicings(p) {
  const key = p.root + p.scale + JSON.stringify(p.prog);
  if (vMemo.k === key) return vMemo.v;
  const out = []; let prev = null; const center = 63;
  for (let i = 0; i < 4; i++) {
    const c = chordInfo(p, i); const pcs = c.iv.map(x => (c.rootPc + x) % 12);
    prev = voice(pcs, prev, center); out.push({ ...c, notes: prev });
  }
  vMemo = { k: key, v: out };
  return out;
}
export const bassRoot = (p, slot) => { const pc = (p.root + semis(p.scale, p.prog[slot].d)) % 12; let m = 24 + pc; if (m < 28) m += 12; return m; };
export function bassMidi(p, slot, row) {
  const d = p.prog[slot].d, r = semis(p.scale, d), root = bassRoot(p, slot);
  const iv = [0, semis(p.scale, d + 2) - r, semis(p.scale, d + 4) - r, semis(p.scale, d + 6) - r, 12][row] || 0;
  return root + iv;
}
export const melBase = p => { let b = 48 + p.root; if (b < 55) b += 12; return b; };
export const melMidi = (p, row) => melBase(p) + semis(p.scale, row) + 12 * (p.mel.oct || 0) + 12 * ((sound('mel', p.mel.sound).p.oct) || 0);
export const MEL_ROWS = 15;

// ── Sonidos ──
export function sound(track, ref) {
  if (ref && ref.p) return ref;
  const id = ref && ref.id;
  if (id && id.startsWith('u:')) { const u = userSound(track, id); if (u) return u; }
  if (track === 'bass') return BASS[id] || BASS.b_sucio;
  if (track === 'chords' || track === 'mel') return INST[id] || INST.piano;
  return (DRUMS[track] && DRUMS[track][id]) || Object.values(DRUMS[track])[0];
}

// ── Nombres ──
const NM = ['Cristal', 'Humo', 'Asfalto', 'Fuego', 'Espejo', 'Ruido', 'Silencio', 'Brillo', 'Hielo', 'Polvo', 'Eco', 'Pulso', 'Vértigo', 'Ritual', 'Invierno', 'Motor', 'Diamante', 'Callejón', 'Mármol', 'Neón'];
const AM = ['Roto', 'Lento', 'Frío', 'Oscuro', 'Eterno', 'Salvaje', 'Caro', 'Sucio', 'Blanco', 'Perdido', 'Nocturno', 'Ciego', 'Mudo', 'Dorado'];
const NF = ['Noche', 'Sombra', 'Lluvia', 'Calle', 'Marea', 'Ciudad', 'Fiebre', 'Niebla', 'Huella', 'Llama', 'Promesa', 'Ruta', 'Herida', 'Escarcha'];
const AF = ['Rota', 'Lenta', 'Fría', 'Oscura', 'Eterna', 'Salvaje', 'Cara', 'Sucia', 'Blanca', 'Perdida', 'Nocturna', 'Ciega', 'Muda', 'Dorada'];
export const beatName = () => rnd() < .5 ? pick(NM) + ' ' + pick(AM) : pick(NF) + ' ' + pick(AF);

// ── Patrones ──
const CODE = { '-': 0, x: 1, o: 2, '2': 3, '3': 4, '4': 5, t: 6 };
export const parse = s => [...s].map(c => CODE[c] || 0);
export const STEP_LABEL = ['', 'Normal', 'Suave', 'Roll ×2', 'Roll ×3', 'Roll ×4', 'Tresillo'];

export function rollProg(p) {
  const g = cfg(p);
  let bank = g.prog.filter(pr => validProg(p.scale, pr));
  if (!bank.length) bank = [[0, 5, 3, 4], [0, 3, 4, 0], [0, 0, 3, 3]].filter(pr => validProg(p.scale, pr));
  if (!bank.length) bank = [[0, 0, 0, 0]];
  const cur = p.prog && p.prog.map(c => c.d).join('');
  const keys = bank.map(b => b.join(''));
  let k = tpick(keys, 'pr:' + p.genre + ':'); if (keys.length > 1 && k === cur) k = pick(keys.filter(b => b !== cur));
  const x = pick(g.ext);
  p.prog = [...k].map(d => ({ d: +d, x }));
}

// Batería: varios candidatos y se queda con el que mejor encaja con el resto
function drumCand(p, g, lane) {
  const st = parse(pickFront(g.drums[lane]));
  if (lane === 'hat' && TRAPPY.test(p.genre) && rnd() < .45) { const pos = pick([11, 13, 14, 15]); st[pos] = pick([3, 4, 4, 5]); }
  if (lane === 'kick' && rnd() < .25) { const free = [6, 11, 14, 3].filter(i => !st[i] && !st[i - 1] && !st[i + 1]); if (free.length) st[pick(free)] = 1; }
  if (lane === 'snare' && rnd() < .2 && !/reggaeton/.test(p.genre)) { const pos = pick([7, 13, 15]); if (!st[pos]) st[pos] = 2; }
  return st;
}
function drumScore(p, lane, st) {
  let s = 0; const D = p.drums;
  if (lane === 'kick' && D.snare) st.forEach((v, i) => { if (v && D.snare.steps[i] === 1 && i !== 8 && i !== 14) s -= 1.2; });
  if (lane === 'snare' && D.kick) st.forEach((v, i) => { if (v === 2 && D.kick.steps[i]) s -= .8; });
  if (lane === 'kick' && !st[0]) s -= 2;
  return s;
}
export function rollDrum(p, lane, keepSound) {
  const g = cfg(p);
  if (!keepSound || !p.drums[lane]) p.drums[lane] = { sound: { id: poolPick(lane, p.genre) || tpick(g.kit[lane], 's:' + lane + ':') }, steps: [] };
  const prev = p.drums[lane].steps.join();
  let best = null, bs = -1e9;
  for (let c = 0; c < (p.v >= 3 ? 6 : 1); c++) {
    let st = drumCand(p, g, lane);
    if (p.v < 3 && prev && st.join() === prev && g.drums[lane].length > 1) st = parse(pick(g.drums[lane].filter(s => parse(s).join() !== prev)));
    const sc = (st.join() === prev ? -4 : 0) + drumScore(p, lane, st) + rnd() * 1.4;
    if (sc > bs) { bs = sc; best = st; }
  }
  p.drums[lane].steps = best;
  if (p.vmap) setVar(p, lane);
}

function bassCand(p, g) {
  let on;
  if (g.bassR) on = parse(pickFront(g.bassR)).map(v => v > 0);
  else { on = p.drums.kick.steps.map(v => v > 0); if (rnd() < .4) { const f = [14, 13, 11, 6].find(i => !on[i] && !on[i - 1]); if (f) on[f] = true; } }
  if (on.filter(Boolean).length < 2) on[8] = true;
  let rowPrev = 0; const steps = [];
  on.forEach((o, i) => {
    if (!o) { steps.push(0); return; }
    let r = 0;
    if (i > 0) { const q = rnd(); if (q < g.octJump) r = rowPrev === 4 ? 0 : 4; else if (q < g.octJump + .1) r = 2; else if (/drill/.test(p.genre) && q < g.octJump + .2) r = 3; }
    const s = i > 0 && (r !== rowPrev ? rnd() < g.slide * 1.8 : rnd() < g.slide * .4);
    steps.push({ r, s }); rowPrev = r;
  });
  return steps;
}
function bassScore(p, steps) {
  const k = p.drums.kick.steps, n = steps.filter(Boolean);
  let s = steps[0] ? 1.5 : -2;
  s -= Math.max(0, n.filter(x => x.s).length - 3) * .8;          // demasiados glides marean
  s -= Math.max(0, n.filter(x => x.r !== 0).length - n.length * .5) * .5; // la raíz manda
  steps.forEach((x, i) => { if (x && k[i]) s += .15; });           // 808 pegado al kick
  return s;
}
export function rollBass(p, keepSound) {
  const g = cfg(p);
  if (!keepSound || !p.bass) p.bass = { sound: { id: poolPick('bass', p.genre) || tpick(g.bass, 's:bass:') }, steps: [] };
  let best = null, bs = -1e9;
  for (let c = 0; c < (p.v >= 3 ? 5 : 1); c++) { const st = bassCand(p, g), sc = bassScore(p, st) + rnd() * 1.2; if (sc > bs) { bs = sc; best = st; } }
  p.bass.steps = best;
  if (p.vmap) setVar(p, 'bass');
}

export function rollChords(p, keepSound) {
  const g = cfg(p);
  if (!keepSound || !p.chords) p.chords = { sound: { id: tpick(g.chordInst, 's:chords:') }, style: tpick(g.chordStyle, 'cs:'), oct: 0 };
  else p.chords.style = pick(g.chordStyle);
}

// ── Melodía: genera candidatos (paseo y motivo) y se queda con el que mejor puntúa ──
function rhythmBar(M) {
  const res = []; let s = 0;
  const w = i => M.dens * (M.syn.includes(i) ? 1.7 : i % 4 === 0 ? 1 : i % 2 === 0 ? .7 : .3);
  for (let i = 0; i < 16; i++) if (rnd() < w(i)) res.push(i);
  if (res.length < 2) res.push(...[0, 8].filter(x => !res.includes(x)));
  res.sort((a, b) => a - b);
  return res.map((t, k) => { const gap = (res[k + 1] ?? 16) - t; return [t, Math.max(1, Math.min(gap, pick(M.lens)))]; });
}
function chordSet(p, b) { const { d, x } = p.prog[b]; const s = [d, d + 2, d + 4]; if (x === '7' || x === '9' || x === '11') s.push(d + 6); return new Set(s.map(v => ((v % 7) + 7) % 7)); }
const m7 = r => ((r % 7) + 7) % 7;
function nearTone(cs, r, dir = 1) { let best = r, bd = 99; for (let c = 1; c <= 13; c++) if (cs.has(m7(c))) { const d = Math.abs(c - r) - (Math.sign(c - r) === dir ? .25 : 0); if (d < bd) { bd = d; best = c; } } return best; }
const fold = r => r < 1 ? 2 - r : r > 13 ? 26 - r : r;

function pitchWalk(p, rhythm) {
  const notes = []; let cur = 4 + Math.floor(rnd() * 4), n = 0, total = rhythm.reduce((a, b) => a + b.length, 0);
  rhythm.forEach((bar, b) => {
    const cs = chordSet(p, b);
    bar.forEach(([t, l], k) => {
      const pos = ((b % 2) * 16 + t) / 32, dir = pos < .5 ? 1 : -1, strong = t % 4 === 0 || k === 0;
      let r;
      if (strong) {
        let best = null, bd = 99;
        for (let c = 1; c <= 13; c++) if (cs.has(c % 7)) { const dist = Math.abs(c - cur) - (Math.sign(c - cur) === dir ? .5 : 0); if (dist < bd) { bd = dist; best = c; } }
        r = best ?? cur;
      } else {
        const q = rnd(); const mv = q < .55 ? 1 : q < .8 ? 2 : q < .9 ? 0 : 3;
        r = cur + mv * (rnd() < .72 ? dir : -dir);
      }
      r = Math.max(1, Math.min(13, r)); cur = r; n++;
      notes.push({ t: b * 16 + t, r, l, v: strong ? .92 : .74 + rnd() * .12 });
    });
  });
  return notes;
}
// Motivo: una idea corta (un compás o medio repetido) que se repite adaptándose a cada acorde; el 4º compás contesta
function motifMel(p, M) {
  let A = rhythmBar(M);
  if (rnd() < .35) { const h = A.filter(([t]) => t < 8).map(([t, l]) => [t, Math.min(l, 8 - t)]); if (h.length >= 2) A = h.concat(h.map(([t, l]) => [t + 8, l])); }
  while (A.length > 7) A.splice(1 + Math.floor(rnd() * (A.length - 1)), 1);
  const iv = A.map((_, i) => i ? pickW([[1, 3], [-1, 3], [2, 1.5], [-2, 1.5], [0, 1.1], [3, .45], [-3, .45], [4, .2]]) : 0);
  const B = rnd() < .55 ? rhythmBar(M) : A, notes = [];
  const s0 = nearTone(chordSet(p, 0), 4 + Math.floor(rnd() * 5));
  let start = s0;
  for (let b = 0; b < 4; b++) {
    const cs = chordSet(p, b), R = b === 3 ? B : A;
    if (b === 1) start = nearTone(cs, s0 + pick([-1, 1, 2, -2]), rnd() < .5 ? 1 : -1);
    if (b === 2) start = s0;
    if (b === 3) start = nearTone(cs, notes[notes.length - 1].r);
    let r = start;
    const c3 = chordSet(p, 3), tgt = c3.has(0) && rnd() < .7 ? 7 : nearTone(c3, start, -1);
    R.forEach(([t, l], i) => {
      const strong = t % 4 === 0 || i === 0;
      if (b === 3 && R !== A) r = i === R.length - 1 ? tgt : fold(r + Math.sign(tgt - r || -1) * pick([1, 1, 2]) * (rnd() < .8 ? 1 : -1));
      else if (i) r = fold(r + iv[i]);
      let rr = Math.max(1, Math.min(13, r));
      if (strong && !cs.has(m7(rr))) rr = cs.has(m7(rr + 1)) ? rr + 1 : rr - 1;
      if (b === 3 && i === R.length - 1) rr = tgt;
      notes.push({ t: b * 16 + t, r: Math.max(1, Math.min(13, rr)), l, v: strong ? .92 : .75 + rnd() * .11 });
    });
  }
  return notes;
}
function scoreMel(p, notes) {
  let s = 0, strongCt = 0, strongN = 0, steps = 0, leaps = 0, runs = 0, run = 1;
  notes.forEach((n, i) => {
    const b = Math.floor(n.t / 16), cs = chordSet(p, b);
    if (n.t % 4 === 0) { strongN++; if (cs.has(n.r % 7)) strongCt++; }
    if (i) { const d = Math.abs(n.r - notes[i - 1].r); if (d <= 2) steps++; if (d > 4) leaps++; if (d === 0) { run++; if (run > 3) runs++; } else run = 1; }
    if (p.scale === 'harmonicMinor' && n.r % 7 === 6 && notes[i + 1] && notes[i + 1].r % 7 === 0) s += .6;
  });
  const rs = notes.map(n => n.r), span = Math.max(...rs) - Math.min(...rs);
  s += 3 * (strongN ? strongCt / strongN : .5);
  s -= 2 * Math.abs(steps / Math.max(1, notes.length - 1) - .65);
  s -= .5 * leaps + runs;
  if (span < 4) s -= 1; if (span > 9) s -= 1 + (span - 9) * .7;
  s -= Math.abs(rs.reduce((a, b) => a + b, 0) / rs.length - 6.5) * .25;
  const last = notes[notes.length - 1]; if (last && chordSet(p, 3).has(last.r % 7)) s += 1; if (last && last.r % 7 === 0) s += .5;
  // pegadizo: compases que repiten el ritmo del primero; demasiadas notas cansan
  const rh = [0, 1, 2, 3].map(b => notes.filter(n => Math.floor(n.t / 16) === b).map(n => n.t % 16).join());
  let same = 0; for (let b = 1; b < 4; b++) if (rh[b] && rh[b] === rh[0]) same++;
  s += Math.min(same, 2) * .45;
  if (notes.length / 4 > 7) s -= (notes.length / 4 - 7) * .4;
  return s + rnd() * .3;
}
export function genMel(p, keepRhythm) {
  const M = cfg(p).mel;
  let best = null, bs = -1e9;
  for (let c = 0; c < 30; c++) {
    let rhythm, notes;
    if (keepRhythm && p.mel.notes.length) { rhythm = [[], [], [], []]; p.mel.notes.forEach(n => rhythm[Math.floor(n.t / 16)].push([n.t % 16, n.l])); }
    else if (c % 3 === 2) notes = motifMel(p, M);
    else { const A = rhythmBar(M), B = rhythmBar(M), C = rhythmBar(M); rhythm = pick([[A, B, A, C], [A, A, A, B], [A, B, A, B], [A, A, B, C]]); }
    if (!notes) {
      notes = pitchWalk(p, rhythm);
      // la repetición de la frase (compás 3 = compás 1) hace que se pegue
      if (!keepRhythm && rhythm[2] === rhythm[0] && rnd() < .7) {
        const first = notes.filter(n => n.t < 16), cs = chordSet(p, 2);
        notes = notes.filter(n => n.t < 32 || n.t >= 48).concat(first.map(n => {
          let r = n.r; if (n.t % 4 === 0 && !cs.has(r % 7)) r += cs.has((r + 1) % 7) ? 1 : -1;
          return { ...n, t: n.t + 32, r };
        })).sort((a, b) => a.t - b.t);
      }
    }
    const sc = scoreMel(p, notes);
    if (sc > bs) { bs = sc; best = notes; }
  }
  return best;
}
export function rollMel(p, keepSound, keepRhythm) {
  const g = cfg(p);
  if (!keepSound || !p.mel) p.mel = { sound: { id: tpick(g.melInst.filter(i => !p.chords || i !== p.chords.sound.id), 's:mel:') }, notes: [], oct: 0 };
  p.mel.notes = genMel(p, keepRhythm);
}

// ── Variaciones por compás: el 2º y el 4º compás cambian (rolls, tresillos, fills, 808 que desliza) ──
// p.vmap[pista][compás] = [[paso, valor, tono por golpe, tono inicial], …] sobre el patrón base
export function rollVar(p, lane) {
  const g = cfg(p), R = g.roll || 1, out = {}, gen = p.genre, trappy = TRAPPY.test(gen);
  const base = lane === 'bass' ? p.bass.steps : p.drums[lane].steps;
  if (!base.some(Boolean)) return undefined;
  const free = i => i >= 0 && i < 16 && !base[i];
  const put = (bar, i, v, pr, po) => { if (i < 0 || i > 15) return; const a = out[bar] = out[bar] || [], o = pr || po ? [i, v, pr || 0, po || 0] : [i, v], j = a.findIndex(x => x[0] === i); if (j >= 0) a[j] = o; else a.push(o); };
  const putF = (bar, i, v) => { if (free(i)) put(bar, i, v); };
  if (lane === 'hat') {
    if (trappy) {
      if (rnd() < Math.min(.9, .5 * R)) { const i = pick([4, 6, 10, 12]); if (rnd() < .5) { put(1, i, 6); put(1, i + 1, 0); } else put(1, i, pick([3, 3, 4]), rnd() < .35 ? pick([.8, -.8]) : 0); }
      const f = pick(['sube', 'tres', 'hueco', 'tres2', 'baja']);
      if (f === 'sube') [12, 13, 14, 15].forEach((i, k) => put(3, i, k < 2 ? 3 : 4, .4, k * 1.2));
      else if (f === 'tres') { put(3, 8, 6); put(3, 9, 0); put(3, 12, 6); put(3, 13, 0); }
      else if (f === 'hueco') { put(3, 12, 0); put(3, 13, 0); put(3, 14, 5, -.7); put(3, 15, 4, -.7, -2.8); }
      else if (f === 'tres2') { put(3, 10, 6); put(3, 11, 0); put(3, 14, 6, 1); put(3, 15, 0); }
      else { put(3, 13, 3); put(3, 14, 4, -.5); put(3, 15, 5, -.5, -1.5); }
      if (R > 1.2 && rnd() < .6) put(2, 14, 4, .6);
    } else if (gen === 'reggaeton') { if (rnd() < .7) { put(3, 14, 1); put(3, 15, rnd() < .5 ? 3 : 2); } }
    else if (gen === 'rnb') { if (rnd() < .6) { put(3, 14, 6); put(3, 15, 0); } }
    else if (rnd() < .55) { put(3, 14, 1); put(3, 15, gen === 'detroit' ? 2 : 1); }
  }
  if (lane === 'kick') {
    const cand = { reggaeton: [14, 10], trap: [14, 15, 11, 13], drill: [13, 15, 6, 3], urbano: [14, 11, 15], boombap: [15, 11, 7], rnb: [15, 14, 10], detroit: [14, 15, 6] }[gen] || [14];
    const ok = cand.filter(i => free(i) && free(i - 1) && (i === 15 || free(i + 1)));
    if (ok.length && rnd() < .65) put(3, pick(ok.slice(0, 2)), 1);
    if ((gen === 'drill' || gen === 'boombap') && ok.length > 1 && rnd() < .5) put(1, pick(ok), gen === 'boombap' ? 2 : 1);
  }
  if (lane === 'snare') {
    if (gen === 'reggaeton') { if (rnd() < .6) { putF(3, 12, 2); putF(3, 15, 2); } }
    else if (trappy) { const r = rnd(); if (r < .35) { putF(3, 14, 2); putF(3, 15, 2); } else if (r < .6) putF(3, 13, 2); else if (gen === 'drill' && r < .85) putF(3, 14, 1); }
    else if (gen === 'detroit') { if (rnd() < .6) { putF(3, 14, 1); putF(3, 15, 1); } }
    else { if (rnd() < .55) putF(3, pick([7, 15, 10]), 2); if (rnd() < .3) putF(1, pick([7, 10]), 2); }
  }
  if (lane === 'open' && rnd() < (trappy ? .35 : .5)) putF(3, 14, 1);
  if (lane === 'perc') {
    const hits = base.map((v, i) => v ? i : -1).filter(i => i >= 0);
    if ((gen === 'reggaeton' || gen === 'urbano') && rnd() < .55) { put(3, 14, 3); put(3, 15, 4); }
    else if (hits.length && rnd() < .6) { const bar = pick([1, 3]), i = pick(hits), j = i + pick([1, -1]); if (free(j)) { put(bar, i, 0); put(bar, j, base[i]); } }
  }
  if (lane === 'bass') {
    const pr = { trap: .7, drill: .75, urbano: .6, reggaeton: .4, detroit: .5, boombap: .35, rnb: .35 }[gen] || .4;
    if (rnd() < pr) { const i = pick(trappy ? [14, 12, 15] : [14, 15]); if (free(i) || trappy) put(3, i, trappy ? { r: pick([4, 4, 2, 0]), s: true } : { r: pick([4, 2]), s: false }); }
    if (gen === 'drill' && rnd() < .5) { const i = pick([6, 10, 13]); if (free(i)) put(1, i, { r: pick([3, 4, 2]), s: true }); }
  }
  return Object.keys(out).length ? out : undefined;
}
function setVar(p, lane) { const v = rollVar(p, lane); if (v) p.vmap[lane] = v; else delete p.vmap[lane]; }
export function rollVarAll(p) { p.vmap = {}; for (const l of [...LANES, 'bass']) setVar(p, l); }

// ── Proyecto ──
function build(gid, sub) {
  const g0 = G[gid], sid = sub || tpick(g0.subs.map(s => s.id), 'g:' + gid + '/', 1);
  const p = {
    v: 3, id: uid(), name: beatName(), genre: g0.id, sub: sid, created: Date.now(), updated: Date.now(),
    bpm: 0, swing: 0, root: Math.floor(rnd() * 12), scale: 'minor', fills: true, vinyl: 0, drums: {}, mix: {},
    song: SONGS.completa.s.map(([t, b]) => ({ t, b })),
    vary: true, hum: true, arr: { drop: pickW([[2, .3], [4, .3], [8, .25], [16, .15]]), stop: rnd() < .6 }, vmap: {},
  };
  const g = cfg(p);
  p.bpm = bpmFor(g); p.swing = g.swing; p.vinyl = g.vinyl || 0; p.scale = scalePick(g);
  rollProg(p);
  LANES.forEach(l => rollDrum(p, l));
  rollBass(p); rollChords(p); rollMel(p);
  TRACKS.forEach(t => { p.mix[t] = { v: g.mix[t], m: false, s: false, rev: g.send[t] || 0 }; });
  p.mix.master = { space: .5, punch: .5 };
  return p;
}
// Si ya sabe lo que te gusta, prepara varias ideas y te da la que más encaja
export function newProject(gid, sub) {
  if (!tasteOn()) return build(gid, sub);
  let best = null, bs = -1e9;
  for (let i = 0; i < 3; i++) { const c = build(gid, sub), sc = tscore(c) + rnd() * 1.5; if (sc > bs) { bs = sc; best = c; } }
  return best;
}

// Re-genera todo manteniendo el género, la vibe y los sonidos elegidos
function reroll(p) {
  const g = cfg(p);
  p.root = Math.floor(rnd() * 12); p.scale = p.v >= 3 ? scalePick(g) : pickW(g.scales); p.name = beatName();
  rollProg(p); LANES.forEach(l => rollDrum(p, l, true)); rollBass(p, true); rollChords(p, true); rollMel(p, true);
}
export function rollAll(p) {
  if (!tasteOn()) return reroll(p);
  let best = null, bs = -1e9;
  for (let i = 0; i < 4; i++) { const c = JSON.parse(JSON.stringify(p)); reroll(c); const sc = tscore(c) + rnd() * 1.5; if (sc > bs) { bs = sc; best = c; } }
  Object.assign(p, best);
}

// Cambiar de vibe: tempo, escala, sonidos y patrones nuevos dentro del mismo beat
export function setSub(p, id) {
  p.sub = id; const g = cfg(p);
  p.bpm = bpmFor(g); p.swing = g.swing; p.vinyl = g.vinyl || 0;
  if (!g.scales.some(([s]) => s === p.scale)) p.scale = scalePick(g);
  if (p.vary === undefined) { p.vary = true; p.hum = true; p.vmap = {}; }
  if (!p.vmap) p.vmap = {};
  p.v = Math.max(p.v || 1, 3);
  rollProg(p); LANES.forEach(l => rollDrum(p, l)); rollBass(p); rollChords(p); rollMel(p);
}

// ── Dirigir: «Más oscuro», «Más energía», «Más simple», «Más sucio» ──
const DARK = ['major', 'dorian', 'minor', 'harmonicMinor', 'phrygian'];
const cnt = st => st.filter(Boolean).length;
export function steer(p, kind) {
  const g = cfg(p), trappy = TRAPPY.test(p.genre), msg = [], D = p.drums;
  if (kind === 'dark') {
    const i = DARK.indexOf(p.scale);
    if (i >= 0 && i < DARK.length - 1) { p.scale = DARK[i + 1]; msg.push('escala ' + SCALE_NAMES[p.scale].toLowerCase()); if (!validProg(p.scale, p.prog.map(c => c.d))) rollProg(p); }
    else if ((p.mel.oct || 0) > -1) { p.mel.oct = (p.mel.oct || 0) - 1; msg.push('melodía una octava abajo'); }
    p.prog.forEach(c => { if (c.x === '9' || c.x === '11') c.x = '7'; });
    const dk = ['cuerdas_osc', 'coro', 'pad_osc', 'organo', 'piano_osc'].filter(x => INST[x] && x !== (p.chords.sound.id || ''));
    if (dk.length && (rnd() < .5 || !msg.length)) { p.chords.sound = { id: pick(dk) }; msg.push('acordes: ' + INST[p.chords.sound.id].n); }
    p.mel.notes = genMel(p, true);
  }
  if (kind === 'energy') {
    const hi = g.bpm[1] + 6;
    if (p.bpm < hi) { const nb = Math.min(hi, p.bpm + 4); msg.push('+' + (nb - p.bpm) + ' BPM'); p.bpm = nb; }
    const dens = g.drums.hat.map(parse).filter(s => cnt(s) > cnt(D.hat.steps) + 1);
    if (dens.length) { D.hat.steps = pick(dens); msg.push('hats más rápidos'); }
    else if (trappy) { D.hat.steps[14] = 4; D.hat.steps[15] = 3; msg.push('rolls en los hats'); }
    const k = D.kick.steps, fk = [3, 6, 11, 14].filter(i => !k[i] && !k[i - 1] && !k[i + 1]);
    if (fk.length) { k[pick(fk)] = 1; msg.push('un kick más'); }
    if (!cnt(D.perc.steps)) { const pc = g.drums.perc.map(parse).filter(s => cnt(s)); if (pc.length) { D.perc.steps = pick(pc); msg.push('percusión'); } }
    if (p.chords.style === 'pad') { const st = g.chordStyle.find(s => s !== 'pad'); if (st) { p.chords.style = st; msg.push('acordes con ritmo'); } }
    p.mix.master.punch = Math.min(1, p.mix.master.punch + .12);
    p.vary = true;
  }
  if (kind === 'simple') {
    D.hat.steps = D.hat.steps.map(v => v >= 3 ? 1 : v);
    if (cnt(D.hat.steps) > 10) D.hat.steps = parse('x-x-x-x-x-x-x-x-');
    const ph = D.perc.steps.map((v, i) => v ? i : -1).filter(i => i >= 0);
    D.perc.steps = D.perc.steps.map((v, i) => ph.length <= 2 ? 0 : ph.indexOf(i) % 2 ? 0 : v);
    D.open.steps = Array(16).fill(0);
    const k = D.kick.steps; if (cnt(k) > 4) { const keep = k.map((v, i) => v && (i % 4 === 0 || i === 7 || i === 10) ? v : 0); if (cnt(keep) >= 2) D.kick.steps = keep; }
    const th = p.mel.notes.filter(n => n.t % 4 === 0 || n.l >= 3); if (th.length >= 3) p.mel.notes = th;
    if (p.chords.style !== 'pad' && p.chords.style !== 'half' && !(CHORD_STYLES[p.chords.style] || {}).arp) p.chords.style = g.chordStyle.includes('half') ? 'half' : 'pad';
    p.vmap = {}; msg.push('sin rolls ni adornos', 'melodía con aire');
  }
  if (kind === 'dirty') {
    const s = sound('bass', p.bass.sound);
    p.bass.sound = { ...s, n: s.n.replace(/ \*$/, '') + ' *', p: { ...s.p, drive: Math.min(1, (s.p.drive || 0) + .3) }, mut: true };
    p.vinyl = Math.min(1, (p.vinyl || 0) + .3);
    p.mix.master.punch = Math.min(1, p.mix.master.punch + .15);
    msg.push('808 saturado', 'vinilo', 'más pegada');
    if (['piano', 'rhodes', 'rhodes_seda', 'keys_fm'].includes(p.chords.sound.id)) { p.chords.sound = { id: 'piano_lofi' }; msg.push('piano lo-fi'); }
  }
  if (p.vmap && kind !== 'simple') rollVarAll(p);
  return msg.join(', ');
}

// ── Línea de tiempo ──
export function songBars(p) { return p.song.reduce((a, s) => a + s.b, 0); }
// ── Directo: las secciones se lanzan en vivo y cambian al compás siguiente ──
export const LIVE = { cur: 'hook', start: 0, next: null, at: 0, prev: null, rec: null, recFrom: 0, cut: false };
export function liveReset(t = 'hook', bar = 0) { Object.assign(LIVE, { cur: t, start: bar, next: null, at: 0, prev: null, rec: null, cut: false, fxNow: false }); }
export function liveQueue(t, kNext) {
  if (t === LIVE.cur && !LIVE.next) return false;
  LIVE.next = t === LIVE.cur ? null : t; LIVE.at = kNext % 16 === 0 ? kNext / 16 : Math.floor(kNext / 16) + 1;
  LIVE.fxNow = kNext % 16 !== 0; // la subida empieza ya, con lo que quede de compás
  return true;
}
// desplaza el beat o compases: la progresión, la melodía y las variaciones empiezan en otro compás
export function rotateBars(p, o) {
  o = ((o % 4) + 4) % 4; if (!o) return;
  p.prog = [0, 1, 2, 3].map(i => p.prog[(i + o) % 4]);
  p.mel.notes = p.mel.notes.map(n => ({ ...n, t: (((n.t - o * 16) % 64) + 64) % 64 })).sort((a, b) => a.t - b.t);
  if (p.vmap) for (const l in p.vmap) { const m = p.vmap[l], nm = {}; for (const b in m) nm[(((+b - o) % 4) + 4) % 4] = m[b]; p.vmap[l] = nm; }
}
function liveSec(bar) {
  const L = LIVE;
  if (L.next && bar >= L.at) return { t: L.next, start: L.at, b: 1e9, i: -1, next: null, prev: { t: L.cur } };
  return { t: L.cur, start: Math.min(L.start, bar), b: L.next ? L.at - L.start : 1e9, i: -1, next: L.next ? { t: L.next } : null, prev: L.prev };
}
export function sectionAt(p, bar, mode) {
  if (mode === 'live') return liveSec(bar);
  if (mode !== 'song') return { t: 'hook', start: 0, b: 4, i: -1, next: null, prev: null };
  let acc = 0;
  for (let i = 0; i < p.song.length; i++) {
    const s = p.song[i];
    if (bar < acc + s.b) return { t: s.t, start: acc, b: s.b, i, next: p.song[i + 1] || null, prev: p.song[i - 1] || null };
    acc += s.b;
  }
  return null;
}
const trackOn = (sec, tr) => SECTION[sec.t].on.includes(tr);
// Parón: antes del estribillo (largo según p.arr.drop) y, con arreglo, un corte del 808 a mitad de estribillo
function cut(p, sec, bar, s, mode) {
  if (mode === 'live' && LIVE.cut) return true;
  if (mode === 'loop' || !p.fills) return false;
  if (bar === sec.start + sec.b - 1 && sec.next && sec.next.t === 'hook' && s >= 16 - (p.arr ? p.arr.drop : 2)) return true;
  return !!(p.arr && p.arr.stop && sec.t === 'hook' && sec.b >= 8 && bar - sec.start === 3 && s >= 12);
}
// ¿Suenan las variaciones en este compás? En el verso (con arreglo) solo cada 8 compases
const varOn = (p, sec, bar, mode) => !!(p.vary && p.vmap) && (mode === 'loop' || !p.arr || sec.t !== 'verso' || (bar - sec.start) % 8 === 7);
function vop(p, lane, bar, s) { const m = p.vmap[lane], ops = m && m[bar % 4]; if (ops) for (const o of ops) if (o[0] === s) return o; return null; }
function bAt(p, j, mode, sec) {
  const s = j % 16, bar = Math.floor(j / 16);
  if (!p.vary || !p.vmap || !p.vmap.bass) return p.bass.steps[s];
  sec = sec || sectionAt(p, bar, mode);
  if (!sec || !varOn(p, sec, bar, mode)) return p.bass.steps[s];
  const o = vop(p, 'bass', bar, s); return o ? o[1] : p.bass.steps[s];
}

// Devuelve los eventos del paso absoluto k
export function eventsAt(p, k, mode) {
  const bar = Math.floor(k / 16), s = k % 16, slot = bar % 4;
  if (mode === 'live' && s === 0) { // el planificador llega al compás: se aplica el cambio pedido y se graba
    if (LIVE.next && bar >= LIVE.at) { LIVE.prev = { t: LIVE.cur }; LIVE.cur = LIVE.next; LIVE.start = LIVE.at; LIVE.next = null; }
    if (LIVE.rec && bar >= LIVE.recFrom) LIVE.rec.push(LIVE.cur);
  }
  const sec = sectionAt(p, bar, mode), sm = mode !== 'loop';
  if (!sec) return [];
  const ev = [], lastBar = bar === sec.start + sec.b - 1, intoHook = sec.next && sec.next.t === 'hook';
  const vOn = varOn(p, sec, bar, mode), verseA = !!p.arr && sm && sec.t === 'verso';
  const loopFill = !sm && slot === 3 && p.fills && !vOn;
  if (bar === sec.start && s === 0) {
    ev.push({ tr: 'sec', sec: sec.t, bars: mode === 'live' ? 4 : sec.b });
    if (sm && sec.t === 'hook' && sec.prev && p.fills) ev.push({ tr: 'fx', kind: 'crash' }, { tr: 'fx', kind: 'impact' });
  }
  if (sm && p.fills && lastBar && intoHook && s === 0) ev.push({ tr: 'fx', kind: 'riser', bars: 1 }, { tr: 'fx', kind: 'revcrash' });
  if (mode === 'live' && LIVE.fxNow && lastBar) { LIVE.fxNow = false; if (intoHook && p.fills && s <= 12) ev.push({ tr: 'fx', kind: 'riser', bars: (16 - s) / 16 }, { tr: 'fx', kind: 'revcrash', bars: (16 - s) / 16 }); }
  if (sm && p.fills && bar === sec.start && s === 0 && sec.prev && sec.prev.t === 'hook' && (sec.t === 'puente' || sec.t === 'outro' || sec.t === 'verso')) ev.push({ tr: 'fx', kind: sec.t === 'verso' ? 'crash' : 'down' });
  const drop = cut(p, sec, bar, s, mode);

  for (const lane of LANES) {
    if (!trackOn(sec, lane)) continue;
    if (verseA && lane === 'perc' && bar - sec.start < Math.min(sec.b, 16) / 2) continue; // la percusión entra a mitad del verso
    let v = p.drums[lane].steps[s], pr = 0, po = 0;
    const o = vOn && vop(p, lane, bar, s); if (o) { v = o[1]; pr = o[2] || 0; po = o[3] || 0; }
    if (verseA && v >= 3) { v = 1; pr = po = 0; } // verso sin rolls: deja sitio a la voz
    if (drop && lane !== 'hat') v = 0;
    if (lastBar && sm && p.fills && sec.next) {
      if (lane === 'hat' && s >= 12 && intoHook) { v = s === 15 ? 5 : s >= 14 ? 4 : v || 1; pr = po = 0; }
      if (lane === 'snare' && intoHook && s >= 12 && s < 14 && !v) v = 2;
    }
    if (loopFill && lane === 'hat' && s === 14 && TRAPPY.test(p.genre) && v === 1) v = 4;
    if (v) ev.push(pr || po ? { tr: lane, v, pr, po } : { tr: lane, v });
  }
  if (trackOn(sec, 'bass') && !drop) {
    const n = bAt(p, k, mode, sec);
    if (n && !n.s) ev.push(bassEvent(p, k, mode));
    else if (n && n.s) { // nota con glide sin nota anterior sonando: se dispara normal
      const prevK = findPrevBass(p, k, mode); if (prevK < 0) ev.push(bassEvent(p, k, mode));
    }
  }
  if (trackOn(sec, 'chords')) chordEvents(p, slot, s, ev);
  if (trackOn(sec, 'mel')) {
    const pos = slot * 16 + s, grp = Math.floor((bar - sec.start) / 4);
    // con arreglo, el verso va a medias: un bloque de 4 compases con la melodía en lo esencial, el siguiente sin ella
    if (!(verseA && grp % 2)) for (const n of p.mel.notes) if (n.t === pos && (!verseA || n.t % 4 === 0 || n.l >= 3)) ev.push({ tr: 'mel', midi: melMidi(p, n.r), len: n.l, v: n.v * (sec.t === 'verso' ? .82 : 1) });
  }
  return ev;
}
function bassOnAt(p, k, mode) {
  const bar = Math.floor(k / 16), sec = sectionAt(p, bar, mode);
  return !!sec && trackOn(sec, 'bass') && !(p.arr && cut(p, sec, bar, k % 16, mode));
}
function findPrevBass(p, k, mode) {
  for (let j = k - 1; j >= Math.max(0, k - 16); j--) { if (!bassOnAt(p, j, mode)) return -1; if (bAt(p, j, mode)) return j; }
  return -1;
}
function bassEvent(p, k, mode) {
  const slot = Math.floor(k / 16) % 4, n = bAt(p, k, mode);
  const e = { tr: 'bass', midi: bassMidi(p, slot, n.r), glides: [], len: 16 };
  const end = mode === 'song' ? songBars(p) * 16 : Infinity;
  for (let j = k + 1; j < k + 33; j++) {
    if (j >= end || !bassOnAt(p, j, mode)) { e.len = j - k; break; }
    const m = bAt(p, j, mode);
    if (m) {
      if (m.s) e.glides.push({ dt: j - k, midi: bassMidi(p, Math.floor(j / 16) % 4, m.r) });
      else { e.len = j - k; break; }
    }
  }
  return e;
}
const spread = (i, n) => n > 1 ? (i / (n - 1) * 2 - 1) * .34 : 0;
function chordEvents(p, slot, s, ev) {
  const st = CHORD_STYLES[p.chords.style] || CHORD_STYLES.pad;
  const vc = voicings(p)[slot], oct = 12 * (p.chords.oct || 0);
  const notes = vc.notes.map(n => n + oct + 12 * ((sound('chords', p.chords.sound).p.oct) || 0));
  if (st.arp) {
    if (s % st.arp) return;
    const seq = notes.concat(notes.slice(1, -1).reverse()), i = (s / st.arp) % seq.length;
    ev.push({ tr: 'chords', midi: seq[i], len: st.arp, v: s % 4 === 0 ? .85 : .7, pan: (i % 2 ? .22 : -.22) });
    return;
  }
  if (st.strum) {
    st.strum.forEach(([t, l, v], h) => { if (t === s) notes.forEach((m, i) => ev.push({ tr: 'chords', midi: m, len: l, v: v * (1 - i * .04), off: (h % 2 ? notes.length - 1 - i : i) * .011, pan: spread(i, notes.length) })); });
    return;
  }
  for (const [t, l, v] of st.ev) if (t === s) notes.forEach((m, i) => ev.push({ tr: 'chords', midi: m, len: l, v, pan: spread(i, notes.length) }));
}
