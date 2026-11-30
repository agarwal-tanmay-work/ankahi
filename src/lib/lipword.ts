// Word lip-reading model, trained on the Sindhi Lip Reading Dataset (SLRD:
// 30 speakers, 15 everyday and hospital words chosen for laryngectomy patients,
// CC BY 4.0). See ml/train.py. It reads grey mouth crops, so it works for a new
// patient with no practice for the words it knows (water, help, doctor, medicine,
// breath, hot, cold, sleep, fan, clean, stop, family).
//
// The network is small (about 300k numbers), so it runs here in plain
// TypeScript: no extra runtime, offline, nothing leaves the device.
// Layers: 4 x (3x3 conv + ReLU [+ 2x2 max pool]) per frame -> linear ->
// 2 x temporal conv -> mean + max over time -> linear.

export interface LipWordModel {
  words: string[];
  toPhrase: Record<string, string>;
  frames: number;
  height: number;
  width: number;
  run(input: Float32Array): Float32Array; // frames x height x width, standardised
}

interface Meta {
  words: string[];
  to_phrase: Record<string, string>;
  frames: number;
  height: number;
  width: number;
  layers: { kind: "conv2d" | "conv1d" | "linear"; w: number[]; b: number[] }[];
  test?: { input: number[]; logits: number[] };
}

type Layer = { w: Float32Array; b: Float32Array; shape: number[] };

function conv2d(x: Float32Array, c: number, h: number, w: number, L: Layer): Float32Array {
  const [o] = L.shape;
  const out = new Float32Array(o * h * w);
  for (let oc = 0; oc < o; oc++) {
    const bias = L.b[oc];
    const ob = oc * h * w;
    for (let i = 0; i < h * w; i++) out[ob + i] = bias;
    for (let ic = 0; ic < c; ic++) {
      const xb = ic * h * w;
      const wb = (oc * c + ic) * 9;
      for (let ky = 0; ky < 3; ky++) {
        for (let kx = 0; kx < 3; kx++) {
          const k = L.w[wb + ky * 3 + kx];
          if (k === 0) continue;
          const dy = ky - 1;
          const dx = kx - 1;
          const y0 = Math.max(0, -dy);
          const y1 = Math.min(h, h - dy);
          const x0 = Math.max(0, -dx);
          const x1 = Math.min(w, w - dx);
          for (let y = y0; y < y1; y++) {
            const orow = ob + y * w;
            const irow = xb + (y + dy) * w + dx;
            for (let xx = x0; xx < x1; xx++) out[orow + xx] += k * x[irow + xx];
          }
        }
      }
    }
  }
  for (let i = 0; i < out.length; i++) if (out[i] < 0) out[i] = 0;
  return out;
}

function maxPool2(x: Float32Array, c: number, h: number, w: number): Float32Array {
  const oh = h >> 1;
  const ow = w >> 1;
  const out = new Float32Array(c * oh * ow);
  for (let ch = 0; ch < c; ch++)
    for (let y = 0; y < oh; y++)
      for (let xx = 0; xx < ow; xx++) {
        const i = ch * h * w + 2 * y * w + 2 * xx;
        out[ch * oh * ow + y * ow + xx] = Math.max(x[i], x[i + 1], x[i + w], x[i + w + 1]);
      }
  return out;
}

/** 4x8 -> 2x4 adaptive average pool (each output averages a 2x2 block). */
function avgPool2(x: Float32Array, c: number, h: number, w: number): Float32Array {
  const oh = h >> 1;
  const ow = w >> 1;
  const out = new Float32Array(c * oh * ow);
  for (let ch = 0; ch < c; ch++)
    for (let y = 0; y < oh; y++)
      for (let xx = 0; xx < ow; xx++) {
        const i = ch * h * w + 2 * y * w + 2 * xx;
        out[ch * oh * ow + y * ow + xx] = (x[i] + x[i + 1] + x[i + w] + x[i + w + 1]) / 4;
      }
  return out;
}

function linear(x: Float32Array, L: Layer, relu: boolean): Float32Array {
  const [o, n] = L.shape;
  const out = new Float32Array(o);
  for (let i = 0; i < o; i++) {
    let s = L.b[i];
    const wb = i * n;
    for (let j = 0; j < n; j++) s += L.w[wb + j] * x[j];
    out[i] = relu && s < 0 ? 0 : s;
  }
  return out;
}

/** x: channels x T. Kernel 5, padding 2, ReLU. */
function conv1d(x: Float32Array, c: number, t: number, L: Layer): Float32Array {
  const [o, , k] = L.shape;
  const pad = k >> 1;
  const out = new Float32Array(o * t);
  for (let oc = 0; oc < o; oc++)
    for (let ti = 0; ti < t; ti++) {
      let s = L.b[oc];
      for (let ic = 0; ic < c; ic++) {
        const wb = (oc * c + ic) * k;
        const xb = ic * t;
        for (let kk = 0; kk < k; kk++) {
          const tt = ti + kk - pad;
          if (tt >= 0 && tt < t) s += L.w[wb + kk] * x[xb + tt];
        }
      }
      out[oc * t + ti] = s < 0 ? 0 : s;
    }
  return out;
}

export function buildModel(meta: Meta, weights: Float32Array): LipWordModel {
  let off = 0;
  const layers: Layer[] = meta.layers.map((l) => {
    const wn = l.w.reduce((a, b) => a * b, 1);
    const bn = l.b.reduce((a, b) => a * b, 1);
    const layer = { w: weights.subarray(off, off + wn), b: weights.subarray(off + wn, off + wn + bn), shape: l.w };
    off += wn + bn;
    return layer;
  });
  if (off !== weights.length) throw new Error(`lip model: expected ${off} weights, got ${weights.length}`);
  const [c1, c2, c3, c4, proj, t1, t2, head] = layers;
  const { frames: T, height: H, width: W } = meta;

  const run = (input: Float32Array): Float32Array => {
    const feat = proj.shape[0];
    const seq = new Float32Array(feat * T); // channels x T
    for (let f = 0; f < T; f++) {
      let x = input.subarray(f * H * W, (f + 1) * H * W) as Float32Array;
      let h = H;
      let w = W;
      let c = 1;
      for (const L of [c1, c2, c3]) {
        x = maxPool2(conv2d(x, c, h, w, L), L.shape[0], h, w);
        c = L.shape[0];
        h >>= 1;
        w >>= 1;
      }
      x = avgPool2(conv2d(x, c, h, w, c4), c4.shape[0], h, w);
      const v = linear(x, proj, true);
      for (let i = 0; i < feat; i++) seq[i * T + f] = v[i];
    }
    let s = conv1d(seq, feat, T, t1);
    s = conv1d(s, t1.shape[0], T, t2);
    const ch = t2.shape[0];
    const pooled = new Float32Array(2 * ch);
    for (let i = 0; i < ch; i++) {
      let sum = 0;
      let mx = -Infinity;
      for (let f = 0; f < T; f++) {
        const val = s[i * T + f];
        sum += val;
        if (val > mx) mx = val;
      }
      pooled[i] = sum / T;
      pooled[ch + i] = mx;
    }
    return linear(pooled, head, false);
  };

  return { words: meta.words, toPhrase: meta.to_phrase, frames: T, height: H, width: W, run };
}

let loading: Promise<LipWordModel | null> | null = null;

/** Loads /model/lipword.{json,bin}. Resolves to null if the files are missing. */
export function loadLipWord(): Promise<LipWordModel | null> {
  loading ??= (async () => {
    try {
      const [meta, bin] = await Promise.all([
        fetch("/model/lipword.json").then((r) => (r.ok ? (r.json() as Promise<Meta>) : Promise.reject())),
        fetch("/model/lipword.bin").then((r) => (r.ok ? r.arrayBuffer() : Promise.reject())),
      ]);
      const model = buildModel(meta, new Float32Array(bin));
      // Warm up once so the first real word isn't slowed by the JavaScript compiler.
      setTimeout(() => model.run(new Float32Array(model.frames * model.height * model.width)), 500);
      return model;
    } catch {
      return null;
    }
  })();
  return loading;
}

/** Resample crops (each height x width, 0..255 grey) to the model's frame count and standardise. */
export function prepare(crops: Uint8ClampedArray[], m: LipWordModel): Float32Array {
  const size = m.height * m.width;
  const out = new Float32Array(m.frames * size);
  for (let f = 0; f < m.frames; f++) {
    const src = crops[Math.min(crops.length - 1, Math.round((f * (crops.length - 1)) / Math.max(1, m.frames - 1)))];
    out.set(src, f * size);
  }
  let mean = 0;
  for (let i = 0; i < out.length; i++) mean += out[i];
  mean /= out.length;
  let v = 0;
  for (let i = 0; i < out.length; i++) v += (out[i] - mean) ** 2;
  const std = Math.sqrt(v / (out.length - 1)) + 1e-5;
  for (let i = 0; i < out.length; i++) out[i] = (out[i] - mean) / std;
  return out;
}

/** Phrase probabilities from one mouthed word. Words with no Ankahi phrase are dropped. */
export function wordScores(m: LipWordModel, crops: Uint8ClampedArray[]): { scores: Record<string, number>; top: string; p: number } {
  const logits = m.run(prepare(crops, m));
  const mx = Math.max(...logits);
  const exps = Array.from(logits, (l) => Math.exp(l - mx));
  const total = exps.reduce((a, b) => a + b, 0);
  const scores: Record<string, number> = {};
  let top = "";
  let p = 0;
  m.words.forEach((w, i) => {
    const prob = exps[i] / total;
    if (prob > p) {
      p = prob;
      top = w;
    }
    const id = m.toPhrase[w];
    if (id) scores[id] = (scores[id] ?? 0) + prob;
  });
  return { scores, top, p };
}
