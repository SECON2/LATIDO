# LATIDO · tools/build_inst.py — instrumentos reales multimuestra (los llama build_sounds.py).
# Fuentes CC0: VSCO 2 CE y VCSL (Versilian Studios), Karoryfer Emily Guitar, Martin HD28 (Discord SFZ GM Bank).
# Cada zona se recorta, se afina al cent (detector YIN), se iguala en volumen y se exporta en MP3 estéreo.
import os, re, glob
import numpy as np
import soundfile as sf
from scipy import signal
from sndlib import SR, hp, db, un, write_set

VS, VC = 'VSCO-2-CE', 'VCSL'
NAMES = {'c': 0, 'd': 2, 'e': 4, 'f': 5, 'g': 7, 'a': 9, 'b': 11}


def parse(name):
    m = re.search(r'(?<![A-Za-z])([A-Ga-g])([#b]?)(-?\d)(?=[_.\s])', name)
    if not m: return None
    n = NAMES[m.group(1).lower()] + (1 if m.group(2) == '#' else -1 if m.group(2) == 'b' else 0)
    return 12 * (int(m.group(3)) + 1) + n


def load_st(path):
    x, s = sf.read(path, always_2d=True, dtype='float64')
    if x.shape[1] == 1: x = np.repeat(x, 2, 1)
    x = x[:, :2].T
    if s != SR:
        g = np.gcd(int(s), SR); x = signal.resample_poly(x, SR // g, s // g, axis=1)
    return np.stack([hp(c, 20, 2) for c in x])


def yin(x, at=0.15, lo=40, hi=2600):
    o = int(np.argmax(np.abs(x) > .1 * np.abs(x).max())); a = o + int(at * SR); w = int(.06 * SR)
    seg = x[a:a + 3 * w]
    if len(seg) < 3 * w: seg = x[o:o + 3 * w]
    if len(seg) < 3 * w: return None
    tmax, tmin = int(SR / lo), int(SR / hi)
    d = np.array([np.sum((seg[:w] - seg[t:t + w]) ** 2) for t in range(1, min(tmax, len(seg) - w))])
    c = d * np.arange(1, len(d) + 1) / np.maximum(np.cumsum(d), 1e-12)
    cand = np.where(c[tmin:] < .15)[0]
    t = (cand[0] + tmin) if len(cand) else int(np.argmin(c[tmin:]) + tmin)
    while t + 1 < len(c) and c[t + 1] < c[t]: t += 1
    if 1 <= t < len(c) - 1:
        a_, b_, cc = c[t - 1], c[t], c[t + 1]; t = t + .5 * (a_ - cc) / (a_ - 2 * b_ + cc + 1e-12)
    return SR / (t + 1)


def fft_fine(x, root, t0=.05, t1=.6, win=.7):
    """desvío (semitonos) del pico espectral más fuerte a ±win semitonos de la nota nominal (láminas, campanas, kalimba)"""
    s = x[int(t0 * SR):int(t1 * SR)]
    if len(s) < 2048: return 0.0
    n = 1 << 18; S = np.abs(np.fft.rfft(s * np.hanning(len(s)), n)); f = np.fft.rfftfreq(n, 1 / SR)
    f0 = 440 * 2 ** ((root - 69) / 12); band = (f > f0 * 2 ** (-win / 12)) & (f < f0 * 2 ** (win / 12))
    if not band.any() or S[band].max() < S.max() * un(-32): return 0.0
    i = np.where(band)[0][np.argmax(S[band])]
    return float(12 * np.log2(f[i] / f0))


def repitch_st(x, semis):
    if abs(semis) < 1e-3: return x
    n = int(round(x.shape[1] * 2 ** (-semis / 12)))
    return signal.resample(x, n, axis=1)


def take(src, folder, pattern, off=12, prefer=()):
    """{midi: ruta} con una muestra por nota (el patrón elige capa / round robin; prefer ordena capas)"""
    out, rank = {}, {}
    for p in sorted(glob.glob(os.path.join(src, folder, pattern))):
        n = parse(os.path.basename(p))
        if n is None: continue
        b = os.path.basename(p); k = next((i for i, t in enumerate(prefer) if t in b), len(prefer))
        if n + off not in out or k < rank[n + off]: out[n + off] = p; rank[n + off] = k
    if not out: raise SystemExit('sin muestras: ' + folder + '/' + pattern)
    return out


_lc = {}
def prep(path, root, detect=True, rel=.012, pre=.002):
    """carga, recorta el inicio y corrige la afinación fina hacia la nota nominal"""
    key = (path, root, detect)
    if key in _lc: return _lc[key]
    x = load_st(path); m = x.mean(0)
    o = max(0, int(np.argmax(np.abs(m) > rel * np.abs(m).max())) - int(pre * SR)); x = x[:, o:]
    fine = 0.0
    if detect == 'fft': fine = fft_fine(x.mean(0), root)
    elif detect:
        f0 = yin(x.mean(0))
        if f0:
            d = 69 + 12 * np.log2(f0 / 440) - root
            if abs(d) < .6: fine = d
    _lc[key] = (x, fine)
    return x, fine


def tail_cut(x, maxlen, fade, floor_db=-58):
    m = np.abs(x).max(0)
    env = signal.filtfilt(*signal.butter(1, 30 / (SR / 2)), m) if len(m) > 50 else m
    pk = env.max(); idx = np.where(env > pk * un(floor_db))[0]
    end = min(int(maxlen * SR), (idx[-1] if len(idx) else len(m)) + int(.05 * SR), x.shape[1])
    y = x[:, :end].copy(); f = min(int(fade * SR), end // 3)
    if f > 0: y[:, -f:] *= np.cos(np.linspace(0, np.pi / 2, f)) ** 2
    return y


def level(x, w0, w1):
    m = x.mean(0); s = m[int(w0 * SR):int(w1 * SR)]
    return np.sqrt(np.mean(s ** 2)) if len(s) else 1e-9


def zone(parts, root, maxlen, fade, detect=True):
    """parts: [(ruta, nota_origen, peso)] → audio estéreo en la nota root"""
    acc = None
    for path, src, w in parts:
        x, fine = prep(path, src, detect)
        y = repitch_st(x, root - src - fine) * w
        if acc is None: acc = y
        else:
            n = max(acc.shape[1], y.shape[1]); a = np.zeros((2, n)); a[:, :acc.shape[1]] += acc; a[:, :y.shape[1]] += y; acc = a
    return tail_cut(acc, maxlen, fade)


def nearest(d, r, maxd=2):
    ks = [k for k in d if abs(k - r) <= maxd]
    if not ks: return None
    k = min(ks, key=lambda k: (abs(k - r), k < r))  # mejor bajar que subir
    return d[k], k


def grid(lo, hi, step=3): return list(range(lo, hi + 1, step))


def ramp(r, a, b, c, d):
    """peso 0→1 entre a y b, 1 hasta c, 1→0 entre c y d"""
    if r <= a or r >= d: return 0.0
    if r < b: return (r - a) / (b - a)
    if r > c: return (d - r) / (d - c)
    return 1.0


def build_inst(MAN, ONLY, SRC, OUT, q=3):
    def want(sid): return not ONLY or any(sid.startswith(o) for o in ONLY)

    def emit(sid, roots, zones, w=(0, .5), tdb=-18.6, mono=False, **meta):
        # iguala todas las zonas al mismo nivel y normaliza el conjunto a pico seguro
        zs = [z * (un(tdb) / max(level(z, *w), 1e-9)) for z in zones]
        pk = max(np.abs(z).max() for z in zs); g = 1.0
        if pk > .95: g = .95 / pk; zs = [z * g for z in zs]
        var = [z.mean(0) if mono else (z[0], z[1]) for z in zs]
        f = write_set(OUT, sid, var, q)
        MAN[sid] = {'f': f, 'n': roots, **({'g': round(1 / g, 3)} if g < .999 else {}), **meta}
        dur = np.mean([z.shape[1] / SR for z in zs])
        print(f'{sid:14s} {len(f):2d} zonas  {roots[0]}–{roots[-1]}  {dur:4.1f}s  g {1 / g:.2f}')

    def simple(sid, folder, pattern, lo, hi, maxlen, fade, off=12, step=3, detect=True, w=(0, .5), tdb=-18.6, mono=False, maxd=2, prefer=(), exact=False):
        if not want(sid): return
        d = take(SRC, folder, pattern, off, prefer)
        roots, zs = [], []
        for r in (sorted(k for k in d if lo <= k <= hi) if exact else grid(lo, hi, step)):
            nr = nearest(d, r, maxd)
            if not nr: continue
            roots.append(r); zs.append(zone([(nr[0], nr[1], 1.0)], r, maxlen, fade, detect))
        emit(sid, roots, zs, w, tdb, mono)

    def ensemble(sid, sections, lo, hi, maxlen, fade, step=3, w=(0, .5), tdb=-18.6):
        if not want(sid): return
        ds = [(take(SRC, f, p, off), wf) for f, p, off, wf in sections]
        roots, zs = [], []
        for r in grid(lo, hi, step):
            parts = []
            for d, wf in ds:
                k = wf(r); nr = nearest(d, r) if k > 0 else None
                if nr: parts.append((nr[0], nr[1], k))
            if not parts: continue
            roots.append(r); zs.append(zone(parts, r, maxlen, fade))
        emit(sid, roots, zs, w, tdb)

    S = 'Strings/'
    # Cuerdas: violines + violas + chelos según registro
    ensemble('i/cuerdas', [
        (VS + '/' + S + 'Cello Section/susvib', '*_v1_1.wav', 12, lambda r: ramp(r, 20, 21, 55, 66)),
        (VS + '/' + S + 'Viola Section/susvib', '*_v1_1.wav', 12, lambda r: ramp(r, 46, 52, 64, 74) * .8),
        (VS + '/' + S + 'Violin Section/susVib', '*_v1.wav', 12, lambda r: ramp(r, 53, 60, 120, 121)),
    ], 36, 87, 5.0, .6, w=(.25, 1.25), tdb=-20.5)
    ensemble('i/pizz', [
        (VS + '/' + S + 'Cello Section/pizzT', '*_v2_RR1.wav', 12, lambda r: ramp(r, 20, 21, 52, 60)),
        (VS + '/' + S + 'Violin Section/Pizz', '*_v2_rr1.wav', 12, lambda r: ramp(r, 50, 56, 120, 121)),
    ], 36, 90, 2.2, .25)
    ensemble('i/stac', [
        (VS + '/' + S + 'Cello Section/spic', '*_v2_RR1.wav', 12, lambda r: ramp(r, 20, 21, 55, 63)),
        (VS + '/' + S + 'Violin Section/Spic', '*_v2_rr1.wav', 12, lambda r: ramp(r, 52, 58, 120, 121)),
    ], 36, 87, 1.3, .2, w=(0, .3))
    ensemble('i/metales', [
        (VS + '/Brass/Tenor Trombone/stac', '*_v2_rr1.wav', 12, lambda r: ramp(r, 20, 21, 58, 66)),
        (VS + '/Brass/F Horn/stac', '*_v2_rr1.wav', 12, lambda r: ramp(r, 38, 44, 70, 78) * .8),
        (VS + '/Brass/Trumpet/stac', '*_v2_rr1.wav', 12, lambda r: ramp(r, 54, 60, 120, 121)),
    ], 40, 86, 1.4, .2, w=(0, .3))
    simple('i/flauta', VS + '/Woodwinds/Flute/susvib', '*_1.wav', 60, 96, 4.5, .5, w=(.15, 1.0), tdb=-20.5, maxd=3)
    simple('i/arpa', VC + '/Chordophones/Composite Chordophones/Concert Harp', '*_mf1.wav', 36, 96, 5.0, .8, off=0)
    simple('i/campanas', VC + '/Idiophones/Struck Idiophones/Tubular Bells 1', '*.wav', 60, 78, 6.0, 1.0, detect=False, prefer=('_f_', '_ff_', '_fff_', '_p_', '_pp_'), exact=True)
    simple('i/glock', VC + '/Idiophones/Struck Idiophones/Glockenspiel', 'glock_loud_*_01.wav', 72, 110, 3.0, .6, exact=True, detect='fft')
    simple('i/vibra', VC + '/Idiophones/Struck Idiophones/Vibraphone/Soft Mallets', '*_v2_rr1_Main.wav', 53, 89, 5.0, .8, detect='fft')
    simple('i/marimba', VC + '/Idiophones/Struck Idiophones/Marimba', '*_med_01.wav', 41, 98, 2.0, .3, maxd=3, detect='fft')
    simple('i/kalimba', VC + '/Idiophones/Plucked Idiophones/Kalimba, Kenya', '*.wav', 59, 83, 3.0, .6, step=2, maxd=2, detect='fft')
    simple('i/acustica', 'Discord-SFZ-GM-Bank/Discord GM/Melodic/026-Acoustic Guitar (steel)', '*.wav', 40, 88, 4.0, .6, off=0, mono=True)
    simple('i/electrica', 'karoryfer.emilyguitar/notes', '*_mf_rr1.wav', 37, 86, 4.0, .6, off=0, mono=True)
    simple('i/saxo', VC + '/Aerophones/Reed Aerophones/Tenor Saxophone/Vibrato', '*.wav', 44, 80, 4.0, .5, w=(.1, .9), tdb=-20)
    if want('i/organo'):  # órgano de tubos: Rode_Man3Open_kk = tecla kk de un teclado de 61 (C2 = 36)
        d = {35 + int(re.search(r'_(\d+)\.wav', p).group(1)): p for p in glob.glob(os.path.join(SRC, VS, 'Keys/Organ/Loud/Rode_Man3Open_*.wav'))}
        roots, zs = [], []
        for r in grid(36, 96, 3):
            if r in d: roots.append(r); zs.append(zone([(d[r], r, 1.0)], r, 5.0, .6, detect=False))
        emit('i/organo', roots, zs, (.2, 1.2), -21)
    # piano: capa suave (Salamander v5) para la dinámica; la capa fuerte es la de siempre (assets/piano)
    if want('i/piano_p'):
        fl = os.path.join(SRC, 'salamander')
        roots, zs = [], []
        for r in range(33, 97, 3):
            nm = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'][r % 12] + str(r // 12 - 1)
            p = os.path.join(fl, nm + 'v5.flac')
            if os.path.exists(p): roots.append(r); zs.append(zone([(p, r, 1.0)], r, 6.0, 1.0, detect=False))
        if roots: emit('i/piano_p', roots, zs, (0, .5), -18.6)
