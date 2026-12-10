// One entry point for reading a mouthed segment against the patient's examples:
// the pre-trained lip-signature encoder when its model is available (few-shot,
// cosine to phrase prototypes), otherwise dynamic time warping on the same v2 features.
import { center, N_COORD } from "./lipfeat";
import { classifyWithEncoder, isV2, loadEncoder, warmUp, type LipEncoder } from "./lipencoder";
import { dtw } from "./lips";
import type { Example, Scores } from "./types";

export interface Reading {
  scores: Scores; // probability per phrase
  best: number; // encoder: best cosine similarity (0..1); DTW: -1
  method: "encoder" | "dtw" | "none";
}

/** Below this cosine similarity to every taught phrase, the segment is probably not a taught phrase. */
export const UNSURE_BELOW = 0.55;

let encoder: LipEncoder | null = null;
export async function loadLipReader(): Promise<"encoder" | "dtw"> {
  encoder = await loadEncoder();
  return encoder ? "encoder" : "dtw";
}
export const readerMethod = () => (encoder ? "encoder" : "dtw");

/** Pre-computes example signatures in the background (call once the examples are loaded). */
export function prepareExamples(examples: Example[]): Promise<void> {
  return encoder ? warmUp(encoder, examples) : Promise.resolve();
}

/** DTW features: centred lip shape (scaled so a typical movement ~ a blendshape change) + blendshapes. */
function dtwFeatures(seq: number[][]): number[][] {
  return center(seq).map((f) => f.map((v, j) => (j < N_COORD ? v * 8 : v)));
}

export function readWithDtw(segment: number[][], examples: Example[]): Scores {
  const q = dtwFeatures(segment);
  const byPhrase = new Map<string, number[]>();
  for (const ex of examples) {
    const d = dtw(q, dtwFeatures(ex.frames));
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
  const sorted = ids.map((id) => dist[id]).sort((a, b) => a - b);
  const temp = Math.max(0.1 * (sorted[Math.floor(sorted.length / 2)] || 1), 1e-6);
  const exps = ids.map((id) => Math.exp(-(dist[id] - sorted[0]) / temp));
  const total = exps.reduce((s, x) => s + x, 0);
  const out: Scores = {};
  ids.forEach((id, i) => (out[id] = exps[i] / total));
  return out;
}

export function readLips(segment: number[][], examples: Example[]): Reading {
  const usable = examples.filter(isV2);
  if (!usable.length || segment.length < 4) return { scores: {}, best: -1, method: "none" };
  if (encoder) {
    const r = classifyWithEncoder(encoder, segment, usable);
    return { scores: r.scores, best: r.best, method: "encoder" };
  }
  return { scores: readWithDtw(segment, usable), best: -1, method: "dtw" };
}
