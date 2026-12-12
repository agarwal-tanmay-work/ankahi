// One entry point for reading a mouthed segment against the patient's examples.
//
// With the encoder model loaded, the reading FUSES two complementary methods
// (the same computation as ml/train_encoder.py, evaluated in ml/encoder_metrics.json):
//   - the pre-trained lip-signature encoder: cosine to each phrase's prototype, softmax(cos / 0.06).
//     Robust to a different day, mood or speaking style, and to other people's examples.
//   - dynamic time warping on the same standardised v2 features: mean distance to the 3 closest
//     examples, softmax(-d / (0.1 x median d)). Precise when the patient repeats a phrase the way
//     they taught it.
// p = 0.5 x encoder + 0.5 x DTW. When one method is unsure its probabilities are flat, so the
// confident one decides. Without the model, DTW alone (older hand-scaled features).
import { center, N_COORD } from "./lipfeat";
import { classifyWithEncoder, isV2, loadEncoder, warmUp, type LipEncoder } from "./lipencoder";
import { dtw } from "./lips";
import type { Example, Scores } from "./types";

export interface Reading {
  scores: Scores; // probability per phrase
  best: number; // best cosine similarity to a phrase prototype (encoder); -1 without the encoder
  method: "fused" | "dtw" | "none";
}

/** Below this cosine similarity to every taught phrase, the segment is probably not a taught phrase. */
export const UNSURE_BELOW = 0.65; // MIRACL calibration: keeps 82% of taught phrases, rejects 93% of untaught ones
/** Share of the encoder in the fused probabilities (the rest is DTW). */
export const ENCODER_WEIGHT = 0.5;

let encoder: LipEncoder | null = null;
export async function loadLipReader(): Promise<"fused" | "dtw"> {
  encoder = await loadEncoder();
  return encoder ? "fused" : "dtw";
}
export const readerMethod = () => (encoder ? "fused" : "dtw");

const featCache = new WeakMap<number[][], number[][]>();

/**
 * DTW features. With the encoder: centred frames standardised with the model's mean and std
 * (exactly ml/train_encoder.py dtw_feats). Without: centred lip shape scaled so a typical
 * movement is about one blendshape change.
 */
function dtwFeatures(seq: number[][], enc: LipEncoder | null): number[][] {
  const c = center(seq);
  if (enc) return c.map((f) => f.map((v, j) => (v - enc.mean[j]) / enc.std[j]));
  return c.map((f) => f.map((v, j) => (j < N_COORD ? v * 8 : v)));
}

function exampleFeatures(ex: Example, enc: LipEncoder | null): number[][] {
  if (!enc) return dtwFeatures(ex.frames, null);
  let f = featCache.get(ex.frames);
  if (!f) featCache.set(ex.frames, (f = dtwFeatures(ex.frames, enc)));
  return f;
}

/** Pre-computes example signatures and DTW features in the background (call once the examples are loaded). */
export async function prepareExamples(examples: Example[]): Promise<void> {
  if (!encoder) return;
  await warmUp(encoder, examples);
  for (const ex of examples) if (isV2(ex)) exampleFeatures(ex, encoder);
}

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** DTW probabilities: mean distance to the 3 closest examples of each phrase, softmax(-d / (0.1 x median d)). */
export function readWithDtw(segment: number[][], examples: Example[], enc: LipEncoder | null = encoder): Scores {
  const q = dtwFeatures(segment, enc);
  const byPhrase = new Map<string, number[]>();
  for (const ex of examples) {
    const d = dtw(q, exampleFeatures(ex, enc));
    const list = byPhrase.get(ex.phraseId) ?? [];
    list.push(d);
    byPhrase.set(ex.phraseId, list);
  }
  const dist: Record<string, number> = {};
  for (const [id, ds] of byPhrase) {
    ds.sort((a, b) => a - b);
    const top = ds.slice(0, 3);
    dist[id] = top.reduce((s, x) => s + x, 0) / top.length;
  }
  const ids = Object.keys(dist);
  if (!ids.length) return {};
  const values = ids.map((id) => dist[id]);
  const min = Math.min(...values);
  const temp = Math.max(0.1 * (median(values) || 1), 1e-6);
  const exps = values.map((d) => Math.exp(-(d - min) / temp));
  const total = exps.reduce((s, x) => s + x, 0);
  const out: Scores = {};
  ids.forEach((id, i) => (out[id] = exps[i] / total));
  return out;
}

/** Encoder and DTW probabilities averaged (see the top of this file). */
export function readFused(enc: LipEncoder, segment: number[][], examples: Example[]): Reading {
  const e = classifyWithEncoder(enc, segment, examples);
  const d = readWithDtw(segment, examples, enc);
  const scores: Scores = {};
  for (const id of Object.keys(e.scores)) scores[id] = ENCODER_WEIGHT * e.scores[id] + (1 - ENCODER_WEIGHT) * (d[id] ?? 0);
  return { scores, best: e.best, method: "fused" };
}

export function readLips(segment: number[][], examples: Example[]): Reading {
  const usable = examples.filter(isV2);
  if (!usable.length || segment.length < 4) return { scores: {}, best: -1, method: "none" };
  if (encoder) return readFused(encoder, segment, usable);
  return { scores: readWithDtw(segment, usable, null), best: -1, method: "dtw" };
}
