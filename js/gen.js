// LATIDO · gen.js — teoría musical, generación de ideas y línea de tiempo (eventos por paso)
import { G, CHORD_STYLES, SONGS, SECTION } from './genres.js';
import { DRUMS, BASS, INST, LANES, userSound } from './sounds.js';

export const SCALES = { minor: [0, 2, 3, 5, 7, 8, 10], harmonicMinor: [0, 2, 3, 5, 7, 8, 11], phrygian: [0, 1, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], major: [0, 2, 4, 5, 7, 9, 11] };
export const SCALE_NAMES = { minor: 'Menor', harmonicMinor: 'Menor armónica', phrygian: 'Frigia', dorian: 'Dórica', major: 'Mayor' };
export const NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const TRACKS = ['kick', 'snare', 'hat', 'open', 'perc', 'bass', 'chords', 'mel'];
export const BASS_ROWS = ['Raíz', '3ª', '5ª', '7ª', 'Oct'];
export const EXT_NAMES = { t: 'Tríada', '7': 'Séptima', '9': 'Novena', s: 'Sus' };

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

export function semis(scale, deg) { const sc = SCALES[scale], o = Math.floor(deg / 7), i = ((deg % 7) + 7) % 7; return o * 12 + sc[i]; }

// ── Acordes ──
export function chordInfo(p, slot) {
  const { d, x } = p.prog[slot], s = p.scale, r = semis(s, d);
  const third = semis(s, d + 2) - r, fifth = semis(s, d + 4) - r, sev = semis(s, d + 6) - r;
  let iv = [0, third, fifth];
  if (x === '7' || x === '9') iv.push(sev);
  if (x === '9') { iv.push(semis(s, d + 8) - r); iv.splice(2, 1); }
  if (x === 's') iv = [0, third === 3 ? 2 : 5, fifth];
  const rootPc = (p.root + r) % 12;
  let q = fifth === 6 ? 'dim' : fifth === 8 ? 'aug' : third === 3 ? 'm' : '';
  let name = NOTES[rootPc];
  if (x === 's') name += third === 3 ? 'sus2' : 'sus4';
  else if (x === '7') name += q === 'm' ? 'm7' : q === 'dim' ? 'm7b5' : sev === 11 ? 'maj7' : '7';
  else if (x === '9') name += q === 'm' ? 'm9' : q === 'dim' ? 'm7b5' : sev === 11 ? 'maj9' : '9';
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
const CODE = { '-': 0, x: 1, o: 2, '2': 3, '3': 4, '4': 5 };
export const parse = s => [...s].map(c => CODE[c] || 0);
export const STEP_LABEL = ['', 'Normal', 'Suave', 'Roll ×2', 'Roll ×3', 'Roll ×4'];

export function rollProg(p) {
  const g = G[p.genre];
  let bank = g.prog.filter(pr => validProg(p.scale, pr));
  if (!bank.length) bank = [[0, 5, 3, 4], [0, 3, 4, 0], [0, 0, 3, 3]].filter(pr => validProg(p.scale, pr));
  if (!bank.length) bank = [[0, 0, 0, 0]];
  const cur = p.prog && p.prog.map(c => c.d).join();
  let pr = pickFront(bank); if (bank.length > 1 && pr.join() === cur) pr = pick(bank.filter(b => b.join() !== cur));
  const x = pick(g.ext);
  p.prog = pr.map(d => ({ d, x }));
}

export function rollDrum(p, lane, keepSound) {
  const g = G[p.genre];
  if (!keepSound || !p.drums[lane]) p.drums[lane] = { sound: { id: poolPick(lane, p.genre) || pickFront(g.kit[lane]) }, steps: [] };
  let st = parse(pickFront(g.drums[lane]));
  const prev = p.drums[lane].steps.join();
  if (prev && st.join() === prev && g.drums[lane].length > 1) st = parse(pick(g.drums[lane].filter(s => parse(s).join() !== prev)));
  if (lane === 'hat' && /trap|drill|urbano/.test(p.genre) && rnd() < .45) { const pos = pick([11, 13, 14, 15]); st[pos] = pick([3, 4, 4, 5]); }
  if (lane === 'kick' && rnd() < .25) { const free = [6, 11, 14, 3].filter(i => !st[i] && !st[i - 1] && !st[i + 1]); if (free.length) st[pick(free)] = 1; }
  if (lane === 'snare' && rnd() < .2 && !/reggaeton/.test(p.genre)) { const pos = pick([7, 13, 15]); if (!st[pos]) st[pos] = 2; }
  p.drums[lane].steps = st;
}

export function rollBass(p, keepSound) {
  const g = G[p.genre];
  if (!keepSound || !p.bass) p.bass = { sound: { id: poolPick('bass', p.genre) || pickFront(g.bass) }, steps: [] };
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
  p.bass.steps = steps;
}

export function rollChords(p, keepSound) {
  const g = G[p.genre];
  if (!keepSound || !p.chords) p.chords = { sound: { id: pickFront(g.chordInst) }, style: pickFront(g.chordStyle), oct: 0 };
  else p.chords.style = pick(g.chordStyle);
}

// ── Melodía: genera candidatos y se queda con el que mejor puntúa ──
function rhythmBar(M) {
  const res = []; let s = 0;
  const w = i => M.dens * (M.syn.includes(i) ? 1.7 : i % 4 === 0 ? 1 : i % 2 === 0 ? .7 : .3);
  for (let i = 0; i < 16; i++) if (rnd() < w(i)) res.push(i);
  if (res.length < 2) res.push(...[0, 8].filter(x => !res.includes(x)));
  res.sort((a, b) => a - b);
  return res.map((t, k) => { const gap = (res[k + 1] ?? 16) - t; return [t, Math.max(1, Math.min(gap, pick(M.lens)))]; });
}
function chordSet(p, b) { const { d, x } = p.prog[b]; const s = [d, d + 2, d + 4]; if (x === '7' || x === '9') s.push(d + 6); return new Set(s.map(v => ((v % 7) + 7) % 7)); }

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
  return s + rnd() * .3;
}
export function genMel(p, keepRhythm) {
  const g = G[p.genre], M = g.mel;
  let best = null, bs = -1e9;
  for (let c = 0; c < 28; c++) {
    let rhythm;
    if (keepRhythm && p.mel.notes.length) { rhythm = [[], [], [], []]; p.mel.notes.forEach(n => rhythm[Math.floor(n.t / 16)].push([n.t % 16, n.l])); }
    else { const A = rhythmBar(M), B = rhythmBar(M), C = rhythmBar(M); rhythm = pick([[A, B, A, C], [A, A, A, B], [A, B, A, B], [A, A, B, C]]); }
    let notes = pitchWalk(p, rhythm);
    // la repetición de la frase (compás 3 = compás 1) hace que se pegue
    if (!keepRhythm && rhythm[2] === rhythm[0] && rnd() < .7) {
      const first = notes.filter(n => n.t < 16), cs = chordSet(p, 2);
      notes = notes.filter(n => n.t < 32 || n.t >= 48).concat(first.map(n => {
        let r = n.r; if (n.t % 4 === 0 && !cs.has(r % 7)) r += cs.has((r + 1) % 7) ? 1 : -1;
        return { ...n, t: n.t + 32, r };
      })).sort((a, b) => a.t - b.t);
    }
    const sc = scoreMel(p, notes);
    if (sc > bs) { bs = sc; best = notes; }
  }
  return best;
}
export function rollMel(p, keepSound, keepRhythm) {
  const g = G[p.genre];
  if (!keepSound || !p.mel) p.mel = { sound: { id: pickFront(g.melInst.filter(i => !p.chords || i !== p.chords.sound.id)) }, notes: [], oct: 0 };
  p.mel.notes = genMel(p, keepRhythm);
}

export function newProject(gid) {
  const g = G[gid];
  const p = {
    v: 1, id: uid(), name: beatName(), genre: g.id, created: Date.now(), updated: Date.now(),
    bpm: g.def + Math.round((rnd() - .5) * 4), swing: g.swing, root: Math.floor(rnd() * 12), scale: pickW(g.scales),
    fills: true, vinyl: g.vinyl || 0, drums: {}, mix: {}, song: SONGS.completa.s.map(([t, b]) => ({ t, b })),
  };
  rollProg(p);
  LANES.forEach(l => rollDrum(p, l));
  rollBass(p); rollChords(p); rollMel(p);
  TRACKS.forEach(t => { p.mix[t] = { v: g.mix[t], m: false, s: false, rev: g.send[t] || 0 }; });
  p.mix.master = { space: .5, punch: .5 };
  return p;
}

// Re-genera todo manteniendo el género y los sonidos elegidos
export function rollAll(p) {
  const g = G[p.genre];
  p.root = Math.floor(rnd() * 12); p.scale = pickW(g.scales); p.name = beatName();
  rollProg(p); LANES.forEach(l => rollDrum(p, l, true)); rollBass(p, true); rollChords(p, true); rollMel(p, true);
}

// ── Línea de tiempo ──
export function songBars(p) { return p.song.reduce((a, s) => a + s.b, 0); }
export function sectionAt(p, bar, mode) {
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

// Devuelve los eventos del paso absoluto k
export function eventsAt(p, k, mode) {
  const bar = Math.floor(k / 16), s = k % 16, slot = bar % 4, sec = sectionAt(p, bar, mode);
  if (!sec) return [];
  const ev = [], lastBar = bar === sec.start + sec.b - 1, intoHook = sec.next && sec.next.t === 'hook';
  const loopFill = mode !== 'song' && slot === 3 && p.fills;
  if (bar === sec.start && s === 0) {
    ev.push({ tr: 'sec', sec: sec.t, bars: sec.b });
    if (mode === 'song' && sec.t === 'hook' && sec.prev && p.fills) ev.push({ tr: 'fx', kind: 'crash' }, { tr: 'fx', kind: 'impact' });
  }
  if (mode === 'song' && p.fills && lastBar && intoHook && s === 0) ev.push({ tr: 'fx', kind: 'riser', bars: 1 }, { tr: 'fx', kind: 'revcrash' });
  if (mode === 'song' && p.fills && bar === sec.start && s === 0 && sec.prev && sec.prev.t === 'hook' && (sec.t === 'puente' || sec.t === 'outro' || sec.t === 'verso')) ev.push({ tr: 'fx', kind: sec.t === 'verso' ? 'crash' : 'down' });
  const drop = mode === 'song' && p.fills && lastBar && intoHook && s >= 14;

  for (const lane of LANES) {
    if (!trackOn(sec, lane)) continue;
    let v = p.drums[lane].steps[s];
    if (drop && lane !== 'hat') v = 0;
    if (lastBar && mode === 'song' && p.fills && sec.next) {
      if (lane === 'hat' && s >= 12 && intoHook) v = s === 15 ? 5 : s >= 14 ? 4 : v || 1;
      if (lane === 'snare' && intoHook && s >= 12 && s < 14 && !v) v = 2;
    }
    if (loopFill && lane === 'hat' && s === 14 && /trap|drill|urbano/.test(p.genre) && v === 1) v = 4;
    if (v) ev.push({ tr: lane, v });
  }
  if (trackOn(sec, 'bass') && !drop) {
    const n = p.bass.steps[s];
    if (n && !n.s) ev.push(bassEvent(p, k, mode));
    else if (n && n.s) { // nota con glide sin nota anterior sonando: se dispara normal
      const prevK = findPrevBass(p, k, mode); if (prevK < 0) ev.push(bassEvent(p, k, mode));
    }
  }
  if (trackOn(sec, 'chords')) chordEvents(p, slot, s, ev);
  if (trackOn(sec, 'mel')) {
    const pos = slot * 16 + s;
    for (const n of p.mel.notes) if (n.t === pos) ev.push({ tr: 'mel', midi: melMidi(p, n.r), len: n.l, v: n.v * (sec.t === 'verso' ? .82 : 1) });
  }
  return ev;
}
function bassOnAt(p, k, mode) { const sec = sectionAt(p, Math.floor(k / 16), mode); return sec && trackOn(sec, 'bass'); }
function findPrevBass(p, k, mode) {
  for (let j = k - 1; j >= Math.max(0, k - 16); j--) { if (!bassOnAt(p, j, mode)) return -1; if (p.bass.steps[j % 16]) return j; }
  return -1;
}
function bassEvent(p, k, mode) {
  const slot = Math.floor(k / 16) % 4, n = p.bass.steps[k % 16];
  const e = { tr: 'bass', midi: bassMidi(p, slot, n.r), glides: [], len: 16 };
  const end = mode === 'song' ? songBars(p) * 16 : Infinity;
  for (let j = k + 1; j < k + 33; j++) {
    if (j >= end || !bassOnAt(p, j, mode)) { e.len = j - k; break; }
    const m = p.bass.steps[j % 16];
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
