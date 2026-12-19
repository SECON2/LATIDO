// LATIDO · limiter.js — limitador de master con anticipación (AudioWorklet) y captura del micro
// Mira 5 ms hacia delante: baja la ganancia ANTES del pico, así sube el volumen sin distorsión ni clics.
// Garantía: la salida nunca pasa del techo (mín. deslizante + suavizado de caja de la misma longitud).
class Limiter extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'drive', defaultValue: 1, minValue: 0, maxValue: 16, automationRate: 'k-rate' },
      { name: 'ceil', defaultValue: 0.891, minValue: 0.05, maxValue: 1, automationRate: 'k-rate' },
      { name: 'release', defaultValue: 0.12, minValue: 0.01, maxValue: 1, automationRate: 'k-rate' },
    ];
  }
  constructor() {
    super();
    const L = this.L = Math.max(8, Math.round(sampleRate * 0.005));
    this.dl = new Float32Array(L); this.dr = new Float32Array(L); this.w = 0;      // retardo de audio (L-1)
    this.qv = new Float64Array(L + 1); this.qi = new Float64Array(L + 1);           // deque del mínimo deslizante
    this.qh = 0; this.qt = 0; this.t = 0;
    this.box = new Float64Array(L).fill(1); this.sum = L; this.bp = 0;               // suavizado de caja
    this.env = 1; this.minG = 1; this.n = 0;
    this.port.onmessage = () => { this.port.postMessage({ gr: this.minG }); this.minG = 1; };
  }
  process(inputs, outputs, params) {
    const out = outputs[0], inp = inputs[0];
    const oL = out[0], oR = out[1] || out[0], n = oL.length;
    const iL = inp && inp[0], iR = inp && (inp[1] || inp[0]);
    const drive = params.drive[0], ceil = params.ceil[0];
    const rc = 1 - Math.exp(-1 / (params.release[0] * sampleRate));
    const L = this.L, Q = L + 1, qv = this.qv, qi = this.qi, box = this.box, dl = this.dl, dr = this.dr;
    let { qh, qt, t, sum, bp, env, w, minG } = this;
    for (let i = 0; i < n; i++) {
      const xl = iL ? iL[i] * drive : 0, xr = iR ? iR[i] * drive : 0;
      const a = Math.max(Math.abs(xl), Math.abs(xr));
      const req = a > ceil ? ceil / a : 1;
      // mínimo de la ganancia necesaria en los próximos L muestras
      while (qt !== qh && qv[(qt - 1 + Q) % Q] >= req) qt = (qt - 1 + Q) % Q;
      qv[qt] = req; qi[qt] = t; qt = (qt + 1) % Q;
      while (qi[qh] <= t - L) qh = (qh + 1) % Q;
      const h = qv[qh];
      // ataque inmediato, suelta con constante de tiempo "release"
      env = h < env ? h : env + (h - env) * rc;
      sum += env - box[bp]; box[bp] = env; bp = (bp + 1) % L;
      const g = sum / L;
      dl[w] = xl; dr[w] = xr; w = (w + 1) % L;
      let yl = dl[w] * g, yr = dr[w] * g;
      if (yl > ceil) yl = ceil; else if (yl < -ceil) yl = -ceil;
      if (yr > ceil) yr = ceil; else if (yr < -ceil) yr = -ceil;
      oL[i] = yl; if (oR !== oL) oR[i] = yr;
      if (g < minG) minG = g;
      t++;
    }
    if ((++this.n & 1023) === 0) { sum = 0; for (let k = 0; k < L; k++) sum += box[k]; } // evita deriva numérica
    Object.assign(this, { qh, qt, t, sum, bp, env, w, minG });
    return true;
  }
}
registerProcessor('latido-limiter', Limiter);

// Captura del micro (tararear → melodía): manda bloques de ~21 ms con su tiempo de contexto
class Cap extends AudioWorkletProcessor {
  constructor() { super(); this.b = new Float32Array(1024); this.n = 0; this.t = 0; this.on = true; this.port.onmessage = e => { if (e.data === 'stop') this.on = false; }; }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (ch && this.on) {
      if (this.n === 0) this.t = currentTime;
      if (this.n + ch.length > this.b.length) { this.port.postMessage({ t: this.t, d: this.b.slice(0, this.n) }); this.n = 0; this.t = currentTime; }
      this.b.set(ch, this.n); this.n += ch.length;
      if (this.n >= 1024) { this.port.postMessage({ t: this.t, d: this.b.slice(0, this.n) }); this.n = 0; }
    }
    return this.on;
  }
}
registerProcessor('latido-cap', Cap);
