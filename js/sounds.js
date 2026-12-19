// LATIDO · sounds.js — librería de sonidos (presets) y mutación de timbres

// ── Batería (render offline con dsp.js) ──
export const DRUMS = {
  kick: {
    k_trap: { n: 'Kick Trap', fn: 'kick', p: { f0: 210, f1: 50, pd: .038, dec: .12, hold: .03, click: .75, drive: 2.6, tone: 7500, harm: .15 } },
    k_perreo: { n: 'Kick Perreo', fn: 'kick', p: { f0: 250, f1: 57, pd: .028, dec: .1, hold: .02, click: .9, drive: 3.2, tone: 9000, harm: .25 } },
    k_polvo: { n: 'Kick Polvo', fn: 'kick', p: { f0: 140, f1: 54, pd: .032, dec: .14, hold: .03, click: .45, drive: 3.6, tone: 3400, lofi: .5, harm: .2 } },
    k_seda: { n: 'Kick Seda', fn: 'kick', p: { f0: 160, f1: 48, pd: .05, dec: .24, hold: .02, click: .3, drive: 1.6, tone: 4200 } },
    k_seco: { n: 'Kick Seco', fn: 'kick', p: { f0: 280, f1: 55, pd: .022, dec: .12, hold: .015, click: 1, drive: 2.8, tone: 10000 } },
    k_detroit: { n: 'Kick Detroit', fn: 'kick', p: { f0: 230, f1: 60, pd: .03, dec: .1, hold: .02, click: .8, drive: 4, tone: 8000, harm: .3 } },
    k_hondo: { n: 'Kick Hondo', fn: 'kick', p: { f0: 180, f1: 44, pd: .06, dec: .34, hold: .04, click: .5, drive: 2, tone: 6000 } },
  },
  snare: {
    s_claptrap: { n: 'Clap Trap', fn: 'clap', p: { sp: .0095, cd: .16, bf: 1150, bq: 1.1, drive: 1.8, room: .35, body: .4 } },
    s_cajatrap: { n: 'Caja Trap', fn: 'snare', p: { ft: 195, td: .07, tg: .55, nh: 1400, nd: .15, ng: 1, crisp: 5, drive: 2, room: .3 } },
    s_dembow: { n: 'Caja Dembow', fn: 'snare', p: { ft: 240, td: .045, tg: .4, nh: 2200, nd: .085, ng: 1, crisp: 6, nf: 6000, drive: 2.4, room: .18 } },
    s_polvo: { n: 'Caja Polvo', fn: 'snare', p: { ft: 180, td: .09, tg: .7, nh: 900, nd: .17, ng: .9, crisp: 3, drive: 3, room: .45, tone: 7000, lofi: .5 } },
    s_nube: { n: 'Clap Nube', fn: 'clap', p: { sp: .011, cd: .22, bf: 1300, bq: .9, drive: 1.3, room: .6, size: 1.6 } },
    s_snap: { n: 'Snap', fn: 'snap', p: { bf: 2600, dec: .03, room: .4 } },
    s_drill: { n: 'Caja Drill', fn: 'snare', p: { ft: 220, td: .05, tg: .45, nh: 1800, nd: .11, ng: 1, crisp: 6, drive: 2.6, room: .25 } },
    s_detroit: { n: 'Clap Detroit', fn: 'clap', p: { sp: .008, cd: .12, bf: 1500, bq: 1.3, drive: 2.8, room: .2, body: .6 } },
    s_rim: { n: 'Rim', fn: 'rim', p: { f: 1750, dec: .018, drive: 1.6 } },
  },
  hat: {
    h_trap: { n: 'Hat Trap', fn: 'hat', p: { base: 420, noise: .45, bf: 10500, hp: 7500, dec: .032, drive: 1.3 } },
    h_cristal: { n: 'Hat Cristal', fn: 'hat', p: { base: 520, noise: .6, bf: 12000, hp: 9000, dec: .025 } },
    h_polvo: { n: 'Hat Polvo', fn: 'hat', p: { base: 360, noise: .5, bf: 8500, hp: 6000, dec: .04, lofi: .5 } },
    h_seda: { n: 'Hat Seda', fn: 'hat', p: { base: 400, noise: .7, bf: 9000, hp: 7000, dec: .045, drive: 1 } },
    h_shaker: { n: 'Shaker', fn: 'shaker', p: { bf: 7200, dec: .05, att: .01 } },
  },
  open: {
    o_trap: { n: 'Open Trap', fn: 'hat', p: { base: 420, noise: .45, bf: 10000, hp: 7000, dec: .3 } },
    o_seda: { n: 'Open Seda', fn: 'hat', p: { base: 380, noise: .65, bf: 9000, hp: 6500, dec: .38 } },
    o_polvo: { n: 'Open Polvo', fn: 'hat', p: { base: 360, noise: .5, bf: 8500, hp: 6000, dec: .28, lofi: .5 } },
    o_corto: { n: 'Open Corto', fn: 'hat', p: { base: 460, noise: .55, bf: 11000, hp: 7800, dec: .16 } },
  },
  perc: {
    p_timbal: { n: 'Timbal', fn: 'metal', p: { f: 390, parts: [[1, 1, 1, 's'], [1.59, .6, .7, 's'], [2.51, .35, .5, 's'], [3.7, .2, .3, 's']], dec: .12, click: .7, clickF: 3500 } },
    p_bongo: { n: 'Bongo', fn: 'drum', p: { f: 390, dec: .07, bend: .2, slap: .5, slapF: 2200 } },
    p_conga: { n: 'Conga', fn: 'drum', p: { f: 210, dec: .12, bend: .15, slap: .4 } },
    p_rim: { n: 'Rim', fn: 'rim', p: { f: 1750, dec: .018 } },
    p_cencerro: { n: 'Cencerro', fn: 'metal', p: { f: 560, parts: [[1, 1, 1, 'sq'], [1.45, 1, 1, 'sq']], dec: .06, bf: 2600, bq: 1.4, click: .2 } },
    p_shaker: { n: 'Shaker', fn: 'shaker', p: { bf: 7200, dec: .05, att: .01 } },
    p_snap: { n: 'Snap', fn: 'snap', p: { bf: 2600, dec: .03, room: .4 } },
    p_tom: { n: 'Tom', fn: 'drum', p: { f: 105, dec: .2, bend: .35, slap: .2 } },
    p_metal: { n: 'Perc Metal', fn: 'metal', p: { f: 820, parts: [[1, 1, 1, 's'], [2.76, .5, .4, 's'], [5.4, .25, .2, 's']], dec: .05, click: .3 } },
  },
};


// ── Batería grabada (v3): samples CC0 procesados + capas sintéticas, con round robin ──
// smp: id en snd.js · fb: sonido sintético de reserva mientras carga · alt: sample para los golpes «suaves» (percusión de dos tonos)
const SP = () => ({ pitch: 0, decay: 1, tone: 0, drive: 0 });
const NEW = {
  kick: [['k2_trap', 'Kick 808', 'k/trap', 'k_trap'], ['k2_golpe', 'Kick Golpe', 'k/golpe', 'k_seco'], ['k2_perreo', 'Kick Perreo', 'k/perreo', 'k_perreo'], ['k2_hondo', 'Kick Hondo', 'k/hondo', 'k_hondo'], ['k2_seda', 'Kick Seda', 'k/seda', 'k_seda'], ['k2_detroit', 'Kick Detroit', 'k/detroit', 'k_detroit'], ['k2_drill', 'Kick Drill', 'k/drill', 'k_seco'], ['k2_bombo', 'Bombo Real', 'k/bombo', 'k_polvo'], ['k2_polvo', 'Bombo Polvo', 'k/polvo', 'k_polvo']],
  snare: [['s2_palmas', 'Palmas', 's/palmas', 's_claptrap'], ['s2_trap', 'Caja Trap', 's/trap', 's_cajatrap'], ['s2_dembow', 'Caja Dembow', 's/dembow', 's_dembow'], ['s2_drill', 'Caja Drill', 's/drill', 's_drill'], ['s2_nube', 'Palmas Nube', 's/nube', 's_nube'], ['s2_seco', 'Clap Seco', 's/seco', 's_claptrap'], ['s2_detroit', 'Clap Detroit', 's/detroit', 's_detroit'], ['s2_boombap', 'Caja Boom Bap', 's/boombap', 's_polvo'], ['s2_polvo', 'Caja Polvo', 's/polvo', 's_polvo'], ['s2_seda', 'Caja Seda', 's/seda', 's_cajatrap'], ['s2_rim', 'Rim', 's/rim', 's_rim'], ['s2_snap', 'Snap', 's/snap', 's_snap']],
  hat: [['h2_trap', 'Hat Trap', 'h/trap', 'h_trap'], ['h2_cristal', 'Hat Cristal', 'h/cristal', 'h_cristal'], ['h2_808', 'Hat 808', 'h/808', 'h_trap'], ['h2_seda', 'Hat Seda', 'h/seda', 'h_seda'], ['h2_polvo', 'Hat Polvo', 'h/polvo', 'h_polvo'], ['h2_boom', 'Hat Boom Bap', 'h/boom', 'h_polvo'], ['h2_shaker', 'Shaker', 'h/shaker', 'h_shaker']],
  open: [['o2_trap', 'Open Trap', 'o/trap', 'o_trap'], ['o2_corto', 'Open Corto', 'o/corto', 'o_corto'], ['o2_seda', 'Open Seda', 'o/seda', 'o_seda'], ['o2_polvo', 'Open Polvo', 'o/polvo', 'o_polvo'], ['o2_808', 'Open 808', 'o/808', 'o_trap']],
  perc: [['p2_conga', 'Congas', 'p/conga', 'p_conga', 'p/tumba'], ['p2_bongo', 'Bongós', 'p/bongo', 'p_bongo', 'p/bongol'], ['p2_timbal', 'Timbales', 'p/timbal', 'p_timbal', 'p/timbalb'], ['p2_guiro', 'Güiro', 'p/guiro', 'p_shaker'], ['p2_claves', 'Claves', 'p/claves', 'p_rim'], ['p2_cencerro', 'Cencerro', 'p/cencerro', 'p_cencerro'], ['p2_agogo', 'Agogó', 'p/agogo', 'p_cencerro', 'p/agogol'], ['p2_shaker', 'Shaker', 'p/shaker', 'p_shaker'], ['p2_pandereta', 'Pandereta', 'p/pandereta', 'p_shaker'], ['p2_rim', 'Rim', 'p/rim', 'p_rim'], ['p2_bloque', 'Bloque', 'p/bloque', 'p_rim'], ['p2_cajon', 'Cajón', 'p/cajon', 'p_tom'], ['p2_tumba', 'Tumba', 'p/tumba', 'p_conga'], ['p2_snap', 'Snap', 's/snap', 'p_snap']],
};
for (const lane in NEW) {
  for (const id in DRUMS[lane]) DRUMS[lane][id].old = true;
  for (const [id, n, smp, fb, alt] of NEW[lane]) DRUMS[lane][id] = { n, smp, fb, alt, p: SP() };
}

export const FX = {
  crash: { fn: 'crash', p: { base: 330, dec: 1.3 } },
  impact: { fn: 'impact', p: {} },
};

// ── 808 / bajo (síntesis en tiempo real) ──
export const BASS = {
  b_limpio: { n: '808 Limpio', p: { wave: 'sine', drive: .12, tone: 900, punch: 7, pt: .04, decay: 2.2, glide: .08 } },
  b_sucio: { n: '808 Sucio', p: { wave: 'sine', drive: .55, tone: 1800, punch: 10, pt: .035, decay: 2.4, glide: .07 } },
  b_quemado: { n: '808 Quemado', p: { wave: 'sine', drive: .92, tone: 2800, punch: 12, pt: .03, decay: 2.6, glide: .06 } },
  b_drill: { n: '808 Drill', p: { wave: 'sine', drive: .45, tone: 1600, punch: 9, pt: .035, decay: 3, glide: .11 } },
  b_bounce: { n: '808 Bounce', p: { wave: 'sine', drive: .4, tone: 1500, punch: 14, pt: .025, decay: .38, glide: .04 } },
  b_sub: { n: 'Sub', p: { wave: 'sine', drive: 0, tone: 380, punch: 3, pt: .05, decay: 3, glide: .1 } },
  b_reese: { n: 'Reese', p: { wave: 'reese', drive: .3, tone: 700, punch: 0, pt: .03, decay: 3, glide: .09 } },
};
for (const id in BASS) BASS[id].old = true;
// 808 v3: renderizados offline con saturación sobremuestreada; se afinan a cada nota (playbackRate)
const B8 = [['b2_sucio', '808 Sucio', 'b/sucio', 2.4], ['b2_limpio', '808 Limpio', 'b/limpio', 2.3], ['b2_quemado', '808 Quemado', 'b/quemado', 2.6], ['b2_drill', '808 Drill', 'b/drill', 3.2], ['b2_bounce', '808 Bounce', 'b/bounce', .45],
  ['b2_knock', '808 Knock', 'b/knock', 2.2], ['b2_rage', '808 Rage', 'b/rage', 2.8], ['b2_cinta', '808 Cinta', 'b/cinta', 2.2], ['b2_grave', '808 Grave', 'b/grave', 3.5], ['b2_sub', 'Sub', 'b/sub', 3], ['b2_reese', 'Reese', 'b/reese', 3.2]];
for (const [id, n, smp, decay] of B8) BASS[id] = { n, smp, fb: 'b_sucio', p: { kind: 'smp', drive: 0, tone: 20000, decay, glide: .07 } };

// ── Instrumentos melódicos ──
// kind: sample (piano/rhodes reales), ks (guitarra física), synth (Web Audio)
export const INST = {
  piano: { n: 'Piano de cola', p: { kind: 'sample', set: 'piano', tone: 9000, rel: .35, gain: 1 } },
  piano_osc: { n: 'Piano Oscuro', p: { kind: 'sample', set: 'piano', tone: 1900, rel: .5, gain: 1.25, oct: -1 } },
  piano_lofi: { n: 'Piano Lo-fi', p: { kind: 'sample', set: 'piano', tone: 3200, rel: .3, gain: 1.15, wow: .5 } },
  rhodes: { n: 'Rhodes', p: { kind: 'sample', set: 'rhodes', tone: 5200, rel: .3, gain: 1.1, trem: .25, tremR: 4.2 } },
  rhodes_seda: { n: 'Rhodes Seda', p: { kind: 'sample', set: 'rhodes', tone: 2400, rel: .45, gain: 1.3, trem: .4, tremR: 3.2 } },
  nylon: { n: 'Guitarra Nylon', p: { kind: 'ks', damp: .5, bright: .45, pos: .14, body: .75, decay: 1, tone: 6000, gain: 1 } },
  acero: { n: 'Guitarra Acero', p: { kind: 'ks', damp: .3, bright: .8, pos: .1, body: .45, decay: 1.2, tone: 9500, gain: .9 } },
  pluck: { n: 'Pluck', p: { kind: 'synth', osc: [{ w: 'sawtooth', det: -8, g: .5 }, { w: 'sawtooth', det: 8, g: .5 }, { w: 'square', oct: -1, g: .35 }], flt: { t: 'lowpass', f: 450, q: 5, env: 5200, d: .17, s: 0 }, amp: { a: .002, d: .4, s: 0, r: .15 }, width: .6, gain: .55 } },
  pluck_vidrio: { n: 'Pluck Vidrio', p: { kind: 'synth', osc: [{ w: 'triangle', g: .7 }, { w: 'sawtooth', det: 12, oct: 1, g: .25 }], flt: { t: 'lowpass', f: 900, q: 8, env: 7000, d: .09, s: 0 }, amp: { a: .001, d: .3, s: 0, r: .12 }, width: .4, gain: .6 } },
  campana: { n: 'Campana', p: { kind: 'synth', fm: { ratio: 3.5, index: 3.2, decay: 1.1 }, amp: { a: .001, d: 2.4, s: 0, r: .8 }, gain: .5 } },
  celesta: { n: 'Celesta', p: { kind: 'synth', fm: { ratio: 4, index: 1.6, decay: .5 }, amp: { a: .001, d: 1.6, s: 0, r: .5 }, gain: .5, oct: 1 } },
  marimba: { n: 'Marimba', p: { kind: 'synth', fm: { ratio: 4, index: 2.4, decay: .08 }, amp: { a: .001, d: .45, s: 0, r: .2 }, gain: .6 } },
  pad: { n: 'Pad Nube', p: { kind: 'synth', osc: [{ w: 'sawtooth', g: 1 }], uni: 5, spread: 16, flt: { t: 'lowpass', f: 1400, q: .7, env: 700, a: .6, d: 1.2, s: .5 }, amp: { a: .45, d: 1, s: .85, r: 1.1 }, width: 1, gain: .32 } },
  pad_osc: { n: 'Pad Oscuro', p: { kind: 'synth', osc: [{ w: 'sawtooth', g: 1 }, { w: 'triangle', oct: -1, g: .5 }], uni: 4, spread: 11, flt: { t: 'lowpass', f: 620, q: 1.2, env: 300, a: .8, d: 1.5, s: .4 }, amp: { a: .6, d: 1, s: .9, r: 1.3 }, width: 1, gain: .4 } },
  coro: { n: 'Coro', p: { kind: 'synth', osc: [{ w: 'sawtooth', g: 1 }], uni: 3, spread: 9, formant: [[730, 9, 1], [1090, 10, .55], [2440, 12, .3]], amp: { a: .35, d: .6, s: .9, r: .9 }, vib: { r: 5, d: 14, dl: .35 }, width: .9, gain: .9 } },
  cuerdas: { n: 'Cuerdas', p: { kind: 'synth', osc: [{ w: 'sawtooth', g: 1 }], uni: 4, spread: 12, flt: { t: 'lowpass', f: 2400, q: .5, env: 400, a: .3, d: .5, s: .8 }, amp: { a: .22, d: .3, s: .9, r: .6 }, vib: { r: 5.4, d: 10, dl: .3 }, width: .9, gain: .3 } },
  flauta: { n: 'Flauta', p: { kind: 'synth', osc: [{ w: 'sine', g: 1 }, { w: 'triangle', oct: 1, g: .08 }], noise: { g: .09, f: 2200, q: 1.2 }, amp: { a: .07, d: .2, s: .85, r: .14 }, vib: { r: 5.2, d: 16, dl: .22 }, gain: .55 } },
  lead: { n: 'Lead', p: { kind: 'synth', osc: [{ w: 'square', g: .6 }, { w: 'sawtooth', det: 7, g: .5 }], flt: { t: 'lowpass', f: 1800, q: 2, env: 1600, d: .25, s: .4 }, amp: { a: .004, d: .2, s: .75, r: .12 }, vib: { r: 5.5, d: 9, dl: .3 }, gain: .32 } },
  sierra: { n: 'Sierra Sucia', p: { kind: 'synth', osc: [{ w: 'sawtooth', det: -10, g: .6 }, { w: 'sawtooth', det: 10, g: .6 }], flt: { t: 'lowpass', f: 1300, q: 3, env: 2600, d: .3, s: .3 }, amp: { a: .003, d: .3, s: .6, r: .15 }, drive: .6, width: .7, gain: .28 } },
};

// ── Instrumentos reales multimuestra (assets/snd/i/*): VSCO 2 CE, VCSL, Karoryfer, Martin HD28 · todos CC0 ──
// kind 'ms': zonas afinadas al cent; fb = sonido clásico que suena mientras se descarga
for (const id of ['cuerdas', 'flauta', 'marimba', 'acero', 'campana', 'celesta']) INST[id].old = true;
for (const id of ['piano', 'piano_osc', 'piano_lofi']) INST[id].p.soft = 'i/piano_p'; // capa suave para la dinámica
const MS = (n, set, fb, p) => ({ n, fb, p: { kind: 'ms', set, tone: 16000, rel: .3, gain: 1, ...p } });
Object.assign(INST, {
  cuerdas2: MS('Cuerdas', 'i/cuerdas', 'cuerdas', { rel: .55, gain: 1, tone: 14000 }),
  cuerdas_osc: MS('Cuerdas Oscuras', 'i/cuerdas', 'cuerdas', { rel: .7, gain: 1.1, tone: 2600, oct: -1 }),
  stac: MS('Cuerdas Staccato', 'i/stac', 'cuerdas', { rel: .12, gain: .85 }),
  pizz: MS('Pizzicato', 'i/pizz', 'pluck', { rel: .2, gain: .77 }),
  arpa: MS('Arpa', 'i/arpa', 'nylon', { rel: .9, gain: 1.05 }),
  flauta2: MS('Flauta', 'i/flauta', 'flauta', { rel: .22, gain: .95 }),
  saxo: MS('Saxo', 'i/saxo', 'lead', { rel: .2, gain: .7 }),
  metales: MS('Metales', 'i/metales', 'sierra', { rel: .12, gain: 1 }),
  organo: MS('Órgano', 'i/organo', 'pad', { rel: .3, gain: .95 }),
  acustica: MS('Guitarra Acústica', 'i/acustica', 'acero', { rel: .35, gain: 1.4 }),
  electrica: MS('Guitarra Eléctrica', 'i/electrica', 'acero', { rel: .35, gain: 1.35, chorus: .45 }),
  vibra: MS('Vibráfono', 'i/vibra', 'celesta', { rel: .9, gain: 1, trem: .18, tremR: 5.2 }),
  marimba2: MS('Marimba', 'i/marimba', 'marimba', { rel: .3, gain: .88 }),
  kalimba: MS('Kalimba', 'i/kalimba', 'celesta', { rel: .6, gain: 1.08 }),
  glock: MS('Glockenspiel', 'i/glock', 'celesta', { rel: .9, gain: .61 }),
  campanas: MS('Campanas', 'i/campanas', 'campana', { rel: 1.4, gain: .67 }),
  // sintes nuevos: unísono con fase libre y deriva analógica, filtro de 24 dB/oct, chorus
  supersaw: { n: 'Supersaw', p: { kind: 'synth', osc: [{ w: 'sawtooth', g: 1 }], uni: 7, spread: 26, drift: 1, flt: { t: 'lowpass', f: 2400, q: .9, env: 4200, d: .45, s: .55, slope: 24 }, amp: { a: .004, d: .3, s: .85, r: .28 }, width: 1, gain: .32 } },
  moog: { n: 'Pluck Analógico', p: { kind: 'synth', osc: [{ w: 'sawtooth', g: .75 }, { w: 'square', oct: -1, g: .4 }], uni: 2, spread: 7, drift: 1, flt: { t: 'lowpass', f: 260, q: 7, env: 4600, d: .2, s: .04, slope: 24 }, amp: { a: .002, d: .55, s: 0, r: .2 }, width: .5, gain: .62 } },
  pad_ana: { n: 'Pad Analógico', p: { kind: 'synth', osc: [{ w: 'sawtooth', g: 1 }, { w: 'square', det: 6, g: .35 }], uni: 3, spread: 10, drift: 1, flt: { t: 'lowpass', f: 850, q: 1.6, env: 900, a: .8, d: 1.6, s: .5, slope: 24 }, amp: { a: .5, d: 1, s: .9, r: 1.2 }, width: 1, gain: .22, chorus: .6 } },
  rage: { n: 'Lead Rage', p: { kind: 'synth', osc: [{ w: 'sawtooth', g: 1 }], uni: 5, spread: 22, drift: 1, flt: { t: 'lowpass', f: 3000, q: 1.2, env: 2400, d: .2, s: .7, slope: 24 }, amp: { a: .003, d: .2, s: .8, r: .16 }, drive: .7, width: .9, gain: .17 } },
  keys_fm: { n: 'Piano Eléctrico FM', p: { kind: 'synth', fm: { ratio: 1, index: 1.8, decay: .55 }, amp: { a: .002, d: 1.8, s: 0, r: .45 }, gain: .33, chorus: .5 } },
});

// Grupos para el selector
export const INST_GROUPS = [
  ['Teclas', ['piano', 'piano_osc', 'piano_lofi', 'rhodes', 'rhodes_seda', 'keys_fm', 'organo']],
  ['Cuerdas', ['cuerdas2', 'cuerdas_osc', 'stac', 'pizz', 'arpa']],
  ['Guitarras', ['acustica', 'electrica', 'nylon']],
  ['Vientos', ['flauta2', 'saxo', 'metales']],
  ['Láminas y campanas', ['vibra', 'marimba2', 'kalimba', 'glock', 'campanas']],
  ['Sintes', ['pluck', 'moog', 'pluck_vidrio', 'supersaw', 'rage', 'lead', 'sierra']],
  ['Atmósfera', ['pad', 'pad_ana', 'pad_osc', 'coro']],
  ['Clásicos', ['cuerdas', 'flauta', 'acero', 'marimba', 'campana', 'celesta']],
];

// ── Mutación ──
const WORDS = ['Hielo', 'Cristal', 'Humo', 'Acero', 'Niebla', 'Ceniza', 'Mármol', 'Escarcha', 'Vidrio', 'Grafito', 'Plomo', 'Cromo', 'Óxido', 'Sombra', 'Ónix', 'Cobre', 'Basalto', 'Mercurio', 'Ozono', 'Sal', 'Tinta', 'Hueso', 'Nácar', 'Azufre'];
// Rangos seguros por parámetro (clave → [min, max])
const R = {
  f0: [90, 340], f1: [38, 72], pd: [.012, .09], dec: [.008, 1.6], hold: [0, .07], click: [0, 1.2], drive: [0, 5], tone: [1200, 14000], harm: [0, .5], lofi: [0, .8],
  sp: [.006, .015], cd: [.08, .4], bf: [700, 13000], bq: [.6, 2.4], room: [0, .8], body: [0, .9], size: [.7, 2],
  ft: [140, 300], td: [.03, .14], tg: [.2, .9], nh: [600, 3500], nd: [.05, .3], ng: [.5, 1.2], crisp: [0, 8], nf: [3000, 9000],
  base: [280, 650], noise: [.2, .85], hp: [5000, 10000], air: [9000, 15000], att: [.002, .03], f: [80, 2400], bend: [.05, .5], slap: [0, .8], slapF: [900, 3500], clickF: [2000, 6000],
  punch: [0, 16], pt: [.015, .07], decay: [.25, 3.5], glide: [.03, .16],
  rel: [.1, 1], gain: [.15, 1.5], trem: [0, .6], tremR: [1.5, 7], wow: [0, 1], damp: [.2, .55], bright: [.2, .95], pos: [.06, .3],
  index: [.4, 7], ratio: [.5, 8], d: [.02, 3], s: [0, 1], r: [.05, 1.6], a: [.001, 1], q: [.4, 12], env: [0, 8000], det: [-25, 25], spread: [4, 30], dl: [0, .6], g: [.05, 1.2],
};
const FM_RATIOS = [.5, 1, 1.5, 2, 3, 3.5, 4, 5, 7];
const WAVES = ['sawtooth', 'square', 'triangle'];

function walk(o, amt, rnd, key) {
  if (Array.isArray(o)) return o.map(v => walk(v, amt, rnd, key));
  if (o && typeof o === 'object') { const r = {}; for (const k in o) r[k] = walk(o[k], amt, rnd, k); return r; }
  if (typeof o === 'number' && R[key]) {
    if (key === 'ratio') return rnd() < .5 ? FM_RATIOS[Math.floor(rnd() * FM_RATIOS.length)] : o;
    const [lo, hi] = R[key];
    let v = key === 'det' ? o + (rnd() * 2 - 1) * 10 * amt : o * Math.exp((rnd() * 2 - 1) * amt);
    return Math.min(hi, Math.max(lo, v));
  }
  if (key === 'w' && typeof o === 'string' && o !== 'sine' && rnd() < .25 * amt) return WAVES[Math.floor(rnd() * 3)];
  return o;
}

// ── Mis sonidos (samples del usuario; lib.js rellena USER con sus metadatos) ──
export const USER = {};
export function userSound(track, id) {
  const m = USER[id]; if (!m) return null;
  if (track === 'bass') return { n: m.n, u: id, p: { kind: 'user', drive: 0, tone: 20000, decay: Math.max(.25, Math.min(3.5, m.dur || 2)), glide: .07 } };
  if (track === 'chords' || track === 'mel') return { n: m.n, u: id, p: { kind: 'user', pitch: 0, decay: 1, tone: 0, drive: 0, rel: .25, gain: .55 } };
  return { n: m.n, u: id, p: { kind: 'user', pitch: 0, decay: 1, tone: 0, drive: 0 } };
}
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
function mutateUser(preset, amt, rnd) {
  const p = { ...preset.p };
  if ('glide' in p) { // 808 propio: más o menos sucio, cola y brillo
    p.drive = clamp((p.drive || 0) + (rnd() - .35) * .7 * amt * 2, 0, 1);
    p.tone = rnd() < .5 ? 20000 : clamp(600 + rnd() * 5000, 400, 20000);
    p.decay = clamp(p.decay * Math.exp((rnd() * 2 - 1) * amt), .25, 3.5);
  } else { // golpe propio: afinación, cuerpo, brillo y saturación
    p.pitch = clamp(Math.round(((p.pitch || 0) + (rnd() * 2 - 1) * 6 * amt) * 2) / 2, -7, 7);
    p.decay = clamp((p.decay || 1) * Math.exp((rnd() * 2 - 1) * amt * 1.4), .2, 1);
    p.tone = clamp((p.tone || 0) + (rnd() * 2 - 1) * amt * 1.6, -1, 1);
    p.drive = rnd() < .45 ? clamp(rnd() * amt * 1.8, 0, 1) : (p.drive || 0) * .5;
  }
  return p;
}

// Devuelve un nuevo preset { n, fn?, p, seed } con el timbre transformado
export function mutate(preset, amt = .45) {
  const seed = (Math.random() * 1e9) | 0;
  let s = seed; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  if (preset.u || preset.smp) return { ...preset, n: preset.n.split(' · ')[0] + ' · ' + WORDS[Math.floor(rnd() * WORDS.length)], p: mutateUser(preset, amt, rnd), seed, mut: true };
  const p = walk(preset.p, amt, rnd, '');
  if (p.kind === 'synth' && !p.fm && rnd() < .3) p.drive = Math.min(.8, (p.drive || 0) + rnd() * .4);
  const base = preset.n.split(' · ')[0];
  return { ...preset, n: base + ' · ' + WORDS[Math.floor(rnd() * WORDS.length)], p, seed, mut: true };
}

export const LANES = ['kick', 'snare', 'hat', 'open', 'perc'];
export const LANE_NAMES = { kick: 'Kick', snare: 'Caja / Clap', hat: 'Hi-hat', open: 'Open hat', perc: 'Perc', bass: '808', chords: 'Acordes', mel: 'Melodía' };
