# LATIDO · tools/build_sounds.py — construye la batería, percusión, FX y 808 de serie.
# Fuentes: grabaciones CC0 (Virtuosity Drums, Karoryfer Big Rusty Drums / Swirly Drums / Frankensnare, VCSL)
# + síntesis propia en alta calidad (sobremuestreo). Salida: assets/snd/*.mp3 y js/snd.js (manifiesto).
# Instrumentos multimuestra: tools/build_inst.py
# Uso: LATIDO_SRC=/ruta/a/las/bibliotecas python3 tools/build_sounds.py
import os, sys, json, shutil
import numpy as np
sys.path.insert(0, os.path.dirname(__file__))
from sndlib import *
from build_inst import build_inst

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.environ.get('LATIDO_SRC', '/tmp/latido-src')
OUT = os.path.join(ROOT, 'assets', 'snd')
V, B, S, F, C = 'virtuosity_drums/Samples', 'karoryfer.big-rusty-drums/Samples', 'karoryfer.swirly-drums/Samples', 'karoryfer.frankensnare/Samples', 'VCSL'
MAN = {}
ONLY = set(sys.argv[1:])
G = np.random.default_rng(11)

# objetivos de energía de ataque (120 ms), calibrados con la batería sintética anterior
LV = {'kick': un(-4.2), 'snare': un(-11.3), 'hat': un(-16.0), 'open': un(-12.8), 'perc': un(-10.5), 'perc_s': un(-14.5), 'fx': None}

_cache = {}
def pool(pattern, n=4, rank=0, spread_db=3.0, rel=0.02):
    """carga los archivos del patrón y devuelve los n más fuertes del grupo de máxima intensidad (para round robin)"""
    key = (pattern, n, rank, spread_db)
    if key in _cache: return _cache[key]
    ps = files(SRC, pattern)
    if not ps: raise SystemExit('sin archivos: ' + pattern)
    xs = [(p, trim(load(p), rel)) for p in ps]
    xs.sort(key=lambda t: -attack_rms(t[1], 0.05))
    top = attack_rms(xs[min(rank, len(xs) - 1)][1], 0.05)
    grp = [t for t in xs[rank:] if db(attack_rms(t[1], 0.05)) > db(top) - spread_db]
    if len(grp) < n: grp = xs[rank:rank + n]
    out = [x for _, x in grp[:n]]
    while len(out) < n: out.append(out[len(out) % len(grp)])
    _cache[key] = out
    return out


CLIPDB = {'kick': 4, 'snare': 3, 'hat': 0, 'open': 0, 'perc': 2, 'perc_s': 1}

def clipper(x, gain_db):
    """recorte suave con sobremuestreo: sube la energía del ataque sin pasar de 0.95"""
    if gain_db <= 0: return x
    y = signal.resample_poly(x * un(gain_db), 4, 1); a = np.abs(y); k = 0.7
    y = np.where(a < k, y, np.sign(y) * (k + (0.95 - k) * np.tanh((a - k) / (0.95 - k))))
    return signal.resample_poly(y, 1, 4)[: len(x)]


def emit(sid, variants, lane=None, tdb=None, **meta):
    if ONLY and not any(sid.startswith(o) for o in ONLY): return
    tgt = un(tdb) if tdb is not None else LV.get(lane) if lane else None
    vs, gs = [], []
    for v in variants:
        v = finish(v, None, 0.95)
        if tgt:
            need = db(tgt / max(attack_rms(v), 1e-9))
            if need > 0.5 and CLIPDB.get(lane): v = finish(clipper(v, min(need, CLIPDB[lane])), None, 0.95)
            gs.append(min(un(9), tgt / max(attack_rms(v), 1e-9)))
        vs.append(v)
    g = round(float(np.mean(gs)), 3) if gs else None
    MAN[sid] = {'f': write_set(OUT, sid, vs), **({'g': g} if g and abs(g - 1) > .03 else {}), **{k: v for k, v in meta.items() if v is not None}}
    print(f'{sid:14s} {len(vs)} var  {np.mean([len(v) for v in vs]) / SR:.2f}s  atk {db(np.mean([attack_rms(v) for v in vs])):.1f} dB  g {g}')


# ───────────── síntesis ─────────────
def kick_syn(f_hi, f_lo, p_tau, hold, a_tau, length, drive=1.5, kind='tanh', click=None, cg=0.3, curve=1.0, seed=0):
    t = np.arange(int(length * SR)) / SR
    f = f_lo + (f_hi - f_lo) * np.exp(-(t / p_tau) ** curve)
    ph = 2 * np.pi * np.cumsum(f) / SR
    amp = np.where(t < hold, 1.0, np.exp(-(t - hold) / a_tau))
    att = np.minimum(1, t / 0.0008)
    x = np.sin(ph) * amp * att
    x = sat(x, drive, kind)
    if click is not None:
        c = click[: int(0.03 * SR)] * np.exp(-np.arange(min(len(click), int(0.03 * SR))) / (0.006 * SR))
        x[: len(c)] += cg * hp(c, 900, 2) / max(peak(c), 1e-9)
    return shape(x, length, fade=0.18)


def s808(f0=55.0, punch=8, p_tau=0.04, hold=0.06, tau=1.2, length=4.5, drive=1.0, kind='tanh', lpf=None, click=0.0, sub_harm=0.0):
    t = np.arange(int(length * SR)) / SR
    f = f0 * 2 ** (punch / 12 * np.exp(-t / p_tau))
    ph = 2 * np.pi * np.cumsum(f) / SR
    x = np.sin(ph) + sub_harm * np.sin(2 * ph)
    amp = np.where(t < hold, 1.0, np.exp(-(t - hold) / tau)) * np.minimum(1, t / 0.002)
    x = x * amp
    if click: x[: int(0.004 * SR)] += click * np.hanning(int(0.008 * SR))[: int(0.004 * SR)] * np.sign(np.sin(ph[: int(0.004 * SR)]))
    x = sat(x, drive, kind)
    if lpf: x = lp(x, lpf, 2)
    return shape(x, length, fade=0.12)


def reese(f0=55.0, length=4.5):
    t = np.arange(int(length * SR)) / SR; y = np.zeros_like(t)
    for d in (-0.13, 0.11, 0.0):
        ph = 2 * np.pi * f0 * 2 ** (d / 12) * t + G.random() * 6.28
        y += 2 * ((ph / (2 * np.pi)) % 1) - 1  # sierra
    y = lp(y, 520, 2) + 0.9 * np.sin(2 * np.pi * f0 * t)
    y *= np.minimum(1, t / 0.006) * np.where(t < 3.2, 1, np.exp(-(t - 3.2) / 0.5))
    return shape(sat(y * 0.5, 1.6), length, fade=0.1)


def hat808(length=0.12, tau=0.03, hpf=7500, seed=1, scale=1.0, bright=1.0):
    g = np.random.default_rng(seed); t = np.arange(int(length * SR)) / SR
    fr = np.array([205.3, 304.4, 369.6, 522.7, 540.0, 800.0]) * scale
    y = sum(np.sign(np.sin(2 * np.pi * f * t + g.random() * 6.28)) for f in fr)
    y = bp(y, 6800 * bright, 15000, 2)
    y = hp(y, hpf, 2) + 0.25 * hp(g.standard_normal(len(t)), 9000, 2)
    return y * np.exp(-t / tau) * np.minimum(1, t / 0.0004)


def noise_sweep(length, f_from, f_to, seed=5):
    g = np.random.default_rng(seed); n = int(length * SR); x = g.standard_normal(n); y = np.zeros(n)
    blk = 512
    for i in range(0, n, blk):
        fr = f_from * (f_to / f_from) ** (i / n)
        seg = x[max(0, i - 2048): i + blk]
        y[i: i + blk] = bp(seg, max(40, fr * 0.7), min(SR / 2.2, fr * 1.4), 1)[-min(blk, n - i):]
    return y


# ───────────── fuentes reales ─────────────
def clicks():
    return pool(B + '/kick_24/kick/kick/*.flac', 4)

def claps(): return pool(F + '/xtra_claps/clap_person*.flac', 8, spread_db=6) + pool(C + '/Idiophones/Struck Idiophones/Claps/Clap_*.wav', 4, spread_db=6)


def build_kicks():
    ck = clicks(); vk = pool(V + '/kickmic/kick/kickmic_kick_snon_*.flac', 3)
    defs = {  # f_hi, f_lo, p_tau, hold, a_tau, length, drive, kind, click_gain
        'k/trap':    (175, 49, .030, .030, .34, .95, 1.7, 'tanh', .30),
        'k/golpe':   (240, 54, .021, .016, .17, .55, 3.2, 'tanh', .55),
        'k/perreo':  (230, 57, .019, .020, .19, .55, 2.6, 'tanh', .50),
        'k/hondo':   (150, 44, .046, .050, .55, 1.5, 1.35, 'tanh', .18),
        'k/seda':    (130, 50, .040, .020, .27, .75, 1.15, 'tanh', .12),
        'k/detroit': (265, 60, .024, .020, .15, .48, 4.5, 'clip', .50),
        'k/drill':   (300, 58, .016, .010, .11, .38, 3.6, 'tanh', .70),
    }
    for sid, (fh, fl, pt, h, at, L, d, kd, cg) in defs.items():
        vs = [kick_syn(fh * (1 + .006 * i), fl, pt, h, at, L, d * (1 + .04 * (i - 1)), kd, ck[i % len(ck)] if i < 3 else vk[0], cg) for i in range(3)]
        emit(sid, vs, 'kick', f0=fl)
    # acústicos procesados (boom bap / lo-fi)
    big = pool(B + '/kick_24/kick/kick/*.flac', 3)
    emit('k/bombo', [shape(sat(eq(hp(x, 28, 2), ('low', 68, 4.5), ('peak', 380, -4, 1.0), ('high', 4500, 2)), 1.8), .5, .08, .14) for x in big], 'kick')
    lk = pool(V + '/lofi/kick/lofi_kick_snon_*.flac', 3)
    emit('k/polvo', [shape(lofi(eq(x, ('low', 75, 4), ('peak', 300, -3)), 24000, 12, 6500, 2.0), .45, .06, .13) for x in lk], 'kick')


def snare_layer(top, clap=None, cg=0.5, semis=0, hpf=140, body=(220, 3), crack=(5000, 3), drive=1.5, length=.35, tau=.10, rm=0.12):
    x = repitch(top, semis)
    if clap is not None: x = mix((x, 1, 0), (clap, cg * peak(x) / max(peak(clap), 1e-9), 0.003))
    x = eq(hp(x, hpf, 2), ('peak', body[0], body[1], 1.2), ('high', crack[0], crack[1]))
    x = transient(x, 0.35)
    x = sat(x, drive)
    if rm: x = room(x, rm, 0.5, 0.14)
    return shape(x, length, 0.03, tau)


def build_snares():
    cl = claps()
    def stack(i, n=3, spread=(0, .0065, .0135)):
        sel = [cl[(i * 3 + k) % len(cl)] for k in range(n)]
        return mix(*[(x / peak(x), [1, .82, .7][k], spread[k]) for k, x in enumerate(sel)])
    emit('s/palmas', [shape(room(sat(eq(hp(stack(i), 380, 2), ('peak', 1250, 2.5, 1.0), ('high', 6500, 2.5)), 1.4), .16, .45, .12), .5, .02, .16) for i in range(4)], 'snare')
    emit('s/nube', [shape(room(eq(hp(stack(i + 2), 420, 2), ('peak', 1400, 2), ('high', 7000, 3)), .5, 1.2, .5, 6500, seed=9), 1.3, .05, .45) for i in range(3)], 'snare')
    emit('s/seco', [shape(transient(eq(hp(cl[i] / peak(cl[i]), 600, 2), ('high', 5000, 3)), .6), .2, .01, .05) for i in range(4)], 'snare')
    emit('s/detroit', [shape(room(sat(eq(hp(stack(i + 1), 300, 2), ('peak', 1600, 3)), 4.0, 'clip'), .14, .4, .1), .42, .02, .12) for i in range(3)], 'snare')
    bt = pool(B + '/snare_14/center/top/*.flac', 4)
    emit('s/trap', [snare_layer(bt[i], cl[i], .55, 0, 160, (210, 3), (5200, 3.5), 1.6, .36, .1, .1) for i in range(4)], 'snare')
    br = pool(B + '/snare_14/rimshot/top/*.flac', 4)
    emit('s/dembow', [snare_layer(br[i], None, 0, 2.5, 260, (330, 2), (3800, 4), 1.9, .2, .05, .05) for i in range(4)], 'snare')
    vr = pool(V + '/snaremic/snare/snaremic_snare_rimshot_*.flac', 4)
    emit('s/drill', [snare_layer(vr[i], cl[i + 2], .45, 1, 200, (250, 2.5), (6000, 3), 1.8, .3, .08, .08) for i in range(4)], 'snare')
    vc = pool(V + '/snaremic/snare/snaremic_snare_center_*.flac', 4); rc = pool(V + '/room/snare/room_snare_center_*.flac', 4)
    emit('s/boombap', [shape(sat(eq(mix((vc[i], 1, 0), (rc[i], .55 * peak(vc[i]) / peak(rc[i]), 0)), ('peak', 200, 3), ('high', 9000, -2)), 1.7), .5, .05, .16) for i in range(4)], 'snare')
    lc = pool(V + '/lofi/snare/lofi_snare_center_*.flac', 4)
    emit('s/polvo', [shape(lofi(eq(x, ('peak', 220, 3)), 22050, 11, 7200, 2.2), .45, .05, .15) for x in lc], 'snare')
    soft = pool(V + '/snaremic/snare/snaremic_snare_center_*.flac', 3, rank=14)
    emit('s/seda', [shape(room(eq(lp(x, 9500, 2), ('peak', 240, 2)), .3, .9, .3, 6000), .7, .04, .25) for x in soft], 'snare')
    xs = pool(V + '/snaremic/snare/snaremic_snare_crossstick_*.flac', 4)
    emit('s/rim', [shape(eq(hp(x, 280, 2), ('peak', 1800, 2.5, 1.2)), .16, .01, .05) for x in xs], 'snare', -15)
    solo = pool(C + '/Idiophones/Struck Idiophones/Claps/SoloClap_*.wav', 4, spread_db=8)
    emit('s/snap', [shape(room(eq(repitch(hp(x, 1300, 2), 3), ('high', 7000, 3)), .12, .3, .08), .16, .01, .04) for x in solo], 'snare', -15.5)
    return cl


def hat_proc(x, hpf, tau, length, hold=0.004, air=2, drive=1.2, lpf=None):
    y = eq(hp(x, hpf, 2), ('high', 10000, air))
    if lpf: y = lp(y, lpf, 2)
    return shape(sat(y, drive), length, hold, tau, 0.2)


def build_hats():
    tight = pool(S + '/hat_tight/*.wav', 4)
    emit('h/trap', [hat_proc(x, 7000, .028, .1) for x in tight], 'hat')
    tc = pool(B + '/hihat_14/tc/cl/*.flac', 4)
    emit('h/cristal', [hat_proc(x, 9000, .016, .07, air=3.5) for x in tc], 'hat')
    emit('h/808', [hat808(.12, .028, 7600, seed=i) for i in range(4)], 'hat')
    half = pool(V + '/mid/hh/mid_hh_half_*.flac', 4, rank=2)
    emit('h/seda', [hat_proc(x, 5200, .05, .16, lpf=13000, air=0, drive=1.0) for x in half], 'hat')
    lh = pool(V + '/lofi/hh/lofi_hh_closed_*.flac', 4)
    emit('h/polvo', [hat_proc(lofi(x, 26000, 12, 9500, 1.4), 4200, .04, .12, air=0) for x in lh], 'hat')
    mh = pool(V + '/mid/hh/mid_hh_closed_*.flac', 4)
    emit('h/boom', [hat_proc(x, 3600, .05, .14, air=1) for x in mh], 'hat')
    sk = pool(V + '/perc/close/shaker/LShaker_Shake*D_*.wav', 4, spread_db=6, rel=.05)
    emit('h/shaker', [shape(eq(hp(x, 2800, 2), ('high', 9000, 1)), .2, .03, .06) for x in sk], 'hat')
    # abiertos
    op = pool(S + '/hat_open/*.wav', 3)
    emit('o/trap', [shape(sat(eq(hp(x, 5200, 2), ('high', 10000, 2)), 1.15), .55, .06, .22) for x in op], 'open')
    emit('o/corto', [shape(sat(eq(hp(x, 6000, 2), ('high', 10000, 2)), 1.15), .26, .03, .09) for x in op], 'open')
    h34 = pool(V + '/mid/hh/mid_hh_34_*.flac', 3, rank=1)
    emit('o/seda', [shape(eq(hp(x, 4300, 2), ('high', 11000, -1)), .5, .05, .2) for x in h34], 'open')
    lo = pool(V + '/lofi/hh/lofi_hh_open_*.flac', 3)
    emit('o/polvo', [shape(lofi(hp(x, 3500, 2), 24000, 12, 9000, 1.3), .45, .05, .18) for x in lo], 'open')
    emit('o/808', [hat808(.5, .2, 6800, seed=i + 7, bright=.95) for i in range(3)], 'open')


def build_perc():
    P = V + '/perc/close/'
    def drum(pat, n=3, L=.4, tau=.14, hpf=60, semis=0, lane='perc', rank=0, extra=None):
        xs = pool(P + pat, n, rank=rank, spread_db=4)
        out = []
        for x in xs:
            y = repitch(hp(x, hpf, 2), semis)
            if extra: y = extra(y)
            out.append(shape(y, L, .03, tau))
        return out
    emit('p/conga', drum('conga/Conga*_HitN*.wav', 3, .45, .16, 70), 'perc')
    emit('p/tumba', drum('tumba/Tumba*_HitN*.wav', 3, .5, .18, 50), 'perc')
    emit('p/bongo', drum('bongoh/BongoH_Hit*.wav', 3, .3, .09, 120), 'perc')
    emit('p/bongol', drum('bongol/BongoL_Hit*.wav', 3, .34, .11, 90), 'perc')
    emit('p/guiro', drum('guiro/Guiro_Fast*.wav', 3, .36, .2, 700), 'perc_s')
    emit('p/claves', drum('claves/Claves*_Hit*.wav', 3, .2, .06, 500), 'perc_s')
    emit('p/cencerro', drum('cowbell/Cowbell*_Normal*.wav', 3, .4, .12, 300), 'perc_s')
    emit('p/agogo', drum('agogo/Agogo_High*.wav', 3, .4, .14, 300), 'perc_s')
    emit('p/agogol', drum('agogo/Agogo_Low*.wav', 3, .4, .14, 250), 'perc_s')
    emit('p/shaker', drum('shaker/LShaker_Shake*U*.wav', 3, .22, .07, 2500), 'perc_s')
    tb = pool(F + '/xtra_tamb/*.flac', 3, spread_db=6)
    emit('p/pandereta', [shape(eq(hp(x, 1800, 2), ('high', 9000, 2)), .32, .04, .12) for x in tb], 'perc_s')
    tim = pool(F + '/10_basic/top/sn_*.flac', 3)
    emit('p/timbal', [shape(sat(eq(hp(repitch(x, 3), 240, 2), ('high', 6000, 3), ('peak', 650, 3)), 1.6), .3, .02, .09) for x in tim], 'perc')
    emit('p/timbalb', [shape(sat(eq(hp(repitch(x, -2), 180, 2), ('high', 6000, 2), ('peak', 480, 3)), 1.5), .34, .02, .11) for x in tim], 'perc')
    ss = pool(B + '/snare_14/sidestick/top/*.flac', 3)
    emit('p/rim', [shape(eq(hp(x, 300, 2), ('peak', 2000, 2)), .15, .01, .045) for x in ss], 'perc_s', -15)
    wb = pool(C + '/Idiophones/Struck Idiophones/Woodblock/wood_click*.wav', 3, spread_db=6)
    emit('p/bloque', [shape(hp(x, 400, 2), .2, .01, .06) for x in wb], 'perc_s')
    cj = pool(S + '/cajon_kick/*front.wav', 3)
    emit('p/cajon', [shape(eq(hp(x, 45, 2), ('low', 90, 3), ('high', 5000, 2)), .4, .03, .12) for x in cj], 'perc')


def build_fx():
    cr = pool(B + '/crash_17/cr/oh/*.flac', 1)[0]
    crash = shape(eq(hp(cr, 280, 2), ('high', 9000, 2)), 3.2, .2, 1.1, .3)
    emit('fx/crash', [crash], 'fx')
    rv = shape(eq(hp(cr, 300, 2), ('high', 9000, 2)), 2.0, .1, .9, .1)[::-1].copy()
    rv *= np.linspace(0.2, 1, len(rv)) ** 1.5
    emit('fx/revcrash', [rv], 'fx', dur=round(len(rv) / SR, 4))
    bd = pool(C + '/Membranophones/Struck Membranophones/Bass Drum 2/bassdrum_hit_ff*.wav', 1)[0]
    t = np.arange(int(3 * SR)) / SR
    sub = np.sin(2 * np.pi * np.cumsum(30 + 45 * np.exp(-t / .25)) / SR) * np.exp(-t / .9)
    imp = mix((sat(hp(bd, 25, 2), 1.5), 1, 0), (sub, .8, 0), (lp(crash, 6000, 2), .35, .01))
    emit('fx/impact', [shape(imp, 3.0, .3, 1.0, .25)], 'fx')
    dn = noise_sweep(2.0, 9000, 250) * np.exp(-np.arange(int(2 * SR)) / SR / .8)
    emit('fx/down', [shape(dn, 2.0, .0, None, .2)], 'fx')


def build_808():
    ck = clicks()
    # nivel de referencia: el 808 «Sucio» sintético anterior (RMS del primer medio segundo)
    t = np.arange(int(.5 * SR)) / SR
    legacy = np.tanh(3.35 * np.sin(2 * np.pi * 55 * t)) / np.tanh(3.35) * np.exp(-t / .8) * .768
    ref = rms(lp(legacy, 1800, 2)) * un(1.5)
    defs = {
        'b/limpio':  dict(punch=7, p_tau=.035, hold=.08, tau=1.3, drive=1.25, kind='tanh', sub_harm=.06),
        'b/sucio':   dict(punch=10, p_tau=.032, hold=.06, tau=1.25, drive=3.2, kind='tanh', lpf=5500),
        'b/quemado': dict(punch=12, p_tau=.03, hold=.06, tau=1.4, drive=7.0, kind='clip', lpf=4200),
        'b/drill':   dict(punch=9, p_tau=.03, hold=.1, tau=1.9, drive=2.6, kind='tanh', lpf=5000),
        'b/bounce':  dict(punch=14, p_tau=.025, hold=.03, tau=.32, drive=2.4, kind='tanh', length=1.6, click=.4),
        'b/sub':     dict(punch=3, p_tau=.05, hold=.1, tau=1.6, drive=.0),
        'b/rage':    dict(punch=12, p_tau=.03, hold=.08, tau=1.6, drive=9.0, kind='fuzz', lpf=2600),
        'b/knock':   dict(punch=16, p_tau=.022, hold=.04, tau=1.1, drive=2.2, kind='tanh', click=.6),
        'b/cinta':   dict(punch=6, p_tau=.04, hold=.07, tau=1.2, drive=2.0, kind='tape', lpf=1500),
        'b/grave':   dict(punch=5, p_tau=.05, hold=.15, tau=2.6, drive=1.4, kind='tanh', length=5.5),
    }
    for sid, d in defs.items():
        if ONLY and not any(sid.startswith(o) for o in ONLY): continue
        x = s808(55.0, **d)
        if sid == 'b/knock': x = mix((x, 1, 0), (hp(ck[0][: int(.04 * SR)], 700, 2) * np.exp(-np.arange(int(.04 * SR)) / (.008 * SR)) * .5 / peak(ck[0]), 1, 0))[: len(x)]
        x = x * (ref / max(rms(x[: int(.5 * SR)]), 1e-9))
        if peak(x) > .95: x = norm_peak(x, .95)
        MAN[sid] = {'f': write_set(OUT, sid, [finish(x, None, peak(x), tail_db=-66)]), 'root': 33}
        print(f'{sid:14s} 808  {len(x) / SR:.2f}s  rms {db(rms(x[:int(.5*SR)])):.1f} dB')
    x = reese(55.0); x = x * (ref * .9 / rms(x[: int(.5 * SR)]))
    if peak(x) > .95: x = norm_peak(x, .95)
    if not ONLY or 'b/' in ''.join(ONLY):
        MAN['b/reese'] = {'f': write_set(OUT, 'b/reese', [finish(x, None, peak(x), tail_db=-66)]), 'root': 33}


if __name__ == '__main__':
    mp = os.path.join(ROOT, 'js', 'snd.js')
    if ONLY and os.path.exists(mp):
        old = json.loads(open(mp).read().split('=', 1)[1].strip().rstrip(';'))
        MAN.update({k: v for k, v in old.items() if not any(k.startswith(o) for o in ONLY)})
    elif os.path.isdir(OUT): shutil.rmtree(OUT)
    build_kicks(); build_snares(); build_hats(); build_perc(); build_fx(); build_808()
    build_inst(MAN, ONLY, SRC, OUT)
    # borra mp3 huérfanos
    used = {f for v in MAN.values() for f in v['f']}
    for d, _, fs in os.walk(OUT):
        for f in fs:
            rel = os.path.relpath(os.path.join(d, f), OUT).replace(os.sep, '/')
            if rel not in used: os.remove(os.path.join(d, f))
    with open(mp, 'w') as f:
        f.write('// LATIDO · snd.js — generado por tools/build_sounds.py (no editar a mano)\nexport const SND = ' + json.dumps(dict(sorted(MAN.items())), separators=(',', ':')) + ';\n')
    tot = sum(os.path.getsize(os.path.join(d, f)) for d, _, fs in os.walk(OUT) for f in fs)
    print(len(MAN), 'sonidos ·', round(tot / 1e6, 2), 'MB')
