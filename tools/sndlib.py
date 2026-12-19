# LATIDO · tools/sndlib.py — utilidades DSP offline para construir los sonidos de serie
# (carga, filtros, saturación con sobremuestreo, envolventes, reverb sintética, codificación MP3)
import os, glob, hashlib, subprocess, tempfile
import numpy as np, soundfile as sf
from scipy import signal

SR = 44100
rng = np.random.default_rng(7)


def load(path, sr=SR):
    x, s = sf.read(path, always_2d=True, dtype='float64')
    x = x.mean(axis=1)
    if s != sr:
        g = np.gcd(int(s), int(sr)); x = signal.resample_poly(x, sr // g, s // g)
    return hp(x, 18, 2)


def files(src, pattern):
    return sorted(glob.glob(os.path.join(src, pattern)))


def peak(x): return float(np.max(np.abs(x))) if len(x) else 0.0
def rms(x): return float(np.sqrt(np.mean(x ** 2))) if len(x) else 0.0
def db(v): return 20 * np.log10(max(v, 1e-12))
def un(d): return 10 ** (d / 20)


def onset(x, rel=0.02):
    pk = peak(x)
    if pk <= 0: return 0
    return int(np.argmax(np.abs(x) > rel * pk))


def trim(x, rel=0.02, pre=0.0004):
    i = max(0, onset(x, rel) - int(pre * SR))
    y = x[i:].copy()
    n = min(len(y), int(pre * SR) + 1)
    y[:n] *= np.linspace(0, 1, n) ** 2 if n > 1 else 1
    return y


def attack_rms(x, win=0.12):
    i = onset(x); return rms(x[i:i + int(win * SR)])


def sos(kind, f, order=2, q=None):
    if kind == 'bp': return signal.butter(order, [f[0] / (SR / 2), f[1] / (SR / 2)], 'bandpass', output='sos')
    return signal.butter(order, min(f / (SR / 2), 0.999), 'highpass' if kind == 'hp' else 'lowpass', output='sos')


def hp(x, f, order=2): return signal.sosfilt(sos('hp', f, order), x)
def lp(x, f, order=2): return signal.sosfilt(sos('lp', f, order), x)
def bp(x, f1, f2, order=2): return signal.sosfilt(sos('bp', (f1, f2), order), x)


def biquad(x, kind, f, gain_db=0.0, q=0.707):
    A = 10 ** (gain_db / 40); w = 2 * np.pi * f / SR; c, s = np.cos(w), np.sin(w); al = s / (2 * q)
    if kind == 'peak':
        b = [1 + al * A, -2 * c, 1 - al * A]; a = [1 + al / A, -2 * c, 1 - al / A]
    elif kind == 'low':
        sq = 2 * np.sqrt(A) * al
        b = [A * ((A + 1) - (A - 1) * c + sq), 2 * A * ((A - 1) - (A + 1) * c), A * ((A + 1) - (A - 1) * c - sq)]
        a = [(A + 1) + (A - 1) * c + sq, -2 * ((A - 1) + (A + 1) * c), (A + 1) + (A - 1) * c - sq]
    else:  # high shelf
        sq = 2 * np.sqrt(A) * al
        b = [A * ((A + 1) + (A - 1) * c + sq), -2 * A * ((A - 1) + (A + 1) * c), A * ((A + 1) + (A - 1) * c - sq)]
        a = [(A + 1) - (A - 1) * c + sq, 2 * ((A - 1) - (A + 1) * c), (A + 1) - (A - 1) * c - sq]
    return signal.lfilter(np.array(b) / a[0], np.array(a) / a[0], x)


def eq(x, *bands):
    for k, f, g, *q in bands: x = biquad(x, k, f, g, q[0] if q else 0.707)
    return x


def sat(x, drive=1.0, kind='tanh', os_=4, asym=0.0, mix=1.0):
    if drive <= 0: return x
    y = signal.resample_poly(x, os_, 1)
    if kind == 'tanh':
        y = (np.tanh(drive * y + asym) - np.tanh(asym)) / np.tanh(drive)
    elif kind == 'clip':  # duro pero con rodilla
        z = drive * y + asym; y = np.where(np.abs(z) < 0.8, z, np.sign(z) * (0.8 + 0.2 * np.tanh((np.abs(z) - 0.8) / 0.2))) - asym
        y /= max(1e-9, peak(y))
    elif kind == 'fuzz':  # muy saturado, casi cuadrado
        y = np.sign(y) * (1 - np.exp(-np.abs(drive * y))) ; y /= max(1e-9, 1 - np.exp(-drive))
    elif kind == 'tape':  # asimétrico: armónicos pares, cálido
        z = drive * y; y = np.tanh(z + 0.3 * z * z) - np.tanh(0.0)
        y = signal.resample_poly(y, 1, os_)[:len(x)]; y = hp(y, 20, 2); y *= peak(x) / max(1e-9, peak(y))
        return mix * y + (1 - mix) * x
    y = signal.resample_poly(y, 1, os_)[:len(x)]
    return mix * y + (1 - mix) * x


def env_follow(x, att, rel):
    a = np.exp(-1 / (att * SR)); r = np.exp(-1 / (rel * SR)); e = np.zeros_like(x); v = 0.0; ax = np.abs(x)
    for i in range(len(x)):
        s = ax[i]; v = a * v + (1 - a) * s if s > v else r * v + (1 - r) * s; e[i] = v
    return e


def transient(x, amt=0.5, sus=0.0):
    """amt>0 realza el ataque; sus<0 recorta la cola (como un transient designer)"""
    f = env_follow(x, 0.0004, 0.03); s = env_follow(x, 0.012, 0.03)
    ratio = (f + 1e-6) / (s + 1e-6)
    g = np.clip(ratio, 0.2, 6) ** amt
    if sus: g *= np.clip(s / (peak(s) + 1e-9), 1e-3, 1) ** (-sus * 0.5)
    return x * g


def shape(x, length, hold=0.0, tau=None, fade=0.25):
    """recorta a 'length' s; envolvente exponencial opcional tras 'hold' y fundido final"""
    n = min(len(x), int(length * SR)); y = x[:n].copy(); t = np.arange(n) / SR
    if tau: y *= np.where(t < hold, 1.0, np.exp(-(t - hold) / tau))
    nf = max(1, int(n * fade)); y[n - nf:] *= np.linspace(1, 0, nf) ** 2
    return y


def pad(x, n): return np.concatenate([x, np.zeros(max(0, n - len(x)))]) if len(x) < n else x


def mix(*parts):
    """mix((x, gain, offset_s), ...)"""
    n = max(int(o * SR) + len(x) for x, g, o in parts); y = np.zeros(n)
    for x, g, o in parts: i = int(o * SR); y[i:i + len(x)] += g * x
    return y


def repitch(x, semis):
    if not semis: return x
    r = 2 ** (semis / 12); n = int(len(x) / r)
    return signal.resample(x, n) if n > 8 else x


def ir(length=1.2, tau=0.35, bright=6000, er=True, seed=3):
    g = np.random.default_rng(seed); n = int(length * SR); t = np.arange(n) / SR
    noise = g.standard_normal(n)
    # cola que se oscurece con el tiempo: mezcla de ruido brillante (corto) y oscuro (largo)
    a = lp(noise, bright, 2) * np.exp(-t / (tau * 0.6)); b = lp(noise, bright * 0.35, 2) * np.exp(-t / tau)
    y = a + 0.8 * b
    y[: int(0.004 * SR)] *= np.linspace(0, 1, int(0.004 * SR))
    if er:
        for d, gg in [(0.0073, .5), (0.0117, .38), (0.0191, .3), (0.0243, .24), (0.0331, .18)]:
            i = int(d * SR); y[i] += gg * 6
    return y / np.sqrt(np.sum(y ** 2))


def room(x, mix_=0.2, length=0.6, tau=0.18, bright=7000, seed=3):
    w = signal.fftconvolve(x, ir(length, tau, bright, seed=seed))[: len(x) + int(length * SR)]
    y = pad(x, len(w)) * (1 - mix_ * 0.3) + w * mix_ * 1.4
    return y


def lofi(x, sr2=22050, bits=12, lpf=8000, drive=1.6):
    g = np.gcd(SR, sr2); y = signal.resample_poly(x, sr2 // g, SR // g)
    q = 2 ** (bits - 1); y = np.round(y * q) / q
    y = signal.resample_poly(y, SR // g, sr2 // g)[: len(x)]
    return sat(lp(y, lpf, 2), drive, 'tanh')


def norm_peak(x, pk=0.9): m = peak(x); return x * (pk / m) if m > 0 else x


def finish(x, target_rms=None, pk=0.9, win=0.12, tail_db=-60):
    """normaliza (por energía del ataque si se pide, sin pasar de 'pk'), quita cola inaudible y DC"""
    x = hp(x, 16, 2)
    if target_rms is not None:
        r = attack_rms(x, win); x = x * (target_rms / max(r, 1e-9))
        if peak(x) > pk: x = norm_peak(x, pk)
    else: x = norm_peak(x, pk)
    # recorta la cola por debajo de tail_db (con fundido)
    a = np.abs(x); thr = un(tail_db) * peak(x); idx = np.where(a > thr)[0]
    end = min(len(x), (idx[-1] + int(0.01 * SR)) if len(idx) else len(x))
    x = x[:end]; nf = min(len(x), int(0.006 * SR)); x[len(x) - nf:] *= np.linspace(1, 0, nf)
    return x


def f0_of(x, lo=30, hi=140, t0=0.04, t1=0.2):
    seg = x[int(t0 * SR): int(t1 * SR)]
    if len(seg) < 256: return None
    n = 1 << 16; S = np.abs(np.fft.rfft(seg * np.hanning(len(seg)), n)); fr = np.fft.rfftfreq(n, 1 / SR)
    m = (fr >= lo) & (fr <= hi); i = np.argmax(S * m)
    return float(fr[i])


def encode(x, path, q=2, stereo=None):
    """MP3 VBR (lame) mono o estéreo; devuelve bytes"""
    with tempfile.NamedTemporaryFile(suffix='.wav', delete=False) as f: tmp = f.name
    data = x if stereo is None else np.stack([x, stereo], 1)
    sf.write(tmp, np.clip(data, -1, 1), SR, subtype='PCM_24')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', tmp, '-c:a', 'libmp3lame', '-q:a', str(q), '-ar', str(SR), path], check=True)
    os.unlink(tmp)
    return open(path, 'rb').read()


def write_set(out_dir, rel_id, variants, q=2):
    """escribe variantes como <rel_id>-<i>.<hash>.mp3; devuelve la lista de rutas relativas a assets/snd"""
    paths = []
    base = rel_id.replace('/', os.sep)
    os.makedirs(os.path.join(out_dir, os.path.dirname(base)), exist_ok=True)
    for i, v in enumerate(variants):
        tmp = os.path.join(out_dir, base + f'-{i + 1}.tmp.mp3')
        b = encode(v if not isinstance(v, tuple) else v[0], tmp, q, None if not isinstance(v, tuple) else v[1])
        h = hashlib.sha1(b).hexdigest()[:7]
        name = base + f'-{i + 1}.{h}.mp3'; os.replace(tmp, os.path.join(out_dir, name))
        paths.append(name.replace(os.sep, '/'))
    return paths
