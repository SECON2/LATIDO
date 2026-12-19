// LATIDO · ui.js — interfaz
import { Engine } from './engine.js';
import * as M from './gen.js';
import { GENRES, G, CHORD_STYLES, SONGS, SECTION, SECTION_ORDER } from './genres.js';
import { DRUMS, BASS, INST, INST_GROUPS, LANES, LANE_NAMES, mutate, USER } from './sounds.js';
import { CATS, CAT_NAMES, loadLibrary, importFiles, byCat, libCount, setCat, setRoot, removeSamples, getBytes, putSample } from './lib.js';
import { makeZip } from './zip.js';
import { zipEntries } from './unzip.js';
import { SND } from './snd.js';
import { wav, midi, share, mp3 } from './export.js';
import { makeVideo, canVideo, clipRange } from './video.js';
import { PitchTrack, humNotes, openMic } from './hum.js';
import * as TS from './taste.js';

const VERSION = '2.9';
const E = new Engine();
const $ = s => document.querySelector(s);
const TR = M.TRACKS;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const KEY = 'latido.v1';
const svg = (d, f) => `<svg viewBox="0 0 24 24" fill="${f ? 'currentColor' : 'none'}" stroke="${f ? 'none' : 'currentColor'}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const I = {
  play: svg('<path d="M7 4.5v15a1 1 0 0 0 1.5.86l12-7.5a1 1 0 0 0 0-1.72l-12-7.5A1 1 0 0 0 7 4.5z"/>', 1),
  stop: svg('<rect x="5.5" y="5.5" width="13" height="13" rx="2.5"/>', 1),
  dice: svg('<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><circle cx="8.5" cy="8.5" r="1.3" fill="currentColor"/><circle cx="15.5" cy="15.5" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/><circle cx="15.5" cy="8.5" r="1.3" fill="currentColor"/><circle cx="8.5" cy="15.5" r="1.3" fill="currentColor"/>'),
  undo: svg('<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>'),
  redo: svg('<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>'),
  star: svg('<path d="m12 3 2.7 5.6 6.1.8-4.5 4.3 1.1 6.1L12 17l-5.4 2.8 1.1-6.1-4.5-4.3 6.1-.8z"/>'),
  rec: svg('<circle cx="12" cy="12" r="7"/>', 1),
  mic: svg('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>'),
  live: svg('<rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="8" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/><rect x="13" y="13" width="8" height="8" rx="2"/>'),
  down: svg('<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/>'),
  back: svg('<path d="m15 18-6-6 6-6"/>'),
  share: svg('<path d="M12 15V3"/><path d="m7 8 5-5 5 5"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/>'),
  x: svg('<path d="M18 6 6 18M6 6l12 12"/>'),
  spk: svg('<path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/>'),
  mute: svg('<path d="M11 5 6 9H3v6h3l5 4z"/><path d="m22 9-6 6M16 9l6 6"/>'),
  song: svg('<rect x="3" y="6" width="5" height="12" rx="1.5"/><rect x="10" y="6" width="11" height="12" rx="1.5"/>'),
  mix: svg('<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>'),
  spark: svg('<path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M5.6 18.4l2.8-2.8M15.6 8.4l2.8-2.8"/>'),
  trash: svg('<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/>'),
  folder: svg('<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  copy: svg('<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>'),
  left: svg('<path d="m15 18-6-6 6-6"/>'), right: svg('<path d="m9 18 6-6-6-6"/>'),
  wave: svg('<path d="M3 12h1M7 8v8M11 4v16M15 7v10M19 10v4"/>'),
  heart: svg('<path d="M12 20.3s-7.4-4.6-9.5-9C1 8 2.9 4.4 6.6 4.4c2.1 0 3.5 1.1 4.4 2.6.9-1.5 2.3-2.6 4.4-2.6 3.7 0 5.6 3.6 4.1 6.9-2.1 4.4-9.5 9-9.5 9z"/>'),
  moon: svg('<path d="M20 14.6A8.2 8.2 0 0 1 9.4 4 8.2 8.2 0 1 0 20 14.6z"/>'),
  bolt: svg('<path d="M13 2 4.5 13.5H11L10 22l8.5-11.5H12z"/>'),
  less: svg('<path d="M4 7h16M4 12h10M4 17h5"/>'),
  flame: svg('<path d="M12 22c3.9 0 6.8-2.7 6.8-6.4 0-3.4-2.3-5.4-3.8-8.4-.6 1.9-1.6 3-2.9 3.4C12.4 7 11.3 4 8.8 2c.1 4-3.6 6.4-3.6 11.5C5.2 18.8 8.1 22 12 22z"/>'),
};

const S = { melTab: 'edit', quant: 1, rec: false, dl: null, hist: {}, anim: null, swipeT: 0, gen: null, libCat: 'kick', libBack: null, imp: null, impRes: null, p: null, mode: 'loop', undo: [], redo: [], sheet: null, lane: 'kick', pick: null, brush: { drum: 1, bass: 0, len: 2 }, chordSel: 0, secSel: 0, ex: { what: 'song', mix: true, mp3: false, stems: false, midi: true, video: false, files: null, busy: false, vid: false }, del: null, taps: [] };

// ── utilidades ──
let tt; function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 2200); }
function haptic() { try { $('#hap').click(); } catch (e) { } }
const keyName = p => M.NOTES[p.root] + ' ' + M.SCALE_NAMES[p.scale].toLowerCase();
const subN = n => n === n.toUpperCase() ? n : n[0].toLowerCase() + n.slice(1);
const genreLbl = p => { const c = M.cfg(p); return c.name + (c.subName ? ' ' + subN(c.subName) : ''); };
const subLine = p => `${genreLbl(p)} · ${keyName(p)} · ${p.bpm} BPM`;
const keyShort = p => M.NOTES[p.root].replace('#', 's') + (p.scale === 'major' ? '' : 'm');
const ref = t => LANES.includes(t) ? S.p.drums[t].sound : t === 'bass' ? S.p.bass.sound : S.p[t].sound;
const setRef = (p, t, r) => { if (LANES.includes(t)) p.drums[t].sound = r; else if (t === 'bass') p.bass.sound = r; else p[t].sound = r; };
const sndName = t => M.sound(t, ref(t)).n;
const anySolo = () => TR.some(t => S.p.mix[t].s);
const fmtTime = s => { const r = Math.round(s); return Math.floor(r / 60) + ':' + String(r % 60).padStart(2, '0'); };
const vidSecs = (p, mode) => { const c = clipRange(p, mode), sd = 60 / p.bpm / 4; return mode === 'loop' ? 128 * sd : (c.k1 - c.k0) * sd + (c.end ? 2.2 : .5); };
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
const roman = (p, d) => { const c = M.chordInfo({ ...p, prog: [{ d, x: 't' }] }, 0); const r = ROMAN[d]; return c.q === 'm' ? r.toLowerCase() : r; };

// ── guardado ──
function loadAll() { try { return JSON.parse(localStorage.getItem(KEY + '.projects') || '[]'); } catch (e) { return []; } }
function saveAll(l) { try { localStorage.setItem(KEY + '.projects', JSON.stringify(l)); } catch (e) { toast('No queda espacio para guardar'); } }
let st; function save() { clearTimeout(st); st = setTimeout(saveNow, 250); }
function saveNow() { if (!S.p) return; S.p.updated = Date.now(); const l = loadAll().filter(x => x.id !== S.p.id); l.unshift(S.p); saveAll(l.slice(0, 80)); try { localStorage.setItem(KEY + '.cur', S.p.id); } catch (e) { } }
addEventListener('pagehide', saveNow);
const VKEY = id => KEY + '.ver.' + id;
function versions(id) { try { return JSON.parse(localStorage.getItem(VKEY(id)) || '[]'); } catch (e) { return []; } }
function saveVersion(p, label) {
  const l = versions(p.id); l.unshift({ t: Date.now(), label, p: JSON.stringify(p) });
  try { localStorage.setItem(VKEY(p.id), JSON.stringify(l.slice(0, 10))); return true; } catch (e) { toast('No queda espacio para más versiones'); return false; }
}
function favs() { try { return JSON.parse(localStorage.getItem(KEY + '.fav') || '{}'); } catch (e) { return {}; } }
const favCat = t => t === 'chords' || t === 'mel' ? 'inst' : t;
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveNow(); });

// ── edición con deshacer ──
function edit(fn, warm) {
  S.undo.push(JSON.stringify(S.p)); if (S.undo.length > 80) S.undo.shift(); S.redo = [];
  if (S.gen) S.gen.dirty = true;
  fn(S.p); after(warm);
}
function after(warm) { E.setProject(S.p); if (warm) E.warm(S.p); save(); renderStudio(); if (S.sheet) renderSheet(); }
function undo() {
  if (!S.undo.length) return;
  S.redo.push(JSON.stringify(S.p)); S.p = JSON.parse(S.undo.pop());
  after(true); toast('Deshecho');
}
function redo() {
  if (!S.redo.length) return;
  S.undo.push(JSON.stringify(S.p)); S.p = JSON.parse(S.redo.pop());
  after(true); toast('Rehecho');
}

function open(p) {
  S.p = p; S.undo = []; S.redo = []; S.hist = {}; S.gen = null;
  E.p = p; E.setProject(p); E.warm(p);
  $('#home').hidden = true; $('#studio').hidden = false; renderStudio();
}

// ── INICIO ──
function renderHome() {
  const saved = loadAll(), curId = localStorage.getItem(KEY + '.cur'), last = saved.find(x => x.id === curId) || saved[0];
  $('#home').innerHTML = `
  <div class="h-top"><button class="pill" data-act="lib">${I.wave} Mis sonidos${libCount() ? ' · ' + libCount() : ''}</button>${saved.length ? `<button class="pill" data-act="projects">${I.folder} Mis beats · ${saved.length}</button>` : ''}</div>
  <div class="hero"><canvas id="hero-c" aria-hidden="true"></canvas></div>
  <div style="padding:0 20px 2px"><h1 style="margin:0;font:800 clamp(44px,14vw,64px)/1 var(--disp);letter-spacing:-.01em">LATIDO</h1></div>
  <p class="lede">Elige un género: suena al instante y luego lo haces tuyo, golpe a golpe.</p>
  ${last ? `<div style="padding:0 20px 16px"><button class="btn pri" style="width:100%;height:54px;font-size:16px" data-act="resume" data-id="${esc(last.id)}">${I.play} Seguir con «${esc(last.name)}»</button></div>` : ''}
  <ul class="genres">${GENRES.map(g => `<li><button data-act="new" data-g="${g.id}" style="--gh:${g.hue}"><div><div class="g-name">${g.name}${g.sub ? `<small>${g.sub}</small>` : ''}</div><div class="g-desc">${g.desc}</div></div><div class="g-bpm">${g.def}<small>BPM</small></div></button></li>`).join('')}</ul>
  <div style="padding:6px 20px 0"><button class="btn wide" style="width:100%" data-act="dlall" id="dlall" ${S.dl ? 'disabled' : ''}>${I.down}<span>${S.dl ? `Descargando… ${S.dl.i}/${S.dl.n}` : 'Descargar todos los sonidos para usar sin conexión'}</span></button></div>
  <p class="h-note">Para tenerla como app: en Safari, Compartir → Añadir a pantalla de inicio. Funciona sin conexión.<br>Versión ${VERSION}</p>`;
}

// ── ESTUDIO ──
function laneHTML(t) {
  const p = S.p, mx = p.mix[t], name = LANE_NAMES[t], off = mx.m || (anySolo() && !mx.s);
  let viz;
  if (LANES.includes(t)) viz = `<div class="strip">${p.drums[t].steps.map(v => `<i class="${v === 1 ? 'on' : v === 2 ? 'soft' : v >= 3 ? 'roll' : ''}"></i>`).join('')}</div>`;
  else if (t === 'bass') viz = `<div class="strip">${p.bass.steps.map(n => `<i class="${n ? (n.s ? 'soft' : 'on') : ''}"></i>`).join('')}</div>`;
  else if (t === 'chords') viz = `<div class="cstrip">${M.voicings(p).map(c => `<i>${esc(c.name)}</i>`).join('')}</div>`;
  else viz = `<div class="mstrip">${p.mel.notes.map(n => `<i style="left:${n.t / 64 * 100}%;width:${Math.max(1.2, n.l / 64 * 100)}%;top:${(14 - n.r) / 14 * 85 + 4}%"></i>`).join('')}<u hidden></u></div>`;
  const an = S.anim && S.anim.t === t ? ' in-' + S.anim.d : '';
  return `<li class="lane ${off ? 'off' : ''}${an}" style="--c:var(--${t})" data-t="${t}">
    <button class="lane-main" data-act="edit" data-t="${t}"><div class="lane-name"><b><i></i>${name}</b><span>${esc(sndName(t))}</span></div>${viz}</button>
    <button class="ib" data-act="roll" data-t="${t}" aria-label="Otra idea: ${name}">${I.dice}</button>
    <button class="ib ${mx.m ? 'm-on' : ''}" data-act="mute" data-t="${t}" aria-label="Silenciar ${name}">${mx.m ? I.mute : I.spk}</button>
  </li>`;
}
function renderStudio() {
  const p = S.p; if (!p) return; const g = G[p.genre];
  const sc = $('#studio .scroll-y'), top = sc ? sc.scrollTop : 0;
  $('#studio').innerHTML = `
  <header class="top">
    <button class="ib" data-act="home" aria-label="Inicio">${I.back}</button>
    <button class="title" data-act="sheet" data-s="name"><b>${esc(p.name)}</b><span id="sub">${esc(subLine(p))}</span></button>
    <button class="btn-x" data-act="sheet" data-s="export">${I.share}Exportar</button>
  </header>
  <div class="scroll-y">
    <div class="core"><canvas id="core-c" aria-hidden="true"></canvas><button class="play ${E.playing ? 'on' : ''}" data-act="play" aria-label="${E.playing ? 'Parar' : 'Reproducir'}">${E.playing ? I.stop : I.play}</button></div>
    <div class="chips">
      <div class="seg" role="group" aria-label="Modo"><button data-act="mode" data-m="loop" class="${S.mode === 'loop' ? 'on' : ''}">Loop</button><button data-act="mode" data-m="song" class="${S.mode === 'song' ? 'on' : ''}">Canción</button></div>
      <button class="chip" data-act="sheet" data-s="key">${keyName(p)}</button>
      <button class="chip" data-act="sheet" data-s="tempo">${p.bpm} <small>BPM</small></button>
      <button class="chip" data-act="sheet" data-s="mix" aria-label="Mezcla">${I.mix.replace('<svg', '<svg width="20" height="20"')}</button>
    </div>
    <div class="vibe"><div class="seg" role="group" aria-label="Vibe">${g.subs.map(x => `<button data-act="sub" data-s="${x.id}" class="${p.sub === x.id ? 'on' : ''}">${esc(x.n)}</button>`).join('')}</div><button class="heart ${p.liked ? 'on' : ''}" data-act="like" aria-label="Me gusta" aria-pressed="${!!p.liked}">${p.liked ? I.heart.replace('fill="none"', 'fill="currentColor"') : I.heart}</button></div>
    <div class="steer">${[['dark', I.moon, 'Oscuro'], ['energy', I.bolt, 'Energía'], ['simple', I.less, 'Simple'], ['dirty', I.flame, 'Sucio']].map(([k, ic, n]) => `<button data-act="steer" data-k="${k}" aria-label="Más ${n.toLowerCase()}">${ic}+ ${n}</button>`).join('')}</div>
    <ul class="lanes">${TR.map(laneHTML).join('')}</ul>
  </div>
  <nav class="dock">
    <div class="ur"><button data-act="undo" aria-label="Deshacer" ${S.undo.length ? '' : 'disabled'}>${I.undo}</button><button data-act="redo" aria-label="Rehacer" ${S.redo.length ? '' : 'disabled'}>${I.redo}</button></div>
    <button class="big" data-act="rollall">${I.dice}Nueva idea</button>
    <button data-act="sheet" data-s="song">${I.song}Canción</button>
  </nav>`;
  $('#studio .scroll-y').scrollTop = top;
  lastStep = -1; S.anim = null;
}

// ── HOJAS ──
function openSheet(s) { S.sheet = s; $('#sheet').hidden = false; renderSheet(true); }
function closeSheet() { if (HUM) humFinish(HUM.phase !== 'rec'); S.sheet = null; S.del = null; $('#sheet').hidden = true; $('#sheet-body').innerHTML = ''; }
function head(title, sub, back) {
  return `<div class="sh-head">${back ? `<button class="ib" data-act="sheet" data-s="${back}" aria-label="Volver">${I.back}</button>` : ''}<h2>${title}${sub ? `<small>${sub}</small>` : ''}</h2><button class="ib" data-act="close" aria-label="Cerrar">${I.x}</button></div>`;
}
const slider = (id, label, val, min, max, step, act, t, out, c) => `<label class="slider" style="--c:${c || 'var(--ink)'}"><span>${label}</span><input id="${id}" type="range" min="${min}" max="${max}" step="${step}" value="${val}" data-act="${act}" ${t ? `data-t="${t}"` : ''} style="--v:${(val - min) / (max - min) * 100}%"><output>${out}</output></label>`;
const sndRow = t => {
  const s = M.sound(t, ref(t));
  return `<div class="snd"><b>${esc(s.n)}<small>${s.u ? (s.mut ? 'Mi sonido · mutado' : t === 'bass' ? 'Mi 808 · ' + noteLbl(USER[s.u]) : 'Mi sonido') : s.mut ? 'Timbre mutado' : 'Sonido'}</small></b><button class="btn" data-act="mutate" data-t="${t}">${I.spark}Mutar</button><button class="btn" data-act="pick" data-t="${t}">Cambiar</button></div>`;
};
const noteLbl = m => { if (!m) return ''; const r = Math.round(m.root ?? (m.cat === 'inst' ? 60 : 36)); return `${M.NOTES[((r % 12) + 12) % 12]}${Math.floor(r / 12) - 1}${m.rsrc === 'none' ? ' (sin detectar)' : ''}`; };
const mb = b => b > 1048576 ? (b / 1048576).toFixed(0) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB';
const volRow = t => slider('vol-' + t, 'Volumen', S.p.mix[t].v, 0, 1, .01, 'vol', t, Math.round(S.p.mix[t].v * 100), `var(--${t})`);

const SHEETS = {
  drums() {
    const p = S.p, l = S.lane, steps = p.drums[l].steps, rolls = ['hat', 'open', 'perc'].includes(l);
    const br = [[1, 'Normal'], [2, 'Suave']].concat(rolls ? [[3, 'Roll ×2'], [4, 'Roll ×3'], [5, 'Roll ×4'], [6, 'Tresillo']] : []);
    if (!br.some(b => b[0] === S.brush.drum)) S.brush.drum = 1;
    return head('Batería', 'Cada fila es un tiempo del compás') +
      `<div class="tabs">${LANES.map(x => `<button class="tab ${x === l ? 'on' : ''}" style="--c:var(--${x})" data-act="lane" data-l="${x}"><i></i>${LANE_NAMES[x]}</button>`).join('')}</div>
      <div class="pads" style="--c:var(--${l})">${steps.map((v, i) => `<button class="pad ${i % 4 === 0 ? 'beat' : ''} ${v === 1 || v >= 3 ? 'on' : ''} ${v === 2 ? 'soft' : ''}" data-act="pad" data-i="${i}" aria-label="Paso ${i + 1}"><span class="n">${i + 1}</span>${v >= 3 ? `<span class="roll">${'<u></u>'.repeat(M.hitsOf(v))}</span>` : ''}</button>`).join('')}</div>
      <div class="lbl">Pincel</div><div class="brush">${br.map(([v, n]) => `<button class="${S.brush.drum === v ? 'on' : ''}" data-act="brush" data-k="drum" data-v="${v}">${n}</button>`).join('')}</div>
      <div class="lbl">Sonido</div>${sndRow(l)}${volRow(l)}
      <div class="row" style="margin-top:6px"><button class="btn wide" data-act="roll" data-t="${l}">${I.dice}Otro patrón</button><button class="btn" data-act="clear" data-t="${l}">${I.trash}Vaciar</button></div>`;
  },
  bass() {
    const p = S.p, P = M.sound('bass', p.bass.sound).p;
    const br = M.BASS_ROWS.map((n, i) => [i, n]).concat([['g', 'Glide']]);
    return head('808', 'Sigue a los acordes: nunca desafina') +
      `<div class="pads" style="--c:var(--bass)">${p.bass.steps.map((n, i) => `<button class="pad ${i % 4 === 0 ? 'beat' : ''} ${n ? 'on' : ''}" data-act="bpad" data-i="${i}" aria-label="Paso ${i + 1}"><span class="n">${i + 1}</span>${n ? M.BASS_ROWS[n.r] : ''}${n && n.s ? '<span class="gl">↗</span>' : ''}</button>`).join('')}</div>
      <div class="lbl">Pincel <span>Glide: desliza desde la nota anterior</span></div><div class="brush">${br.map(([v, n]) => `<button class="${S.brush.bass === v ? 'on' : ''}" data-act="brush" data-k="bass" data-v="${v}">${n}</button>`).join('')}</div>
      <div class="lbl">Sonido</div>${sndRow('bass')}
      ${slider('b-drive', 'Suciedad', P.drive, 0, 1, .01, 'bparam', 'drive', Math.round(P.drive * 100), 'var(--bass)')}
      ${slider('b-decay', 'Cola', P.decay, .25, 3.5, .01, 'bparam', 'decay', P.decay.toFixed(1) + 's', 'var(--bass)')}
      ${slider('b-glide', 'Glide', P.glide, .03, .2, .005, 'bparam', 'glide', Math.round(P.glide * 1000) + 'ms', 'var(--bass)')}
      ${volRow('bass')}
      <div class="row" style="margin-top:6px"><button class="btn wide" data-act="roll" data-t="bass">${I.dice}Otro patrón</button><button class="btn" data-act="clear" data-t="bass">${I.trash}Vaciar</button></div>`;
  },
  chords() {
    const p = S.p, vc = M.voicings(p), sel = S.chordSel, x = p.prog[0].x;
    const degs = [0, 1, 2, 3, 4, 5, 6].filter(d => M.okDeg(p.scale, d));
    return head('Acordes', keyName(p) + ' · solo acordes de la escala') +
      `<div class="chords4">${vc.map((c, i) => `<button class="cpad ${i === sel ? 'on' : ''}" data-act="csel" data-i="${i}"><b>${esc(c.name)}</b><small>Compás ${i + 1}</small></button>`).join('')}</div>
      <div class="lbl">Acorde del compás ${sel + 1}</div>
      <div class="deg">${degs.map(d => { const c = M.chordInfo({ ...p, prog: [{ d, x }] }, 0); return `<button class="${p.prog[sel].d === d ? 'on' : ''}" data-act="cdeg" data-d="${d}">${esc(c.name)}<small>${roman(p, d)}</small></button>`; }).join('')}</div>
      <div class="lbl">Color</div><div class="brush">${Object.entries(M.EXT_NAMES).map(([k, n]) => `<button class="${x === k ? 'on' : ''}" data-act="cext" data-x="${k}">${n}</button>`).join('')}</div>
      <div class="lbl">Ritmo</div><div class="brush">${Object.entries(CHORD_STYLES).map(([k, s]) => `<button class="${p.chords.style === k ? 'on' : ''}" data-act="cstyle" data-s="${k}">${s.n}</button>`).join('')}</div>
      <div class="lbl">Sonido</div>${sndRow('chords')}${volRow('chords')}
      <div class="row" style="margin-top:6px"><button class="btn wide" data-act="roll" data-t="chords">${I.dice}Otra progresión</button><button class="btn" data-act="oct" data-t="chords" data-d="-1">Oct −</button><button class="btn" data-act="oct" data-t="chords" data-d="1">Oct +</button></div>`;
  },
  mel() {
    const tabs = `<div class="seg" style="margin:0 0 10px;display:flex"><button style="flex:1" class="${S.melTab !== 'play' ? 'on' : ''}" data-act="meltab" data-v="edit">Editar</button><button style="flex:1" class="${S.melTab === 'play' ? 'on' : ''}" data-act="meltab" data-v="play">Tocar y grabar</button></div>`;
    if (S.melTab === 'play') {
      const p = S.p, rows = [[10, 11, 12, 13, 14], [5, 6, 7, 8, 9], [0, 1, 2, 3, 4]];
      return head('Melodía', 'Teclado en la escala: no hay notas falsas') + tabs +
        `<canvas id="mini" class="mini" aria-hidden="true"></canvas>
        <div class="kb">${rows.map(r => r.map(k => { const m = M.melMidi(p, k); return `<button data-key="${k}" class="${k % 7 === 0 ? 'tn' : ''}" aria-label="Nota ${M.NOTES[m % 12]}"><b>${M.NOTES[m % 12]}</b><small>${Math.floor(m / 12) - 1}</small></button>`; }).join('')).join('')}</div>
        <div class="row" style="margin-top:10px"><button class="btn ${S.rec ? 'pri' : 'hot'} wide" data-act="melrec">${S.rec ? I.stop + 'Parar grabación' : I.rec + 'Grabar sobre el loop'}</button><button class="btn" data-act="clear" data-t="mel">${I.trash}Vaciar</button></div>
        <div class="row" style="margin-top:8px"><button id="humbtn" class="btn wide ${HUM ? 'hot' : ''}" data-act="hum">${I.mic}<span id="humlbl">${humLabel()}</span></button></div>
        ${humTake() ? `<div class="lbl">¿La toma suena desplazada? <span>Muévela una semicorchea</span></div><div class="row"><button class="btn wide" data-act="humnudge" data-d="-1">← Antes</button><button class="btn wide" data-act="humnudge" data-d="1">Después →</button></div>` : ''}
        <div class="lbl">Cuantizar <span>Encaja lo que tocas en la rejilla</span></div><div class="brush">${[[1, '1/16'], [2, '1/8'], [4, '1/4']].map(([v, n]) => `<button class="${S.quant === v ? 'on' : ''}" data-act="quant" data-v="${v}">${n}</button>`).join('')}</div>
        <div class="row" style="margin-top:10px"><button class="btn" data-act="oct" data-t="mel" data-d="-1">Oct −</button><button class="btn" data-act="oct" data-t="mel" data-d="1">Oct +</button></div>
        <p class="note">Las teclas iluminadas son las notas del acorde que suena. Graba encima del loop: lo nuevo sustituye a lo que había en ese momento.</p>
        <p class="note">Tararear: canta o tararea 4 compases encima del beat (mejor con auriculares). Empieza en el compás siguiente y la melodía se ajusta sola a la escala, al registro y al ritmo.</p>`;
    }
    return head('Melodía', 'Escala bloqueada: cualquier nota encaja') + tabs +
      `<div class="roll-wrap"><div class="keys" id="mkeys"></div><div class="rollsc" id="mroll"><canvas id="mcv"></canvas></div></div>
      <div class="lbl">Duración de nota <span>Toca para poner o quitar</span></div><div class="brush">${[[1, '1/16'], [2, '1/8'], [4, '1/4'], [8, '1/2'], [16, 'Redonda']].map(([v, n]) => `<button class="${S.brush.len === v ? 'on' : ''}" data-act="brush" data-k="len" data-v="${v}">${n}</button>`).join('')}</div>
      <div class="row" style="margin-top:12px"><button class="btn wide" data-act="roll" data-t="mel">${I.dice}Nueva melodía</button><button class="btn wide" data-act="vary">Variar notas</button></div>
      <div class="row" style="margin-top:8px"><button class="btn" data-act="oct" data-t="mel" data-d="-1">Oct −</button><button class="btn" data-act="oct" data-t="mel" data-d="1">Oct +</button><button class="btn" data-act="clear" data-t="mel">${I.trash}Vaciar</button></div>
      <div class="lbl">Sonido</div>${sndRow('mel')}${volRow('mel')}`;
  },
  pick() {
    const t = S.pick, g = M.cfg(S.p), cur = ref(t);
    const rec = LANES.includes(t) ? g.kit[t] : t === 'bass' ? g.bass : t === 'chords' ? g.chordInst : g.melInst;
    const lib = LANES.includes(t) ? DRUMS[t] : t === 'bass' ? BASS : INST;
    const fv = favs()[favCat(t)] || [];
    const item = id => { const s = id.startsWith('u:') ? USER[id] && { n: USER[id].n } : lib[id]; if (!s) return ''; const on = !cur.p && cur.id === id, f = fv.includes(id); return `<div class="item ${on ? 'on' : ''}" style="--c:var(--${t})"><button class="grow" data-act="setsnd" data-id="${esc(id)}"><b>${esc(s.n)}</b></button>${on ? '<span class="tag">Actual</span>' : ''}<button class="star ${f ? 'on' : ''}" data-act="fav" data-id="${esc(id)}" aria-label="${f ? 'Quitar de favoritos' : 'Añadir a favoritos'}">${f ? I.star.replace('fill="none"', 'fill="currentColor"') : I.star}</button></div>`; };
    let html = head('Sonido · ' + LANE_NAMES[t], E.playing ? 'Lo oyes dentro de tu beat al tocarlo' : 'Toca para escuchar y elegir · ★ favoritos', t === 'chords' || t === 'mel' || t === 'bass' ? t : 'drums');
    if (fv.length) html += `<div class="grp">Favoritos</div><div class="list">${fv.map(item).join('')}</div>`;
    if (cur.p) html += `<div class="grp">Ahora</div><div class="list"><div class="item on" style="--c:var(--${t})"><b>${esc(cur.n)}<small>Timbre mutado</small></b><span class="tag">Actual</span></div></div>`;
    html += `<div class="row" style="margin:10px 0 2px"><button class="btn hot wide" data-act="mutate" data-t="${t}">${I.spark}Mutar: timbre nuevo</button></div>`;
    if (LANES.includes(t) || t === 'bass' || t === 'chords' || t === 'mel') {
      const c = t === 'chords' || t === 'mel' ? 'inst' : t, mine = byCat(c), cap = 40;
      html += `<div class="grp">Mis sonidos${mine.length ? ' · ' + mine.length : ''}</div>`;
      if (mine.length) html += `<div class="list">${mine.slice(0, cap).map(m => { const on = !cur.p && cur.id === m.id; return `<button class="item ${on ? 'on' : ''}" style="--c:var(--${t})" data-act="setsnd" data-id="${esc(m.id)}"><b>${esc(m.n)}${t === 'bass' || c === 'inst' ? `<small>Nota ${noteLbl(m)} · se afina sola</small>` : ''}</b>${on ? '<span class="tag">Actual</span>' : ''}</button>`; }).join('')}</div>`;
      html += `<div class="row" style="margin-top:8px"><button class="btn wide" data-act="openlib" data-c="${c}">${I.wave}${mine.length > cap ? `Ver los ${mine.length}` : mine.length ? 'Gestionar e importar' : c === 'inst' ? 'Convertir un sonido en instrumento (nota, chop de voz…)' : 'Importar mis sonidos (kits, 808…)'}</button></div>`;
    }
    html += `<div class="grp">Recomendados para ${esc(genreLbl(S.p))}</div><div class="list">${rec.map(item).join('')}</div>`;
    if (t === 'chords' || t === 'mel') html += INST_GROUPS.map(([n, ids]) => { const r = ids.filter(i => !rec.includes(i)); return r.length ? `<div class="grp">${n}</div><div class="list">${r.map(item).join('')}</div>` : ''; }).join('');
    else {
      const r = Object.keys(lib).filter(i => !rec.includes(i) && !lib[i].old), o = Object.keys(lib).filter(i => !rec.includes(i) && lib[i].old);
      if (r.length) html += `<div class="grp">Más sonidos</div><div class="list">${r.map(item).join('')}</div>`;
      if (o.length) html += `<div class="grp">Clásicos · sintetizados</div><div class="list">${o.map(item).join('')}</div>`;
    }
    return html;
  },
  key() {
    const p = S.p;
    return head('Tono', 'Todo se transporta solo') +
      `<div class="lbl">Nota</div><div class="keysel">${M.NOTES.map((n, i) => `<button class="${p.root === i ? 'on' : ''}" data-act="root" data-r="${i}">${n}</button>`).join('')}</div>
      <div class="lbl">Escala</div><div class="list">${Object.entries(M.SCALE_NAMES).map(([k, n]) => `<button class="item ${p.scale === k ? 'on' : ''}" data-act="scale" data-s="${k}"><b>${n}<small>${{ minor: 'Oscura, la base del urbano', harmonicMinor: 'Dramática, con tensión oriental', phrygian: 'Muy oscura, sonido drill y trap duro', dorian: 'Menor con luz, muy R&B y boom bap', major: 'Luminosa, R&B y pop' }[k]}</small></b></button>`).join('')}</div>`;
  },
  tempo() {
    const p = S.p;
    return head('Tempo y groove') +
      `<div class="bpm"><button data-act="bpm" data-d="-1" aria-label="Bajar tempo">−</button><div class="num" id="bpmn">${p.bpm}<small>BPM</small></div><button data-act="bpm" data-d="1" aria-label="Subir tempo">+</button></div>
      ${slider('bpm-r', 'Tempo', p.bpm, 60, 180, 1, 'bpmr', '', p.bpm)}
      <div class="row"><button class="btn wide" data-act="tap">Marcar tempo con toques</button></div>
      ${slider('swing-r', 'Swing', p.swing, .5, .7, .01, 'swing', '', Math.round((p.swing - .5) / .2 * 100) + '%')}
      <div class="toggle"><b>Fills y transiciones<small>Redobles, rolls, riser e impactos</small></b><button class="sw ${p.fills ? 'on' : ''}" data-act="fills" aria-label="Fills"></button></div>
      <div class="toggle"><b>Variaciones<small>El 2º y 4º compás cambian: rolls, tresillos, fills y 808 que desliza</small></b><button class="sw ${p.vary ? 'on' : ''}" data-act="varytog" aria-label="Variaciones"></button></div>
      <div class="toggle"><b>Groove humano<small>Cada pista con su desfase y acentos, como un batería real</small></b><button class="sw ${p.hum ? 'on' : ''}" data-act="humtog" aria-label="Groove humano"></button></div>
      ${slider('vin-r', 'Vinilo', p.vinyl, 0, 1, .01, 'vinyl', '', Math.round(p.vinyl * 100))}`;
  },
  mix() {
    const p = S.p, m = p.mix.master;
    return head('Mezcla', 'Ya viene mezclado por género; ajusta a tu gusto') +
      `<div class="list">${TR.map(t => `<div class="mixrow" style="--c:var(--${t})"><b><i></i>${LANE_NAMES[t]}</b><input type="range" min="0" max="1" step=".01" value="${p.mix[t].v}" data-act="vol" data-t="${t}" style="--v:${p.mix[t].v * 100}%;--c:var(--${t})" aria-label="Volumen ${LANE_NAMES[t]}"><button class="ms ${p.mix[t].m ? 'on' : ''}" data-act="mute" data-t="${t}">M</button><button class="ms solo ${p.mix[t].s ? 'on' : ''}" data-act="solo" data-t="${t}">S</button></div>`).join('')}</div>
      <div class="lbl">Master</div>
      ${slider('m-punch', 'Pegada', m.punch, 0, 1, .01, 'master', 'punch', Math.round(m.punch * 100))}
      ${slider('m-space', 'Espacio', m.space, 0, 1, .01, 'master', 'space', Math.round(m.space * 100))}
      <p class="note">Pegada = compresión, saturación y volumen final (limitador con techo a −1 dB: más fuerte sin distorsionar). Espacio = reverb y delay.</p>`;
  },
  song() {
    const p = S.p, bars = M.songBars(p), secs = bars * 4 * 60 / p.bpm, sel = Math.min(S.secSel, p.song.length - 1);
    return head('Canción', 'De loop a tema completo') +
      `<div class="stat"><div>${fmtTime(secs)}<small>Duración</small></div><div>${bars}<small>Compases</small></div><div>${p.song.length}<small>Secciones</small></div></div>
      <div class="lbl">Estructura</div><div class="brush">${Object.entries(SONGS).map(([k, s]) => `<button data-act="songp" data-k="${k}">${s.n}</button>`).join('')}</div>
      <div class="lbl">Toca una sección para editarla</div>
      <div class="timeline" id="tl">${p.song.map((s, i) => `<button class="blk sec-${s.t} ${i === sel ? 'now' : ''}" style="width:${Math.max(58, s.b * 9)}px" data-act="secsel" data-i="${i}"><b>${SECTION[s.t].n}</b><small>${s.b} comp.</small></button>`).join('')}</div>
      ${p.song.length ? `<div class="lbl">Sección ${sel + 1}</div><div class="legend">${SECTION_ORDER.map(k => `<button class="sec-${k}" style="${p.song[sel].t === k ? 'outline:2px solid var(--ink);outline-offset:2px' : ''}" data-act="sectype" data-k="${k}">${SECTION[k].n}</button>`).join('')}</div>
      <div class="row" style="margin-top:8px">${[4, 8, 16].map(b => `<button class="btn ${p.song[sel].b === b ? 'pri' : ''}" data-act="secbars" data-b="${b}">${b}</button>`).join('')}<button class="btn" data-act="secmove" data-d="-1" aria-label="Mover a la izquierda">${I.left}</button><button class="btn" data-act="secmove" data-d="1" aria-label="Mover a la derecha">${I.right}</button><button class="btn" data-act="secdel" aria-label="Borrar sección">${I.trash}</button></div>` : ''}
      <div class="row" style="margin-top:10px"><button class="btn wide" data-act="secadd">${I.plus}Añadir sección</button><button class="btn pri wide" data-act="playsong">${I.play}Escuchar</button></div>
      <div class="row" style="margin-top:8px"><button class="btn hot wide" data-act="golive">${I.live}Tocar en directo y grabar la estructura</button></div>
      <div class="toggle" style="margin-top:8px"><b>Arreglo de productor<small>Verso más limpio para la voz, parón antes del estribillo y corte del 808</small></b><button class="sw ${p.arr ? 'on' : ''}" data-act="arrtog" aria-label="Arreglo de productor"></button></div>
      ${p.arr ? `<div class="lbl">Parón antes del estribillo</div><div class="brush">${[[2, '½ tiempo'], [4, '1 tiempo'], [8, '2 tiempos'], [16, '1 compás']].map(([v, n]) => `<button class="${p.arr.drop === v ? 'on' : ''}" data-act="arrdrop" data-v="${v}">${n}</button>`).join('')}</div>` : ''}
      <p class="note">Intro y outro con filtro que abre y cierra; el verso deja hueco a la voz; antes de cada estribillo hay subida, corte y golpe.</p>`;
  },
  export() {
    const p = S.p, ex = S.ex, secs = (ex.what === 'song' ? M.songBars(p) * 4 : 16) * 60 / p.bpm;
    const tog = (k, n, d) => `<div class="toggle"><b>${n}<small>${d}</small></b><button class="sw ${ex[k] ? 'on' : ''}" data-act="extog" data-k="${k}" aria-label="${n}"></button></div>`;
    return head('Exportar', 'WAV 24 bits, MP3, MIDI y vídeo para redes') +
      `<div class="seg" style="margin-bottom:6px"><button class="${ex.what === 'song' ? 'on' : ''}" data-act="exwhat" data-w="song">Canción · ${fmtTime(secs * (ex.what === 'song' ? 1 : M.songBars(p) / 4))}</button><button class="${ex.what === 'loop' ? 'on' : ''}" data-act="exwhat" data-w="loop">Loop 4 compases</button></div>
      ${tog('mix', 'Mezcla (WAV)', 'El beat masterizado, listo para escuchar o vender')}
      ${tog('mp3', 'MP3 320 kbps', 'Pesa 5 veces menos: para WhatsApp o mandárselo a un artista')}
      ${tog('stems', 'Stems (WAV por pista)', 'Cada pista por separado, sin master, para mezclar en FL')}
      ${tog('midi', 'MIDI multipista', 'Batería, 808, acordes y melodía para tus VST')}
      ${canVideo() ? tog('video', 'Vídeo vertical 9:16', (ex.what === 'song' ? `La subida y el estribillo (${fmtTime(vidSecs(p, 'song'))})` : `El loop dos veces (${fmtTime(vidSecs(p, 'loop'))})`) + ' animados, para Reels, TikTok o estados. Se graba en tiempo real') : ''}
      ${ex.busy ? `<div class="lbl"><span id="exlbl">${ex.vid ? 'Grabando vídeo… no salgas de la app' : 'Preparando…'}</span> <span id="expct">0%</span></div><div class="bar"><i id="exbar"></i></div>${ex.vid ? '<div id="vprev" class="vprev"></div>' : ''}` : ''}
      ${ex.files ? `<div class="files">${ex.files.map(f => `<div><b>${esc(f.name)}</b><span>${f.size < 1048576 ? Math.max(1, Math.round(f.size / 1024)) + ' KB' : (f.size / 1048576).toFixed(1) + ' MB'}</span></div>`).join('')}</div>
        <div class="row" style="margin-top:12px"><button class="btn hot wide" data-act="exshare">${I.share}Compartir / Guardar</button></div>` :
        `<div class="row" style="margin-top:12px"><button class="btn pri wide" data-act="exgo" ${ex.busy || !(ex.mix || ex.mp3 || ex.stems || ex.midi || ex.video) ? 'disabled' : ''}>Preparar archivos</button></div>`}
      <p class="note">Al compartir: «Guardar en Archivos» o AirDrop a tu ordenador y arrastra a FL Studio. El loop exportado empalma perfecto al repetirlo.</p>`;
  },
  lib() {
    const n = libCount(), cat = S.libCat, list = byCat(cat), imp = S.imp, r = S.impRes;
    const size = Object.values(USER).reduce((a, m) => a + (m.size || 0), 0);
    const inStudio = S.p && !$('#studio').hidden;
    let h = head('Mis sonidos', n ? `${n} sonidos · ${mb(size)} · solo en este iPhone` : 'Tus kits y 808, guardados solo en este iPhone', S.libBack);
    if (imp) h += `<div class="lbl">Importando… <span id="imppct">${imp.i}/${imp.n}</span></div><div class="bar"><i id="impbar" style="width:${imp.n ? imp.i / imp.n * 100 : 0}%"></i></div><p class="note" id="impname">${esc(imp.name)}</p>`;
    else h += `<label class="btn hot wide imp">${I.plus}Importar sonidos<input type="file" id="imp-in" multiple aria-label="Importar sonidos"></label>
      <p class="note">WAV, MP3, AIFF o un ZIP. Para una carpeta entera: en Archivos, mantén pulsada la carpeta → Comprimir, y elige el ZIP. Se ordenan solos, se igualan de volumen y los 808 se afinan al tono de cada beat.</p>`;
    if (r) h += `<div class="res"><b>${r.added ? `${r.added} sonidos añadidos` : 'No se añadió ningún sonido'}</b><small>${CATS.filter(c => r.cats[c]).map(c => `${CAT_NAMES[c]}: ${r.cats[c]}`).join(' · ')}${r.skipped ? `${r.added ? ' · ' : ''}${r.skipped} descartados (loops, FX o demasiado largos)` : ''}${r.dup ? ` · ${r.dup} ya estaban` : ''}${r.bad ? ` · ${r.bad} no se pudieron leer` : ''}</small></div>`;
    if (!n) return h;
    h += `<div class="toggle"><b>Usar en ideas nuevas<small>Los beats nuevos eligen kick, caja, hats, perc y 808 de aquí</small></b><button class="sw ${M.POOL.use ? 'on' : ''}" data-act="libuse" aria-label="Usar en ideas nuevas"></button></div>
      ${inStudio ? `<div class="row" style="margin:4px 0 12px"><button class="btn wide" data-act="libkit">${I.dice}Kit al azar de mis sonidos en este beat</button></div>` : ''}
      <div class="tabs">${CATS.map(c => `<button class="tab ${c === cat ? 'on' : ''}" style="--c:var(--${c})" data-act="libcat" data-c="${c}"><i></i>${CAT_NAMES[c]}<small>${byCat(c).length}</small></button>`).join('')}</div>
      <div class="list">${list.map(m => `<div class="item" style="--c:var(--${cat})"><button class="grow" data-act="libplay" data-id="${esc(m.id)}"><b>${esc(m.n)}<small>${cat === 'bass' || cat === 'inst' ? 'Nota ' + noteLbl(m) : m.dur.toFixed(2) + ' s'}${m.path ? ' · ' + esc(m.path.split('/').pop()) : ''}</small></b></button>${cat === 'bass' || cat === 'inst' ? `<select data-ur="${esc(m.id)}" aria-label="Nota">${M.NOTES.map((x, i) => `<option value="${i}" ${(((Math.round(m.root ?? (cat === 'inst' ? 60 : 36)) % 12) + 12) % 12) === i ? 'selected' : ''}>${x}</option>`).join('')}</select>` : ''}<select data-uc="${esc(m.id)}" aria-label="Categoría">${CATS.map(c => `<option value="${c}" ${c === m.cat ? 'selected' : ''}>${CAT_NAMES[c]}</option>`).join('')}<option value="del">Borrar…</option></select></div>`).join('') || '<p class="empty">Nada en esta categoría.</p>'}</div>
      <p class="note">Toca un sonido para escucharlo. Si alguno cayó en otra categoría, cámbialo en su menú. En los 808 puedes corregir la nota.</p>
      <div class="row" style="margin-top:12px"><button class="btn" data-act="libclear">${I.trash}Borrar todos</button></div>`;
    return h;
  },
  live() {
    const L = M.LIVE, rec = !!L.rec;
    return head('Directo', 'Toca una sección: entra en el compás siguiente') +
      `<div class="lpads">${SECTION_ORDER.map(k => `<button class="lpad sec-${k} ${L.cur === k ? 'now' : ''} ${L.next === k ? 'next' : ''}" data-act="live" data-k="${k}">${SECTION[k].n}</button>`).join('')}<button class="lpad cut" data-hold="cut">Parón<small>Mantén pulsado</small></button></div>
      <div class="row" style="margin-top:12px"><button class="btn ${rec ? 'pri' : 'hot'} wide" data-act="liverec">${rec ? I.stop + 'Parar y crear la canción' : I.rec + 'Grabar como canción'}</button></div>
      <p class="note">${rec ? 'Grabando: cada compás se guarda con la sección que suena.' : 'Antes de cada estribillo hay subida y parón solos. Al parar la grabación, lo que has tocado pasa a ser la estructura de la canción (con deshacer).'}</p>`;
  },
  name() {
    const vs = versions(S.p.id), dt = t => new Date(t).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    return head('Beat', 'Nombre y versiones') + `<input class="name-in" id="name-in" value="${esc(S.p.name)}" maxlength="40" autocomplete="off" enterkeyhint="done">
      <div class="row" style="margin-top:10px"><button class="btn pri wide" data-act="rename">Guardar</button><button class="btn" data-act="dup">${I.copy}Duplicar</button></div>
      <div class="lbl">Versiones <span>Fotos del beat a las que puedes volver</span></div>
      <div class="row"><button class="btn wide" data-act="vsave">${I.plus}Guardar esta versión</button></div>
      ${vs.length ? `<div class="list" style="margin-top:8px">${vs.map((v, i) => `<div class="item"><button class="grow" data-act="vload" data-i="${i}"><b>${esc(v.label)}<small>${dt(v.t)}</small></b></button><button class="ms" style="width:44px" data-act="vdel" data-i="${i}" aria-label="Borrar versión">✕</button></div>`).join('')}</div>` : '<p class="note">Aún no hay versiones. Al exportar se guarda una sola.</p>'}`;
  },
  projects() {
    const l = loadAll();
    const bk = `<div class="row" style="margin-top:12px"><button class="btn wide" data-act="backup">${I.share}Copia de seguridad</button><label class="btn wide imp">${I.folder}Restaurar<input type="file" id="restore-in" accept=".zip,application/zip" aria-label="Restaurar copia"></label></div>
      <p class="note">La copia guarda tus beats, versiones, gustos y sonidos importados en un ZIP. «Guardar en Archivos» para tenerla a salvo o pasarla a otro iPhone.</p>`;
    return head('Mis beats', l.length + (l.length === 1 ? ' guardado' : ' guardados') + ' en este iPhone') + bk + (l.length ? `<div class="list">${l.map(x => `<div class="item" style="--c:${G[x.genre].hue}"><button style="flex:1;text-align:left" data-act="load" data-id="${esc(x.id)}"><b>${esc(x.name)}<small>${G[x.genre].name} · ${M.NOTES[x.root]} ${M.SCALE_NAMES[x.scale].toLowerCase()} · ${x.bpm} BPM · ${new Date(x.updated).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}</small></b></button><button class="ms ${S.del === x.id ? 'on' : ''}" style="width:${S.del === x.id ? 86 : 44}px" data-act="delp" data-id="${esc(x.id)}" aria-label="Borrar">${S.del === x.id ? '¿Borrar?' : '✕'}</button></div>`).join('')}</div>` : '<p class="empty">Aún no hay beats guardados.</p>');
  },
};

function renderSheet(fresh) {
  const b = $('#sheet-body'), top = fresh ? 0 : b.scrollTop, rs = $('#mroll'), rl = rs ? rs.scrollLeft : null;
  b.innerHTML = SHEETS[S.sheet]();
  b.scrollTop = top;
  if (S.sheet === 'mel' && S.melTab !== 'play') setupRoll(rl);
  if (S.sheet === 'mel' && S.melTab === 'play') drawMini(-1);
  if (S.sheet === 'export' && S.ex.vcv && $('#vprev')) $('#vprev').appendChild(S.ex.vcv);
  lastStep = -1;
}

// ── Piano roll de la melodía ──
const CW = 34, RH = 26, ROWS = M.MEL_ROWS;
function setupRoll(scroll) {
  const p = S.p, keys = $('#mkeys'), cv = $('#mcv'), sc = $('#mroll');
  keys.innerHTML = Array.from({ length: ROWS }, (_, i) => { const r = ROWS - 1 - i, m = M.melMidi(p, r); return `<i class="${r % 7 === 0 ? 't' : ''}" style="height:${RH}px">${M.NOTES[m % 12]}${Math.floor(m / 12) - 1}</i>`; }).join('');
  const dpr = devicePixelRatio || 1; cv.width = 64 * CW * dpr; cv.height = ROWS * RH * dpr; cv.style.width = 64 * CW + 'px'; cv.style.height = ROWS * RH + 'px';
  if (scroll != null) sc.scrollLeft = scroll;
  drawRoll(-1);
}
function drawRoll(now) {
  const cv = $('#mcv'); if (!cv) return; const c = cv.getContext('2d'), dpr = devicePixelRatio || 1, p = S.p;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  const W = 64 * CW, H = ROWS * RH; c.fillStyle = '#0b0c0e'; c.fillRect(0, 0, W, H);
  for (let b = 0; b < 4; b++) { // tonos del acorde de cada compás
    const { d, x } = p.prog[b], cs = new Set([d, d + 2, d + 4].concat(x === '7' || x === '9' || x === '11' ? [d + 6] : []).map(v => v % 7));
    for (let r = 0; r < ROWS; r++) {
      const y = (ROWS - 1 - r) * RH;
      c.fillStyle = cs.has(r % 7) ? 'rgba(127,232,214,.07)' : (b % 2 ? '#101215' : '#0d0f12');
      c.fillRect(b * 16 * CW, y, 16 * CW, RH - 1);
    }
  }
  for (let s = 0; s <= 64; s++) { c.fillStyle = s % 16 === 0 ? '#3a404a' : s % 4 === 0 ? '#232830' : '#16191e'; c.fillRect(s * CW - (s % 16 === 0 ? 1 : 0), 0, s % 16 === 0 ? 2 : 1, H); }
  if (now >= 0) { c.fillStyle = 'rgba(238,241,244,.12)'; c.fillRect(now * CW, 0, CW, H); }
  c.fillStyle = '#7fe8d6';
  for (const n of p.mel.notes) {
    const x = n.t * CW + 2, y = (ROWS - 1 - n.r) * RH + 3, w = n.l * CW - 4, h = RH - 7;
    c.globalAlpha = .55 + n.v * .45; c.beginPath(); c.roundRect ? c.roundRect(x, y, w, h, 5) : c.rect(x, y, w, h); c.fill();
  }
  c.globalAlpha = 1; c.fillStyle = '#5d636d'; c.font = '700 11px Manrope, sans-serif';
  for (let b = 0; b < 4; b++) c.fillText(M.voicings(p)[b].name, b * 16 * CW + 6, H - 6);
}
// minimapa de la melodía (pestaña Tocar)
function drawMini(now) {
  const cv = $('#mini'); if (!cv) return; const dpr = devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight; if (!w) return;
  if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.fillStyle = '#0b0c0e'; c.fillRect(0, 0, w, h);
  const sw = w / 64, rh = h / ROWS;
  for (let b = 0; b < 4; b++) { c.fillStyle = b % 2 ? '#101215' : '#0d0f12'; c.fillRect(b * 16 * sw, 0, 16 * sw, h); }
  if (now >= 0) { c.fillStyle = 'rgba(238,241,244,.14)'; c.fillRect(now * sw, 0, Math.max(2, sw), h); }
  c.fillStyle = '#7fe8d6';
  for (const n of S.p.mel.notes) { c.globalAlpha = (HUM ? .2 : .55) + n.v * (HUM ? .1 : .45); c.fillRect(n.t * sw + 1, (ROWS - 1 - n.r) * rh + 1, Math.max(2, n.l * sw - 2), Math.max(2, rh - 2)); }
  c.globalAlpha = 1;
  if (HUM && HUM.k0 != null) { // lo que vas tarareando, en directo
    const H = HUM, p = S.p, row = r => M.melMidi(p, r), st = ((H.k0 % 64) + 64) % 64;
    if (H.oct == null && H.dots.length >= 12) { const ms = H.dots.map(d => d.m).sort((a, b) => a - b); H.oct = 12 * Math.round((row(7) - ms[ms.length >> 1]) / 12); }
    c.fillStyle = '#ff4a3d';
    for (const d of H.dots) {
      let m = d.m + (H.oct || 0); while (m < row(0) - 1) m += 12; while (m > row(ROWS - 1) + 1) m -= 12;
      let y = 0; for (let r = 0; r < ROWS - 1; r++) if (m >= row(r)) y = r + Math.min(1, (m - row(r)) / Math.max(1, row(r + 1) - row(r)));
      c.globalAlpha = .5 + .5 * Math.min(1, d.e * 12); c.beginPath(); c.arc(((st + d.s) % 64) * sw, (ROWS - 1 - y + .5) * rh, 2.2, 0, 7); c.fill();
    }
    c.globalAlpha = 1;
  }
}
function kbChord(bar) { // ilumina las notas del acorde que suena
  const { d, x } = S.p.prog[((bar % 4) + 4) % 4], cs = new Set([d, d + 2, d + 4].concat(x === '7' || x === '9' || x === '11' ? [d + 6] : []).map(v => v % 7));
  document.querySelectorAll('.kb [data-key]').forEach(k => k.classList.toggle('ct', cs.has(+k.dataset.key % 7)));
}
// teclado: mantener = nota sostenida; con grabación, se guarda cuantizada en el loop
const held = {};
function keyDown(el, id) {
  const r = +el.dataset.key, rel = E.holdNote('mel', M.melMidi(S.p, r));
  el.classList.add('down'); haptic();
  held[id] = { r, rel, el, pos: S.rec ? E.pos() : null };
}
function keyUp(id) {
  const h = held[id]; if (!h) return; delete held[id];
  h.rel(); h.el.classList.remove('down');
  if (!S.rec || h.pos == null) return;
  const end = E.pos(); if (end == null) return;
  const q = S.quant, st = Math.round(h.pos / q) * q, t = ((st % 64) + 64) % 64;
  const l = Math.min(64 - t, Math.max(q, Math.min(16, Math.round((end - h.pos) / q) * q)));
  const p = S.p, take = S.take || (S.take = new Set());
  p.mel.notes = p.mel.notes.filter(n => take.has(n) || !(n.t >= t && n.t < t + l));
  const n = { t, r: h.r, l, v: .9 }; take.add(n); p.mel.notes.push(n); p.mel.notes.sort((a, b) => a.t - b.t);
  E.setProject(p); save(); drawMini(-1);
}
document.addEventListener('pointerdown', e => { const k = e.target.closest && e.target.closest('[data-key]'); if (!k) return; e.preventDefault(); E.unlock(); keyDown(k, e.pointerId); });
['pointerup', 'pointercancel'].forEach(ev => document.addEventListener(ev, e => keyUp(e.pointerId)));
document.addEventListener('pointerdown', e => { const c = e.target.closest && e.target.closest('[data-hold="cut"]'); if (!c) return; e.preventDefault(); M.LIVE.cut = true; c.classList.add('down'); haptic(); });
['pointerup', 'pointercancel'].forEach(ev => document.addEventListener(ev, () => { if (M.LIVE.cut) { M.LIVE.cut = false; document.querySelectorAll('[data-hold="cut"]').forEach(c => c.classList.remove('down')); } }));
function recStart() {
  if (S.rec) return; S.rec = true; S.take = new Set();
  S.undo.push(JSON.stringify(S.p)); if (S.undo.length > 80) S.undo.shift(); S.redo = [];
  if (!E.playing) { E.play(S.p, S.mode === 'live' ? 'loop' : S.mode); renderPlay(); }
}
function recStop() { if (!S.rec) return; S.rec = false; S.take = null; renderStudio(); }
// ── Tararear → melodía ──
let HUM = null;
function humLabel() {
  const H = HUM; if (!H) return 'Tararear una melodía';
  if (H.phase === 'mic') return 'Abriendo el micro…';
  const ps = E.pos(); if (H.k0 == null || ps == null) return 'Prepárate…';
  if (ps < H.k0) return `Prepárate… ${Math.max(1, Math.ceil((H.k0 - ps) / 4))}`;
  return `Compás ${Math.min(4, Math.floor((ps - H.k0) / 16) + 1)}/4 · toca para terminar`;
}
const humTake = () => { const h = S.humTake; return h && h.p === S.p && h.notes.every(n => S.p.mel.notes.includes(n)) ? h : null; };
function renderHum() { const l = $('#humlbl'), b = $('#humbtn'); if (l) l.textContent = humLabel(); if (b) b.classList.toggle('hot', !!HUM); }
async function humStart() {
  if (HUM) return;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { toast('Este navegador no deja usar el micro'); return; }
  if (S.rec) recStop();
  E.unlock(); E.micSession(true);
  const p = S.p, H = HUM = { phase: 'mic', frames: [], dots: [], k0: null, oct: null, stop: null, undo: JSON.stringify(p) };
  renderHum();
  try {
    await E.wlp;
    H.tr = new PitchTrack(E.ctx.sampleRate);
    H.lat = (E.ctx.outputLatency || E.ctx.baseLatency || 0) + .015;
    H.stop = await openMic(E.ctx, (d, t) => humChunk(H, d, t));
  } catch (e) {
    console.warn(e); if (HUM === H) HUM = null; E.micSession(false); E.unlock(); renderHum();
    toast(e && e.name === 'NotAllowedError' ? 'Sin permiso para el micro: actívalo en Ajustes › Apps › Safari › Micrófono' : 'No se pudo abrir el micro');
    return;
  }
  if (HUM !== H) { H.stop(); return; }
  if (!E.playing) { E.play(p, S.mode === 'live' ? 'loop' : S.mode); renderPlay(); H.k0 = 16; }
  if (E.g && E.g.tr.mel) E.g.tr.mel.vol.gain.setTargetAtTime(0, E.ctx.currentTime, .03); // la melodía vieja calla mientras tarareas
  H.phase = 'wait'; renderHum(); haptic();
}
function humChunk(H, d, t) {
  if (HUM !== H || H.phase === 'mic' || !E.playing) return;
  const fr = H.tr.push(d, t);
  if (H.k0 == null) { const ps = E.pos(); if (ps == null) return; let k0 = (Math.floor(ps / 16) + 1) * 16; if (k0 - ps < 4) k0 += 16; H.k0 = k0; }
  for (const f of fr) {
    const st = E.posAt(f.t - H.lat); if (st == null) continue;
    const s = st - H.k0; if (s < -.3) continue;
    if (s >= 63.7) { humFinish(); return; }
    if (H.phase !== 'rec') { H.phase = 'rec'; haptic(); }
    H.frames.push({ s, f: f.f, c: f.c, e: f.e });
    if (f.f > 70 && f.f < 1400 && f.e > .003) H.dots.push({ s, m: 69 + 12 * Math.log2(f.f / 440), e: f.e });
  }
}
function humFinish(cancel) {
  const H = HUM; if (!H) return; HUM = null;
  try { H.stop && H.stop(); } catch (e) { }
  E.micSession(false); E.unlock(); E.mix(S.p);
  const done = () => { renderHum(); if (S.sheet === 'mel' && S.melTab === 'play') drawMini(-1); };
  if (cancel || H.k0 == null || !H.frames.length) { done(); if (!cancel) toast('Tararear cancelado'); return; }
  const p = S.p, st = ((H.k0 % 64) + 64) % 64, len = Math.min(64, Math.ceil(Math.max(...H.frames.map(f => f.s)) + .3));
  const pcs = new Set(M.SCALES[p.scale].map(x => (x + p.root) % 12));
  const r = humNotes(H.frames, { len, quant: S.quant, row: i => M.melMidi(p, i), rows: M.MEL_ROWS, pcs, start: st });
  if (!r.notes.length) { done(); toast('No te he oído bien: acércate al micro o usa auriculares'); return; }
  S.undo.push(H.undo); if (S.undo.length > 80) S.undo.shift(); S.redo = [];
  p.mel.notes = p.mel.notes.filter(n => ((n.t - st + 64) % 64) >= len).concat(r.notes).sort((a, b) => a.t - b.t);
  S.humTake = { p, notes: r.notes };
  if (S.gen) S.gen.dirty = true;
  E.setProject(p); save(); renderStudio(); if (S.sheet === 'mel') renderSheet(); done();
  toast(`Melodía creada: ${r.notes.length} notas${r.shift ? ', pasada a ' + keyName(p) : ''}`);
}
// directo
function startLive() { if (E.playing) E.stop(); S.mode = 'live'; M.liveReset('intro'); E.play(S.p, 'live'); renderPlay(); }
function liveFinish() {
  const L = M.LIVE, r = L.rec, o = L.recFrom % 4; L.rec = null; if (!r) return;
  const segs = []; for (const t of r) { const l = segs[segs.length - 1]; if (l && l.t === t) l.b++; else segs.push({ t, b: 1 }); }
  if (r.length < 2) { toast('Muy corto: toca al menos dos compases'); return; }
  // la grabación empezó en el compás o de la progresión: se rota todo para que la canción suene igual que en directo
  edit(p => { p.song = segs; if (o) M.rotateBars(p, o); }); S.secSel = 0; toast(`Canción creada: ${r.length} compases, ${segs.length} secciones`);
}
function rollTap(e) {
  const cv = $('#mcv'), r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
  const step = Math.floor(x / CW), row = ROWS - 1 - Math.floor(y / RH);
  if (step < 0 || step > 63 || row < 0 || row >= ROWS) return;
  const hit = S.p.mel.notes.find(n => n.r === row && step >= n.t && step < n.t + n.l);
  edit(p => {
    if (hit) p.mel.notes = p.mel.notes.filter(n => n !== p.mel.notes.find(m => m.r === hit.r && m.t === hit.t));
    else {
      const l = Math.min(S.brush.len, 64 - step);
      p.mel.notes = p.mel.notes.filter(n => !(n.r === row && n.t < step + l && n.t + n.l > step));
      p.mel.notes.push({ t: step, r: row, l, v: .9 }); p.mel.notes.sort((a, b) => a.t - b.t);
      if (!E.playing) E.previewNote('mel', M.melMidi(p, row), Math.max(2, l));
    }
  });
  haptic();
}

// ── Núcleo (visualización circular) ──
const COL = { kick: '#ff4a3d', snare: '#f1ede4', hat: '#9fdcff', open: '#73a9ff', perc: '#b9d6c3', bass: '#ff9440', chords: '#e3c78f', mel: '#7fe8d6' };
let pulse = 0, kicks = [], lastStep = -1, rot = 0;
E.onkick = t => kicks.push(t);
function drawCore(cv, p, pos, home) {
  const dpr = devicePixelRatio || 1, w = cv.clientWidth; if (!w) return;
  if (cv.width !== Math.round(w * dpr)) { cv.width = cv.height = Math.round(w * dpr); }
  const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, w);
  const cx = w / 2, R = w / 2 - 4, r0 = w * .2, gap = (R - r0) / 8;
  // corazón
  const glow = c.createRadialGradient(cx, cx, 0, cx, cx, r0 * 1.6);
  glow.addColorStop(0, `rgba(255,74,61,${.1 + pulse * .5})`); glow.addColorStop(1, 'rgba(255,74,61,0)');
  c.fillStyle = glow; c.beginPath(); c.arc(cx, cx, r0 * 1.6, 0, 7); c.fill();
  const bar = pos == null ? 0 : Math.floor(pos / 16) % 4, sp = pos == null ? -1 : pos % 16;
  const ang = s => -Math.PI / 2 + s / 16 * Math.PI * 2 + (home ? rot : 0);
  TR.forEach((t, i) => {
    const r = r0 + gap * (i + .5), col = COL[t], off = p.mix && (p.mix[t].m || (TR.some(x => p.mix[x].s) && !p.mix[t].s));
    c.strokeStyle = 'rgba(255,255,255,.05)'; c.lineWidth = 1; c.beginPath(); c.arc(cx, cx, r, 0, 7); c.stroke();
    c.globalAlpha = off ? .18 : 1;
    const dot = (s, size, a = 1) => { const x = cx + Math.cos(ang(s)) * r, y = cx + Math.sin(ang(s)) * r; c.globalAlpha = (off ? .18 : 1) * a; c.fillStyle = col; c.beginPath(); c.arc(x, y, size, 0, 7); c.fill(); };
    if (LANES.includes(t)) p.drums[t].steps.forEach((v, s) => {
      if (!v) return; const hot = s === sp;
      if (v >= 3) { const h = M.hitsOf(v); for (let k = 0; k < h; k++) dot(s + k / h * (v === 6 ? 1.7 : .8), gap * .14 * (hot ? 1.6 : 1)); }
      else dot(s, gap * (v === 2 ? .17 : .27) * (hot ? 1.7 : 1), hot ? 1 : .85);
    });
    else if (t === 'bass') p.bass.steps.forEach((n, s) => { if (n) dot(s, gap * .27 * (s === sp ? 1.7 : 1), s === sp ? 1 : .85); });
    else {
      const arcs = [];
      if (t === 'mel') p.mel.notes.forEach(n => { if (Math.floor(n.t / 16) === bar) arcs.push([n.t % 16, n.l, (n.r - 7) * gap * .05]); });
      else { const st = CHORD_STYLES[p.chords.style] || CHORD_STYLES.pad; (st.ev || st.strum || [[0, 16]]).forEach(([s, l]) => arcs.push([s, l, 0])); if (st.arp) for (let s = 0; s < 16; s += st.arp) arcs.push([s, st.arp * .8, 0]); }
      c.strokeStyle = col; c.lineCap = 'round';
      for (const [s, l, dr] of arcs) {
        const hot = sp >= s && sp < s + l;
        c.globalAlpha = (off ? .18 : 1) * (hot ? 1 : .6); c.lineWidth = gap * (hot ? .5 : .34);
        c.beginPath(); c.arc(cx, cx, r + dr, ang(s) + .04, ang(s + Math.min(l, 16 - s)) - .04); c.stroke();
      }
    }
    c.globalAlpha = 1;
  });
  if (pos != null && !home) { // cabezal
    const a = ang(sp + frac);
    c.strokeStyle = 'rgba(238,241,244,.75)'; c.lineWidth = 2; c.beginPath(); c.moveTo(cx + Math.cos(a) * r0 * .9, cx + Math.sin(a) * r0 * .9); c.lineTo(cx + Math.cos(a) * R, cx + Math.sin(a) * R); c.stroke();
    for (let k = 1; k < 14; k++) { const b = a - k * .022; c.globalAlpha = .16 * (1 - k / 14); c.beginPath(); c.moveTo(cx + Math.cos(b) * r0 * .9, cx + Math.sin(b) * r0 * .9); c.lineTo(cx + Math.cos(b) * R, cx + Math.sin(b) * R); c.stroke(); }
    c.globalAlpha = 1;
  }
}
let frac = 0, heroP = null;
function frame() {
  requestAnimationFrame(frame);
  const ctx = E.ctx, now = E.now();
  if (ctx) { while (kicks.length && kicks[0] <= ctx.currentTime - (ctx.outputLatency || 0)) { kicks.shift(); pulse = 1; } }
  pulse *= .9;
  if (!$('#home').hidden) {
    const hc = $('#hero-c'); if (!hc) return;
    if (!heroP) heroP = M.newProject('trap');
    rot += .0016; drawCore(hc, heroP, null, true); return;
  }
  if (!S.p) return;
  const cv = $('#core-c');
  const pos = now ? now.k : null;
  if (now) frac = Math.min(1, Math.max(0, (ctx.currentTime - (ctx.outputLatency || 0) - now.t) / (60 / S.p.bpm / 4)));
  if (cv) drawCore(cv, S.p, pos, false);
  const step = pos == null ? -1 : pos;
  if (step !== lastStep) { lastStep = step; onStep(step); }
}
function onStep(k) {
  const s = k < 0 ? -1 : k % 16, bar = k < 0 ? -1 : Math.floor(k / 16);
  document.querySelectorAll('.strip i.now, .cstrip i.now, .pad.now, .cpad.now').forEach(e => e.classList.remove('now'));
  if (k >= 0) {
    document.querySelectorAll('.lanes .strip').forEach(st => st.children[s] && st.children[s].classList.add('now'));
    document.querySelectorAll('.lanes .cstrip').forEach(st => st.children[bar % 4] && st.children[bar % 4].classList.add('now'));
    const u = $('.lanes .mstrip u'); if (u) { u.hidden = false; u.style.left = ((bar % 4) * 16 + s) / 64 * 100 + '%'; }
  } else { const u = $('.lanes .mstrip u'); if (u) u.hidden = true; }
  if (S.sheet === 'drums' || S.sheet === 'bass') { const pads = document.querySelectorAll('.pads .pad'); if (k >= 0 && pads[s]) pads[s].classList.add('now'); }
  if (S.sheet === 'chords' && k >= 0) { const c = document.querySelectorAll('.cpad')[bar % 4]; if (c) c.classList.add('now'); }
  if (S.sheet === 'mel' && S.melTab !== 'play') drawRoll(k < 0 ? -1 : (bar % 4) * 16 + s);
  if (S.sheet === 'mel' && S.melTab === 'play') { drawMini(k < 0 ? -1 : (bar % 4) * 16 + s); if (s <= 0) kbChord(Math.max(0, bar)); if (HUM && s % 4 === 0) renderHum(); }
  if (S.sheet === 'live' && s <= 0) { const L = M.LIVE; document.querySelectorAll('.lpad[data-k]').forEach(b => { b.classList.toggle('now', b.dataset.k === L.cur); b.classList.toggle('next', b.dataset.k === L.next); }); }
  const sub = $('#sub');
  if (sub) {
    if (k >= 0 && E.mode === 'song') { const sec = M.sectionAt(S.p, bar, 'song'); if (sec) sub.textContent = `${SECTION[sec.t].n} · compás ${bar - sec.start + 1}/${sec.b}`; }
    else if (k >= 0 && E.mode === 'live') sub.textContent = `En directo · ${SECTION[M.LIVE.cur].n}${M.LIVE.next ? ' → ' + SECTION[M.LIVE.next].n : ''}${M.LIVE.rec ? ' · grabando' : ''}`;
    else sub.textContent = subLine(S.p);
  }
  if (S.sheet === 'song' && k >= 0) { const sec = M.sectionAt(S.p, bar, 'song'); document.querySelectorAll('.blk').forEach((b, i) => b.classList.toggle('now', E.mode === 'song' ? sec && i === sec.i : i === S.secSel)); }
}

// ── Historial por pista: desliza ← para otra idea, → para volver a la anterior ──
const laneSnap = (p, t) => JSON.stringify(LANES.includes(t) ? [p.drums[t].steps, p.vmap && p.vmap[t]] : t === 'bass' ? [p.bass.steps, p.vmap && p.vmap.bass] : t === 'chords' ? [p.prog, p.chords.style] : [p.mel.notes]);
function laneLoad(p, t, j) {
  const v = JSON.parse(j);
  if (LANES.includes(t) || t === 'bass') { (t === 'bass' ? p.bass : p.drums[t]).steps = v[0]; if (p.vmap) { if (v[1]) p.vmap[t] = v[1]; else delete p.vmap[t]; } }
  else if (t === 'chords') { p.prog = v[0]; p.chords.style = v[1]; }
  else p.mel.notes = v[0];
}
function rollLane(p, t) { if (LANES.includes(t)) M.rollDrum(p, t, true); else if (t === 'bass') M.rollBass(p, true); else if (t === 'chords') M.rollProg(p); else M.rollMel(p, true); }
function laneNav(t, dir) {
  const h = S.hist[t] = S.hist[t] || { list: [], i: -1 }, cur = laneSnap(S.p, t);
  if (h.list[h.i] !== cur) { h.list = h.list.slice(0, h.i + 1); h.list.push(cur); h.i = h.list.length - 1; }
  if (dir < 0) {
    if (h.i <= 0) { toast('Es la primera idea de esta pista'); return; }
    h.i--; S.anim = { t, d: 'r' }; edit(p => laneLoad(p, t, h.list[h.i]), true);
  } else if (h.i < h.list.length - 1) { h.i++; S.anim = { t, d: 'l' }; edit(p => laneLoad(p, t, h.list[h.i]), true); }
  else {
    S.anim = { t, d: 'l' }; edit(p => rollLane(p, t), true);
    h.list.push(laneSnap(S.p, t)); h.i++; if (h.list.length > 30) { h.list.shift(); h.i--; }
  }
  haptic();
  let hint = ''; try { if (!localStorage.getItem(KEY + '.swipe')) { hint = ' · desliza la pista → para volver'; if (h.i >= 2) localStorage.setItem(KEY + '.swipe', '1'); } } catch (e) { }
  toast(`${LANE_NAMES[t]} · idea ${h.i + 1} de ${h.list.length}${hint}`);
}
let sw0 = null;
document.addEventListener('pointerdown', e => { const m = e.target.closest && e.target.closest('.lane-main'); sw0 = m ? { x: e.clientX, y: e.clientY, el: m, t: m.dataset.t, id: e.pointerId, on: false } : null; }, { passive: true });
document.addEventListener('pointermove', e => {
  if (!sw0 || e.pointerId !== sw0.id) return;
  const dx = e.clientX - sw0.x, dy = e.clientY - sw0.y;
  if (!sw0.on && Math.abs(dy) > 14 && Math.abs(dy) > Math.abs(dx)) { sw0 = null; return; }
  if (!sw0.on && Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.4) sw0.on = true;
  if (sw0.on) { sw0.el.style.transform = `translateX(${Math.max(-90, Math.min(90, dx * .5))}px)`; sw0.el.style.opacity = 1 - Math.min(.5, Math.abs(dx) / 300); }
}, { passive: true });
document.addEventListener('pointerup', e => {
  if (!sw0 || e.pointerId !== sw0.id) return;
  const s = sw0, dx = e.clientX - s.x; sw0 = null;
  if (!s.on) return;
  s.el.style.transform = s.el.style.opacity = ''; S.swipeT = Date.now();
  if (Math.abs(dx) > 56) laneNav(s.t, dx < 0 ? 1 : -1);
});
document.addEventListener('pointercancel', () => { if (sw0 && sw0.on) sw0.el.style.transform = sw0.el.style.opacity = ''; sw0 = null; });
const unvar = (p, t, i) => { const m = p.vmap && p.vmap[t]; if (!m) return; for (const b in m) { m[b] = m[b].filter(o => o[0] !== i); if (!m[b].length) delete m[b]; } };
const fresh = () => { S.gen = { t: Date.now(), dirty: false }; };

// ── Transporte ──
function play(fromSong) {
  if (E.playing) { if (HUM) humFinish(); E.stop(); if (S.rec) recStop(); if (M.LIVE.rec) liveFinish(); }
  else if (S.mode === 'live') startLive();
  else { E.play(S.p, S.mode); }
  renderPlay();
}
function renderPlay() { const b = $('.play'); if (b) { b.classList.toggle('on', E.playing); b.innerHTML = E.playing ? I.stop : I.play; b.setAttribute('aria-label', E.playing ? 'Parar' : 'Reproducir'); } }
E.onend = () => { renderPlay(); lastStep = -2; };

// ── Exportación ──
const STEM = { kick: 'Kick', snare: 'Caja', hat: 'HiHat', open: 'OpenHat', perc: 'Perc', bass: '808', chords: 'Acordes', mel: 'Melodia', fx: 'FX' };
const slug = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w]+/g, '_').replace(/^_|_$/g, '');
async function doExport() {
  const ex = S.ex; ex.busy = true; ex.files = null; renderSheet();
  const p = JSON.parse(JSON.stringify(S.p)), mode = ex.what;
  const base = `${slug(p.name)}_${p.bpm}bpm_${keyShort(p)}${mode === 'loop' ? '_loop' : ''}`;
  const jobs = [];
  if (ex.mix || ex.mp3 || ex.video) jobs.push(null);
  if (ex.stems) {
    const has = t => LANES.includes(t) ? p.drums[t].steps.some(Boolean) : t === 'bass' ? p.bass.steps.some(Boolean) : t === 'mel' ? p.mel.notes.length : true;
    TR.filter(t => !p.mix[t].m && has(t)).forEach(t => jobs.push(t));
    if (mode === 'song' || p.vinyl > 0) jobs.push('fx');
  }
  let mixR = null;
  const files = [], prog = x => { const b = $('#exbar'), t = $('#expct'); if (b) b.style.width = Math.round(x * 100) + '%'; if (t) t.textContent = Math.round(x * 100) + '%'; };
  try {
    if (E.playing) { E.stop(); renderPlay(); }
    for (let i = 0; i < jobs.length; i++) {
      const only = jobs[i];
      prog(i / (jobs.length || 1));
      const r = await E.render(p, mode, { only: only || undefined, progress: x => prog((i + x) / jobs.length) });
      prog((i + .9) / jobs.length);
      if (!only) mixR = r;
      if (only || ex.mix) files.push(new File([wav(r.L, r.R, r.sr, 24)], `${base}${only ? '_' + STEM[only] : ''}.wav`, { type: 'audio/wav' }));
      await new Promise(r => setTimeout(r, 0));
    }
    if (ex.mp3) files.splice(ex.mix ? 1 : 0, 0, new File([await mp3(mixR.L, mixR.R, mixR.sr, { TIT2: p.name, TBPM: String(p.bpm), TKEY: keyShort(p).replace('s', '#'), TSSE: 'Latido' })], base + '.mp3', { type: 'audio/mpeg' }));
    if (ex.midi) files.push(new File([midi(p, mode)], base + '.mid', { type: 'audio/midi' }));
    if (ex.video) {
      ex.vid = true; renderSheet(); prog(0);
      const v = await makeVideo({
        ctx: E.ctx, p, mode, L: mixR.L, R: mixR.R, sr: mixR.sr, title: p.name, sub: subLine(p),
        mount: cv => { ex.vcv = cv; const m = $('#vprev'); if (m) m.appendChild(cv); },
        onprog: (x, t, d) => { prog(x); const e = $('#expct'); if (e) e.textContent = fmtTime(t) + ' / ' + fmtTime(d); },
      });
      files.push(new File([v.blob], `${base}_video.${v.ext}`, { type: v.type }));
    }
    ex.files = files; toast('Listo: toca Compartir'); TS.kept(p); saveVersion(p, 'Exportado');
  } catch (e) { console.error(e); toast('No se pudo exportar: ' + (e.message || e)); }
  ex.busy = false; ex.vid = false; ex.vcv = null; if (S.sheet === 'export') renderSheet();
}

// ── Acciones ──
const A = {
  async new(el) {
    E.unlock(); haptic(); if (E.playing) E.stop(); S.mode = 'loop'; open(M.newProject(el.dataset.g)); fresh(); await E.ready(S.p); E.play(S.p, 'loop'); renderPlay(); saveNow();
    try { if (!localStorage.getItem(KEY + '.tip3')) { localStorage.setItem(KEY + '.tip3', '1'); setTimeout(() => toast('Consejo: desliza una pista ← para otra idea y → para volver'), 2600); } } catch (e) { }
  },
  resume(el) { const x = loadAll().find(p => p.id === el.dataset.id); if (x) { E.unlock(); open(x); } },
  home() { if (E.playing) E.stop(); saveNow(); closeSheet(); $('#studio').hidden = true; $('#home').hidden = false; renderHome(); },
  play() { play(); haptic(); },
  mode(el) { if (M.LIVE.rec) liveFinish(); const wasLive = S.mode === 'live'; S.mode = el.dataset.m; const was = E.playing; if (was) E.stop(); renderStudio(); if (was) { E.play(S.p, S.mode); renderPlay(); } else if (wasLive) renderPlay(); },
  playsong() { S.mode = 'song'; if (E.playing) E.stop(); E.play(S.p, 'song'); closeSheet(); renderStudio(); renderPlay(); },
  roll(el) { laneNav(el.dataset.t, 1); },
  rollall() {
    const g0 = S.gen; if (g0 && !g0.dirty && Date.now() - g0.t < 12000 && !S.p.liked) TS.reject(S.p); // descartada en segundos: aprende
    edit(p => { M.rollAll(p); p.liked = false; }, true); fresh(); S.hist = {}; haptic(); toast('Idea nueva: ' + S.p.name);
  },
  like() {
    const p = S.p; p.liked = !p.liked; haptic();
    if (p.liked) { TS.like(p); toast('Anotado: las próximas ideas irán más por aquí'); } else { TS.unlike(p); toast('Quitado'); }
    save(); renderStudio(); if (p.liked) { const h = $('.heart'); if (h) h.classList.add('pop'); }
  },
  sub(el) {
    const id = el.dataset.s; if (id === S.p.sub) return;
    E.unlock(); haptic(); edit(p => M.setSub(p, id), true); fresh(); S.hist = {}; E.ready(S.p);
    toast(`Vibe: ${genreLbl(S.p)} · ${S.p.bpm} BPM`);
  },
  steer(el) {
    const k = el.dataset.k, n = { dark: 'Más oscuro', energy: 'Más energía', simple: 'Más simple', dirty: 'Más sucio' }[k]; let m = '';
    edit(p => { m = M.steer(p, k); }, true); haptic(); toast(n + (m ? ': ' + m : ''));
  },
  varytog() { edit(p => { p.vary = !p.vary; if (p.vary && (!p.vmap || !Object.keys(p.vmap).length)) M.rollVarAll(p); }); },
  humtog() { edit(p => { p.hum = !p.hum; }); },
  arrtog() { edit(p => { p.arr = p.arr ? null : { drop: 4, stop: true }; }); },
  arrdrop(el) { edit(p => { p.arr.drop = +el.dataset.v; }); },
  mute(el) { const t = el.dataset.t; S.p.mix[t].m = !S.p.mix[t].m; after(); },
  solo(el) { const t = el.dataset.t; S.p.mix[t].s = !S.p.mix[t].s; after(); },
  undo() { undo(); },
  redo() { redo(); },
  meltab(el) { S.melTab = el.dataset.v; if (S.rec) recStop(); if (HUM) humFinish(HUM.phase !== 'rec'); renderSheet(true); if (S.melTab === 'play') kbChord(E.now() ? Math.floor(E.now().k / 16) : 0); },
  hum() { if (!HUM) humStart(); else humFinish(HUM.phase !== 'rec'); },
  humnudge(el) {
    const h = humTake(); if (!h) return; const d = +el.dataset.d, p = S.p;
    S.undo.push(JSON.stringify(p)); if (S.undo.length > 80) S.undo.shift(); S.redo = [];
    for (const n of h.notes) { n.t = (n.t + d + 64) % 64; n.l = Math.min(n.l, 64 - n.t); }
    p.mel.notes.sort((a, b) => a.t - b.t); E.setProject(p); save(); drawMini(-1); haptic();
  },
  melrec() { if (HUM) humFinish(true); if (S.rec) recStop(); else recStart(); renderSheet(); toast(S.rec ? 'Grabando: toca encima del loop' : 'Grabación guardada'); },
  quant(el) { S.quant = +el.dataset.v; renderSheet(); },
  golive() { closeSheet(); startLive(); renderStudio(); openSheet('live'); haptic(); },
  live(el) { E.unlock(); if (!E.playing || E.mode !== 'live') startLive(); M.liveQueue(el.dataset.k, E.k); haptic(); renderSheet(); },
  liverec() {
    const L = M.LIVE;
    if (L.rec) { liveFinish(); renderSheet(); return; }
    if (!E.playing || E.mode !== 'live') startLive();
    L.recFrom = Math.floor(E.k / 16) + (E.k % 16 ? 1 : 0); L.rec = [];
    toast('Grabando desde el próximo compás'); haptic(); renderSheet();
  },
  fav(el) {
    const t = S.pick, id = el.dataset.id, c = favCat(t), F = favs(), l = F[c] = F[c] || [], i = l.indexOf(id);
    if (i >= 0) l.splice(i, 1); else l.unshift(id);
    try { localStorage.setItem(KEY + '.fav', JSON.stringify(F)); } catch (e) { }
    for (const tr of c === 'inst' ? ['chords', 'mel'] : [t]) TS.bump('s:' + tr + ':' + id, i >= 0 ? -1.5 : 1.5);
    haptic(); renderSheet();
  },
  vsave() { if (saveVersion(S.p, 'Versión ' + (versions(S.p.id).length + 1))) { toast('Versión guardada'); renderSheet(); } },
  vload(el) { const v = versions(S.p.id)[+el.dataset.i]; if (!v) return; edit(p => { const q = JSON.parse(v.p); for (const k of Object.keys(p)) delete p[k]; Object.assign(p, q); }, true); toast('Has vuelto a «' + v.label + '»'); },
  vdel(el) { const l = versions(S.p.id); l.splice(+el.dataset.i, 1); try { localStorage.setItem(VKEY(S.p.id), JSON.stringify(l)); } catch (e) { } renderSheet(); },
  async backup() {
    toast('Preparando la copia…');
    try {
      const enc = new TextEncoder(), files = [], sounds = [], vers = {}, list = loadAll();
      for (const m of Object.values(USER)) { const b = await getBytes(m.id); if (b) { const f = 'sonidos/' + m.id.replace(/[^\w]/g, '_') + '.bin'; files.push({ name: f, data: new Uint8Array(b) }); sounds.push({ m, f }); } }
      for (const p of list) { const v = versions(p.id); if (v.length) vers[p.id] = v; }
      const data = { app: 'latido', v: 1, date: Date.now(), projects: list, versions: vers, taste: TS.dump(), fav: favs(), libuse: M.POOL.use, sounds };
      files.unshift({ name: 'latido.json', data: enc.encode(JSON.stringify(data)) });
      const f = new File([makeZip(files)], `Latido-copia-${new Date().toISOString().slice(0, 10)}.zip`, { type: 'application/zip' });
      const r = await share([f], 'Copia de Latido'); if (r === 'download') toast('Descargando la copia…');
    } catch (e) { console.error(e); toast('No se pudo crear la copia'); }
  },
  async dlall() {
    if (S.dl) return;
    const urls = [...new Set(Object.values(SND).flatMap(m => m.f))].map(f => new URL(`assets/snd/${f}`, location.href).href);
    S.dl = { i: 0, n: urls.length }; renderHome();
    let bad = 0;
    try {
      const c = await caches.open('latido-snd'); let next = 0;
      const upd = () => { const b = $('#dlall span'); if (b) b.textContent = `Descargando… ${S.dl.i}/${S.dl.n}`; };
      await Promise.all([0, 1, 2, 3].map(async () => { while (next < urls.length) { const u = urls[next++]; try { if (!(await c.match(u))) { const r = await fetch(u); if (r.ok) await c.put(u, r); else bad++; } } catch (e) { bad++; } S.dl.i++; upd(); } }));
    } catch (e) { bad = -1; }
    S.dl = null; renderHome(); toast(bad ? 'Algunos sonidos no se pudieron descargar: inténtalo con conexión' : 'Listo: todos los sonidos funcionan sin conexión');
  },
  edit(el) { const t = el.dataset.t; if (LANES.includes(t)) { S.lane = t; openSheet('drums'); } else openSheet(t); },
  sheet(el) { const s = el.dataset.s; if (s === 'export') S.ex.files = null; openSheet(s); },
  close() { closeSheet(); },
  lane(el) { S.lane = el.dataset.l; renderSheet(); if (!E.playing) E.previewDrum(S.lane); },
  brush(el) { const k = el.dataset.k, v = el.dataset.v; S.brush[k] = v === 'g' ? 'g' : +v; renderSheet(); },
  pad(el) {
    const i = +el.dataset.i, l = S.lane, cur = S.p.drums[l].steps[i], b = S.brush.drum, nv = cur === b ? 0 : b;
    edit(p => { p.drums[l].steps[i] = nv; unvar(p, l, i); }); haptic();
    if (nv && !E.playing) E.previewDrum(l, nv);
  },
  bpad(el) {
    const i = +el.dataset.i, b = S.brush.bass, cur = S.p.bass.steps[i];
    if (b === 'g') { if (!cur) { toast('Pon antes una nota en ese paso'); return; } edit(p => { p.bass.steps[i].s = !cur.s; unvar(p, 'bass', i); }); haptic(); return; }
    edit(p => { p.bass.steps[i] = cur && cur.r === b ? 0 : { r: b, s: cur ? cur.s : false }; unvar(p, 'bass', i); }); haptic();
    if (!E.playing && !(cur && cur.r === b)) E.previewBass(M.bassMidi(S.p, 0, b));
  },
  clear(el) { const t = el.dataset.t; edit(p => { if (p.vmap) delete p.vmap[t]; if (LANES.includes(t)) p.drums[t].steps = Array(16).fill(0); else if (t === 'bass') p.bass.steps = Array(16).fill(0); else p.mel.notes = []; }); },
  pick(el) { S.pick = el.dataset.t; openSheet('pick'); },
  async setsnd(el) { const t = S.pick, id = el.dataset.id; E.unlock(); if (id.startsWith('u:')) await E.loadUser(id); edit(p => setRef(p, t, { id }), true); await E.ready(S.p); preview(t); },
  lib() { S.libBack = null; S.impRes = null; openSheet('lib'); },
  openlib(el) { S.libCat = el.dataset.c; S.libBack = 'pick'; S.impRes = null; openSheet('lib'); },
  libcat(el) { S.libCat = el.dataset.c; renderSheet(); },
  libplay(el) { E.previewUser(el.dataset.id); haptic(); },
  libuse() { M.POOL.use = !M.POOL.use; try { localStorage.setItem(KEY + '.libuse', M.POOL.use ? '1' : '0'); } catch (e) { } renderSheet(); },
  async libkit() {
    E.unlock(); const pick = {};
    for (const l of [...LANES, 'bass']) { const a = M.POOL[l]; if (a.length) pick[l] = a[Math.floor(Math.random() * a.length)].id; }
    if (!Object.keys(pick).length) return;
    await Promise.all(Object.values(pick).map(id => E.loadUser(id)));
    edit(p => { for (const l in pick) setRef(p, l, { id: pick[l] }); }, true); haptic(); toast('Kit nuevo con tus sonidos');
  },
  async libclear() {
    if (!confirm('¿Borrar todos tus sonidos importados de este iPhone? Los beats que los usen volverán a los sonidos de serie.')) return;
    await removeSamples(Object.keys(USER)); E.ubase.clear(); S.impRes = null; renderSheet(); renderHome(); if (S.p) renderStudio(); toast('Sonidos borrados');
  },
  mutate(el) { const t = el.dataset.t, s = M.sound(t, ref(t)); edit(p => setRef(p, t, mutate(s, t === 'mel' || t === 'chords' ? .4 : .5)), true); preview(t); haptic(); toast('Timbre nuevo: ' + sndName(t)); },
  csel(el) { S.chordSel = +el.dataset.i; renderSheet(); if (!E.playing) E.previewNote('chords', M.voicings(S.p)[S.chordSel].notes.map(n => n + 12 * (S.p.chords.oct || 0)), 8); },
  cdeg(el) { const d = +el.dataset.d; edit(p => { p.prog[S.chordSel].d = d; }); if (!E.playing) E.previewNote('chords', M.voicings(S.p)[S.chordSel].notes.map(n => n + 12 * (S.p.chords.oct || 0)), 8); },
  cext(el) { edit(p => p.prog.forEach(c => { c.x = el.dataset.x; })); },
  cstyle(el) { edit(p => { p.chords.style = el.dataset.s; }); },
  oct(el) { const t = el.dataset.t, d = +el.dataset.d; edit(p => { p[t].oct = Math.max(-2, Math.min(2, (p[t].oct || 0) + d)); }); toast('Octava ' + (S.p[t].oct > 0 ? '+' : '') + S.p[t].oct); },
  vary() { edit(p => { p.mel.notes = M.genMel(p, true); }); haptic(); },
  root(el) { edit(p => { p.root = +el.dataset.r; }); if (!E.playing) E.previewNote('chords', M.voicings(S.p)[0].notes, 6); },
  scale(el) { edit(p => { p.scale = el.dataset.s; if (!M.validProg(p.scale, p.prog.map(c => c.d))) M.rollProg(p); }); if (!E.playing) E.previewNote('chords', M.voicings(S.p)[0].notes, 6); },
  bpm(el) { edit(p => { p.bpm = Math.max(60, Math.min(180, p.bpm + +el.dataset.d)); }); },
  tap() {
    const t = performance.now(); S.taps = S.taps.filter(x => t - x < 2500); S.taps.push(t); haptic();
    if (S.taps.length >= 3) { const iv = []; for (let i = 1; i < S.taps.length; i++) iv.push(S.taps[i] - S.taps[i - 1]); const bpm = Math.round(60000 / (iv.reduce((a, b) => a + b, 0) / iv.length)); if (bpm >= 60 && bpm <= 180) edit(p => { p.bpm = bpm; }); }
    else toast('Sigue tocando a tempo…');
  },
  fills() { edit(p => { p.fills = !p.fills; }); },
  songp(el) { edit(p => { p.song = SONGS[el.dataset.k].s.map(([t, b]) => ({ t, b })); }); S.secSel = 0; renderSheet(); },
  secsel(el) { S.secSel = +el.dataset.i; renderSheet(); },
  sectype(el) { edit(p => { p.song[S.secSel].t = el.dataset.k; }); },
  secbars(el) { edit(p => { p.song[S.secSel].b = +el.dataset.b; }); },
  secmove(el) { const i = S.secSel, j = i + +el.dataset.d; if (j < 0 || j >= S.p.song.length) return; edit(p => { [p.song[i], p.song[j]] = [p.song[j], p.song[i]]; }); S.secSel = j; renderSheet(); },
  secdel() { if (S.p.song.length <= 1) { toast('La canción necesita al menos una sección'); return; } edit(p => { p.song.splice(S.secSel, 1); }); S.secSel = Math.max(0, S.secSel - 1); renderSheet(); },
  secadd() { edit(p => { p.song.splice(S.secSel + 1, 0, { t: 'verso', b: 8 }); }); S.secSel++; renderSheet(); },
  exwhat(el) { S.ex.what = el.dataset.w; S.ex.files = null; renderSheet(); },
  extog(el) { const k = el.dataset.k; S.ex[k] = !S.ex[k]; S.ex.files = null; renderSheet(); },
  exgo() { E.unlock(); doExport(); },
  async exshare() { const r = await share(S.ex.files, S.p.name); if (r === 'download') toast('Descargando archivos…'); },
  rename() { const v = $('#name-in').value.trim(); if (v) edit(p => { p.name = v; }); closeSheet(); },
  dup() { saveNow(); const c = JSON.parse(JSON.stringify(S.p)); c.id = M.uid(); c.name = S.p.name + ' (copia)'; c.created = Date.now(); open(c); saveNow(); closeSheet(); toast('Duplicado: ' + c.name); },
  projects() { S.del = null; openSheet('projects'); },
  load(el) { const x = loadAll().find(p => p.id === el.dataset.id); if (!x) return; if (E.playing) E.stop(); closeSheet(); E.unlock(); S.mode = 'loop'; open(x); },
  delp(el) {
    const id = el.dataset.id;
    if (S.del !== id) { S.del = id; renderSheet(); return; }
    saveAll(loadAll().filter(x => x.id !== id)); S.del = null; try { localStorage.removeItem(VKEY(id)); } catch (e) { }
    if (S.p && S.p.id === id) S.p = null;
    renderSheet(); renderHome(); toast('Beat borrado');
  },
};
function preview(t) {
  if (E.playing) return;
  if (LANES.includes(t)) E.previewDrum(t);
  else if (t === 'bass') E.previewBass(M.bassRoot(S.p, 0));
  else if (t === 'chords') E.previewNote('chords', M.voicings(S.p)[0].notes, 8);
  else { const base = [0, 2, 4, 7].map(r => M.melMidi(S.p, r)); E.previewNote('mel', base, 2); }
}

// Deslizadores: en vivo sin redibujar
const SL = {
  vol(el, v) { S.p.mix[el.dataset.t].v = v; E.mix(S.p); return Math.round(v * 100); },
  master(el, v) { S.p.mix.master[el.dataset.t] = v; E.mix(S.p); return Math.round(v * 100); },
  bparam(el, v) {
    const k = el.dataset.t, s = M.sound('bass', S.p.bass.sound);
    S.p.bass.sound = { ...s, n: s.n.replace(/ \*$/, '') + ' *', p: { ...s.p, [k]: v }, mut: true };
    return k === 'drive' ? Math.round(v * 100) : k === 'decay' ? v.toFixed(1) + 's' : Math.round(v * 1000) + 'ms';
  },
  bpmr(el, v) { S.p.bpm = Math.round(v); const n = $('#bpmn'); if (n) n.firstChild.textContent = S.p.bpm; E.mix(S.p); return S.p.bpm; },
  swing(el, v) { S.p.swing = v; return Math.round((v - .5) / .2 * 100) + '%'; },
  vinyl(el, v) { S.p.vinyl = v; E.mix(S.p); return Math.round(v * 100); },
};

// ── Eventos ──
['touchend', 'click', 'pointerup'].forEach(ev => document.addEventListener(ev, () => { if (E.ctx && E.ctx.state !== 'running') E.unlock(); }, { capture: true, passive: true }));
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el || el.tagName === 'INPUT') return;
  if (Date.now() - S.swipeT < 450 && el.classList.contains('lane-main')) return; // fue un deslizamiento, no un toque
  const f = A[el.dataset.act]; if (f) { e.preventDefault(); f(el); }
});
document.addEventListener('input', e => {
  const el = e.target; if (!el.dataset || !SL[el.dataset.act]) return;
  const v = +el.value, out = SL[el.dataset.act](el, v);
  el.style.setProperty('--v', (v - el.min) / (el.max - el.min) * 100 + '%');
  const o = el.parentElement.querySelector('output'); if (o) o.textContent = out;
});
document.addEventListener('change', e => {
  const el = e.target; if (!el.dataset || !SL[el.dataset.act]) return;
  save(); E.setProject(S.p); const top = $('#sheet-body').scrollTop; renderStudio(); $('#sheet-body').scrollTop = top;
});
document.addEventListener('click', e => { if (e.target.id === 'mcv') rollTap(e); });
document.addEventListener('change', async e => {
  const el = e.target;
  if (el.id === 'restore-in') {
    const file = el.files[0]; if (!file) return;
    try {
      const ents = await zipEntries(file), je = ents.find(x => x.name === 'latido.json');
      if (!je) throw new Error('No es una copia de Latido');
      const data = JSON.parse(new TextDecoder().decode(await je.read()));
      const map = new Map(loadAll().map(p => [p.id, p])); let nb = 0, ns = 0;
      for (const p of data.projects || []) { const c = map.get(p.id); if (!c || (p.updated || 0) > (c.updated || 0)) { map.set(p.id, p); nb++; } }
      saveAll([...map.values()].sort((a, b) => (b.updated || 0) - (a.updated || 0)).slice(0, 80));
      for (const [id, v] of Object.entries(data.versions || {})) if (!versions(id).length) try { localStorage.setItem(VKEY(id), JSON.stringify(v)); } catch (e) { }
      TS.restore(data.taste);
      const F = favs(); for (const [c, l] of Object.entries(data.fav || {})) F[c] = [...new Set([...(F[c] || []), ...l])];
      try { localStorage.setItem(KEY + '.fav', JSON.stringify(F)); } catch (e) { }
      for (const x of data.sounds || []) if (x.m && !USER[x.m.id]) { const e2 = ents.find(z => z.name === x.f); if (e2) { await putSample(x.m, await e2.read()); ns++; } }
      await loadLibrary(); renderSheet(); renderHome();
      toast(`Restaurado: ${nb} beats y ${ns} sonidos`);
    } catch (e) { console.error(e); toast('No se pudo restaurar: ' + (e.message || e)); }
    el.value = ''; return;
  }
  if (el.id === 'imp-in') {
    const files = [...el.files]; if (!files.length) return;
    S.imp = { i: 0, n: files.length, name: 'Leyendo…' }; S.impRes = null; renderSheet();
    const st = await importFiles(files, (i, n, name) => {
      S.imp = { i, n, name };
      const b = $('#impbar'), t = $('#imppct'), nm = $('#impname');
      if (b) b.style.width = (n ? i / n * 100 : 0) + '%'; if (t) t.textContent = `${i}/${n}`; if (nm) nm.textContent = name;
    });
    S.imp = null; S.impRes = st;
    const first = CATS.find(c => st.cats[c]); if (first) S.libCat = first;
    if (S.sheet === 'lib') renderSheet(); if (!$('#home').hidden) renderHome();
    toast(st.added ? `${st.added} sonidos añadidos` : 'No se añadió ningún sonido'); haptic();
    return;
  }
  if (el.dataset && el.dataset.uc) {
    const id = el.dataset.uc, v = el.value;
    if (v === 'del') { if (confirm('¿Borrar este sonido?')) { await removeSamples([id]); E.ubase.delete(id); toast('Sonido borrado'); } }
    else { await setCat(id, v); toast('Movido a ' + CAT_NAMES[v]); }
    renderSheet(); if (!$('#home').hidden) renderHome(); else if (S.p) renderStudio();
  }
  if (el.dataset && el.dataset.ur) { await setRoot(el.dataset.ur, +el.value); E.previewUser(el.dataset.ur); toast('Nota corregida'); renderSheet(); }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && S.sheet) closeSheet();
  if (e.key === 'Enter' && e.target.id === 'name-in') A.rename();
  if (e.key === ' ' && !S.sheet && S.p && !$('#studio').hidden && e.target.tagName !== 'INPUT') { e.preventDefault(); play(); }
});

export function start() {
  try { M.POOL.use = localStorage.getItem(KEY + '.libuse') !== '0'; } catch (e) { }
  loadLibrary().then(() => { if (!$('#home').hidden) renderHome(); });
  renderHome();
  requestAnimationFrame(frame);
}
