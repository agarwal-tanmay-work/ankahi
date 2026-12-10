// Lip reading for a fixed phrase list:
//  1. features: jawOpen + every MediaPipe blendshape starting with "mouth"
//  2. segmenter: finds where a silently mouthed phrase starts and ends
//  3. classifier: dynamic time warping against stored examples, k nearest
// All numbers below are starting points. Tune them on your own recordings.
import { N_COORD, N_FRAME } from "./lipfeat";
import type { Example, Scores } from "./types";

export const TUNING = {
  motionStart: 0.0035, // mean lip-coordinate change per frame that counts as "moving" (v2; calibrated on GRID: silence median 0.0013, speech 0.0048)
  startFrames: 3, // consecutive moving frames needed to start a segment
  stillBeforeMs: 300, // stillness required before a new segment can start
  stillEndMs: 550, // stillness that ends a segment (long enough to bridge a pause inside a phrase)
  minFrames: 6, // shorter segments are twitches or dropped frames, not phrases
  minSegmentMs: 300,
  maxSegmentMs: 4000,
  k: 3, // nearest examples averaged per phrase
  band: 10, // DTW window in frames
};

let featureNames: string[] | null = null;

// Lip-shape measurements are small numbers (about 0..0.4); this brings them
// to roughly the same range as blendshape scores (0..1) so both count.
const GEO_WEIGHT = 3;

/** One frame's features: jawOpen + all "mouth*" blendshapes + 4 lip-shape measurements. */
export function featureVector(blend: Record<string, number>, geo: number[] = []): number[] {
  if (!featureNames) {
    featureNames = Object.keys(blend)
      .filter((n) => n === "jawOpen" || n.startsWith("mouth"))
      .sort();
  }
  return [...featureNames.map((n) => blend[n] ?? 0), ...geo.map((g) => g * GEO_WEIGHT)];
}

/**
 * Frame-to-frame movement. For v2 frames (110 numbers): the mean absolute change of the 86
 * aligned lip/chin coordinates (identical to ml/lipdata.py motion()). Older frames: summed change.
 */
export function motion(a: number[], b: number[]): number {
  if (a.length === N_FRAME) {
    let s = 0;
    for (let i = 0; i < N_COORD; i++) s += Math.abs(a[i] - b[i]);
    return s / N_COORD;
  }
  let s = 0;
  for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]);
  return s;
}

/** Feed one frame at a time; returns a finished segment (frames) when one ends. */
export class Segmenter {
  private prev: number[] | null = null;
  private frames: number[][] = [];
  private active = false;
  private movingCount = 0;
  private stillSince = 0;
  private startedAt = 0;
  lastMotionAt = 0;

  push(vec: number[], t: number): number[][] | null {
    if (this.prev === null) {
      // First frame: start the stillness clock on the caller's time base.
      this.stillSince = t;
      this.lastMotionAt = t;
    }
    const m = this.prev ? motion(vec, this.prev) : 0;
    this.prev = vec;
    const moving = m > TUNING.motionStart;
    if (moving) this.lastMotionAt = t;

    if (!this.active) {
      if (!moving) {
        this.movingCount = 0;
        this.frames = [];
        if (this.stillSince === 0) this.stillSince = t;
        return null;
      }
      // Moving: remember when stillness ended, collect a few lead-in frames.
      if (this.movingCount === 0) this.leadStillMs = this.stillSince ? t - this.stillSince : 0;
      this.movingCount++;
      this.stillSince = 0;
      this.frames.push(vec);
      if (this.movingCount >= TUNING.startFrames && this.leadStillMs >= TUNING.stillBeforeMs) {
        this.active = true;
        this.startedAt = t;
      }
      return null;
    }

    this.frames.push(vec);
    if (moving) this.stillSince = 0;
    else if (this.stillSince === 0) this.stillSince = t;

    const duration = t - this.startedAt;
    const ended =
      (this.stillSince !== 0 && t - this.stillSince >= TUNING.stillEndMs) || duration >= TUNING.maxSegmentMs;
    if (!ended) return null;

    const seg = this.frames;
    this.reset(t);
    return duration >= TUNING.minSegmentMs && seg.length >= TUNING.minFrames ? seg : null;
  }

  private leadStillMs = 0;

  reset(t = performance.now()) {
    this.frames = [];
    this.active = false;
    this.movingCount = 0;
    this.stillSince = t;
  }

  get isActive() {
    return this.active;
  }
}

function frameDist(a: number[], b: number[]): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) {
    const d = a[i] - b[i];
    s += d * d;
  }
  return Math.sqrt(s);
}

/** Length-normalised DTW distance with a Sakoe-Chiba band. */
export function dtw(a: number[][], b: number[][]): number {
  const n = a.length;
  const m = b.length;
  if (!n || !m) return Infinity;
  const w = Math.max(TUNING.band, Math.abs(n - m));
  let prev = new Float64Array(m + 1).fill(Infinity);
  let cur = new Float64Array(m + 1).fill(Infinity);
  prev[0] = 0;
  for (let i = 1; i <= n; i++) {
    cur.fill(Infinity);
    const lo = Math.max(1, i - w);
    const hi = Math.min(m, i + w);
    for (let j = lo; j <= hi; j++) {
      const c = frameDist(a[i - 1], b[j - 1]);
      cur[j] = c + Math.min(prev[j], cur[j - 1], prev[j - 1]);
    }
    [prev, cur] = [cur, prev];
  }
  return prev[m] / (n + m);
}

/**
 * Probability for every phrase that has at least one example.
 * distance = mean of the k closest examples; p = softmax(-d / (0.1 x median d)).
 */
export function classify(segment: number[][], examples: Example[]): Scores {
  const byPhrase = new Map<string, number[]>();
  for (const ex of examples) {
    if (!ex.frames.length || ex.frames[0].length !== segment[0].length) continue;
    const d = dtw(segment, ex.frames);
    const list = byPhrase.get(ex.phraseId) ?? [];
    list.push(d);
    byPhrase.set(ex.phraseId, list);
  }
  const dist: Record<string, number> = {};
  for (const [id, ds] of byPhrase) {
    ds.sort((x, y) => x - y);
    const top = ds.slice(0, TUNING.k);
    dist[id] = top.reduce((s, x) => s + x, 0) / top.length;
  }
  const ids = Object.keys(dist);
  if (!ids.length) return {};
  const sorted = ids.map((id) => dist[id]).sort((x, y) => x - y);
  const median = sorted[Math.floor(sorted.length / 2)] || 1;
  const temp = Math.max(0.1 * median, 1e-6);
  const exps = ids.map((id) => Math.exp(-(dist[id] - sorted[0]) / temp));
  const total = exps.reduce((s, x) => s + x, 0);
  const out: Scores = {};
  ids.forEach((id, i) => (out[id] = exps[i] / total));
  return out;
}
