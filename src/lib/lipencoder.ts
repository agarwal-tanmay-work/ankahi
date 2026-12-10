// Ankahi's lip-signature encoder (v2). A small temporal convolution network, pre-trained on
// full-face video from GRID (CC BY 4.0) and CREMA-D (ODbL) with MediaPipe features identical
// to ours (ml/train_encoder.py). It turns any mouthed segment into a 128-number signature;
// repetitions of the same phrase land close together even across different people.
// A patient's few taught examples become prototypes, and a new segment is matched by
// cosine similarity (few-shot, like LipLearner, CHI 2023). Runs here in plain TypeScript.
import { N_FRAME, prepare } from "./lipfeat";
import type { Example, Scores } from "./types";

interface Meta {
  version: number;
  frames: number;
  dims: number;
  mean: number[];
  std: number[];
  layers: { kind: "conv1d" | "linear"; w: number[]; b: number[] }[];
  test?: { seq: number[][]; embedding: number[] };
}
type Layer = { w: Float32Array; b: Float32Array; shape: number[] };

export interface LipEncoder {
  frames: number;
  mean: Float32Array;
  std: Float32Array;
  embed(seq: number[][]): Float32Array;
}

/** x: channels x T, kernel k, padding k/2, ReLU. */
function conv1d(x: Float32Array, c: number, t: number, L: Layer): Float32Array {
  const [o, , k] = L.shape;
  const pad = k >> 1;
  const out = new Float32Array(o * t);
  const w = L.w;
  // Accumulate whole output rows: for each (output, input, tap), one tight loop over time.
  for (let oc = 0; oc < o; oc++) {
    const ob = oc * t;
    const bias = L.b[oc];
    for (let ti = 0; ti < t; ti++) out[ob + ti] = bias;
    for (let ic = 0; ic < c; ic++) {
      const wb = (oc * c + ic) * k;
      const xb = ic * t;
      for (let kk = 0; kk < k; kk++) {
        const wv = w[wb + kk];
        const shift = kk - pad;
        const t0 = shift < 0 ? -shift : 0;
        const t1 = shift > 0 ? t - shift : t;
        const base = xb + shift;
        for (let ti = t0; ti < t1; ti++) out[ob + ti] += wv * x[base + ti];
      }
    }
    for (let ti = 0; ti < t; ti++) if (out[ob + ti] < 0) out[ob + ti] = 0;
  }
  return out;
}

export function buildEncoder(meta: Meta, weights: Float32Array): LipEncoder {
  let off = 0;
  const layers: Layer[] = meta.layers.map((l) => {
    const wn = l.w.reduce((a, b) => a * b, 1);
    const bn = l.b.reduce((a, b) => a * b, 1);
    const layer = { w: weights.subarray(off, off + wn), b: weights.subarray(off + wn, off + wn + bn), shape: l.w };
    off += wn + bn;
    return layer;
  });
  if (off !== weights.length) throw new Error(`lip encoder: expected ${off} weights, got ${weights.length}`);
  const convs = layers.filter((_, i) => meta.layers[i].kind === "conv1d");
  const proj = layers[layers.length - 1];
  const T = meta.frames;
  const mean = Float32Array.from(meta.mean);
  const std = Float32Array.from(meta.std);

  const embed = (seq: number[][]): Float32Array => {
    const flat = prepare(seq, mean, std, T); // T x 220, frame-major
    const d = 2 * N_FRAME;
    let x: Float32Array = new Float32Array(d * T); // channels x T
    for (let k = 0; k < T; k++) for (let j = 0; j < d; j++) x[j * T + k] = flat[k * d + j];
    let c = d;
    for (const L of convs) {
      x = conv1d(x, c, T, L);
      c = L.shape[0];
    }
    const pooled = new Float32Array(2 * c);
    for (let i = 0; i < c; i++) {
      let sum = 0;
      let mx = -Infinity;
      for (let k = 0; k < T; k++) {
        const v = x[i * T + k];
        sum += v;
        if (v > mx) mx = v;
      }
      pooled[i] = sum / T;
      pooled[c + i] = mx;
    }
    const [o, n] = proj.shape;
    const out = new Float32Array(o);
    let norm = 0;
    for (let i = 0; i < o; i++) {
      let s = proj.b[i];
      for (let j = 0; j < n; j++) s += proj.w[i * n + j] * pooled[j];
      out[i] = s;
      norm += s * s;
    }
    norm = Math.sqrt(norm) || 1;
    for (let i = 0; i < o; i++) out[i] /= norm;
    return out;
  };
  return { frames: T, mean, std, embed };
}

let loading: Promise<LipEncoder | null> | null = null;
export function loadEncoder(): Promise<LipEncoder | null> {
  loading ??= (async () => {
    try {
      const [meta, bin] = await Promise.all([
        fetch("/model/lipenc.json").then((r) => (r.ok ? (r.json() as Promise<Meta>) : Promise.reject())),
        fetch("/model/lipenc.bin").then((r) => (r.ok ? r.arrayBuffer() : Promise.reject())),
      ]);
      return buildEncoder(meta, new Float32Array(bin));
    } catch {
      return null;
    }
  })();
  return loading;
}

const cache = new WeakMap<number[][], Float32Array>();
function signature(enc: LipEncoder, frames: number[][]): Float32Array {
  let e = cache.get(frames);
  if (!e) {
    e = enc.embed(frames);
    cache.set(frames, e);
  }
  return e;
}

/**
 * Computes the examples' signatures ahead of time, a few per tick so the screen stays responsive.
 * After this, recognising a mouthed phrase only needs one new signature (tens of milliseconds).
 */
export async function warmUp(enc: LipEncoder, examples: Example[]): Promise<void> {
  let n = 0;
  for (const ex of examples) {
    if (!isV2(ex) || cache.has(ex.frames)) continue;
    signature(enc, ex.frames);
    if (++n % 4 === 0) await new Promise((r) => setTimeout(r, 0));
  }
}

/** Usable v2 examples: 110 numbers per frame and at least 6 frames. */
export const isV2 = (ex: Example) => ex.frames.length >= 6 && ex.frames[0]?.length === N_FRAME;

export interface LipResult {
  scores: Scores; // probability per phrase (sums to 1)
  similarity: Record<string, number>; // cosine to each phrase prototype
  best: number; // highest cosine similarity
}

/**
 * Few-shot classification. Each phrase's prototype is the mean signature of its examples
 * (the patient's own examples are weighted double). Probabilities: softmax(cosine / TEMP).
 */
export const TEMP = 0.06;
export function classifyWithEncoder(enc: LipEncoder, segment: number[][], examples: Example[]): LipResult {
  const q = signature(enc, segment);
  const sums = new Map<string, { v: Float32Array; w: number }>();
  for (const ex of examples) {
    if (!isV2(ex)) continue;
    const s = signature(enc, ex.frames);
    const weight = ex.by === "starter" ? 1 : 2;
    let acc = sums.get(ex.phraseId);
    if (!acc) sums.set(ex.phraseId, (acc = { v: new Float32Array(s.length), w: 0 }));
    for (let i = 0; i < s.length; i++) acc.v[i] += weight * s[i];
    acc.w += weight;
  }
  const similarity: Record<string, number> = {};
  let best = -1;
  for (const [id, { v }] of sums) {
    let dot = 0;
    let norm = 0;
    for (let i = 0; i < v.length; i++) {
      dot += v[i] * q[i];
      norm += v[i] * v[i];
    }
    const cos = dot / (Math.sqrt(norm) || 1);
    similarity[id] = cos;
    if (cos > best) best = cos;
  }
  const ids = Object.keys(similarity);
  const exps = ids.map((id) => Math.exp((similarity[id] - best) / TEMP));
  const total = exps.reduce((a, b) => a + b, 0) || 1;
  const scores: Scores = {};
  ids.forEach((id, i) => (scores[id] = exps[i] / total));
  return { scores, similarity, best };
}
