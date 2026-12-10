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
  stillBeforeMs: 300, // stillness that arms the segmenter: after it, the next movement can start a segment
  dipMs: 150, // a pause this short while a movement is starting does not cancel it
  stillEndMs: 550, // stillness that ends a segment (long enough to bridge a pause inside a phrase)
  minFrames: 6, // shorter segments are twitches or dropped frames, not phrases
  minMotionMs: 200, // lip movement shorter than this is a twitch: deliberate single words move the lips >= 267 ms in 99% of MIRACL-VC1 takes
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

/** Still frames kept on each side of the movement, matching Teach (Record.tsx trim) and training (ml/lipdata.py trim_still). */
const PAD = 2;

/** Feed one frame at a time; returns a finished segment (frames) when one ends.
 *  The segment is the movement plus PAD frames either side: the stillness that ends a
 *  segment is not part of the phrase, and keeping it would make live readings look
 *  different from the taught examples. */
export class Segmenter {
  private prev: number[] | null = null;
  private frames: number[][] = [];
  private pre: number[][] = []; // the last few frames before movement starts
  private lastMovingIdx = -1;
  private firstMovingAt = 0; // time of the segment's first and last moving frames
  private lastMovingAt = 0;
  private active = false;
  private armed = false; // the face has been still for stillBeforeMs since the last segment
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
        // A brief hold while the lips start moving belongs to the same movement.
        if (this.movingCount > 0 && t - this.lastMovingAt < TUNING.dipMs) {
          this.frames.push(vec);
          this.keepPre(vec);
          return null;
        }
        this.movingCount = 0;
        this.frames = [];
        if (this.stillSince === 0) this.stillSince = t;
        if (t - this.stillSince >= TUNING.stillBeforeMs) this.armed = true;
        this.keepPre(vec);
        return null;
      }
      // Moving: start from a little stillness before it. Armed if the face was still long enough
      // (continuous talking never arms it, so a segment never starts mid-sentence).
      if (this.movingCount === 0) {
        if (this.stillSince && t - this.stillSince >= TUNING.stillBeforeMs) this.armed = true;
        this.frames = [...this.pre];
        this.firstMovingAt = t;
      }
      this.lastMovingAt = t;
      this.movingCount++;
      this.stillSince = 0;
      this.frames.push(vec);
      this.lastMovingIdx = this.frames.length - 1;
      this.keepPre(vec);
      if (this.movingCount >= TUNING.startFrames && this.armed) {
        this.active = true;
        this.startedAt = t;
      }
      return null;
    }

    this.frames.push(vec);
    if (moving) {
      this.stillSince = 0;
      this.lastMovingIdx = this.frames.length - 1;
      this.lastMovingAt = t;
    } else if (this.stillSince === 0) this.stillSince = t;

    const duration = t - this.startedAt;
    const ended =
      (this.stillSince !== 0 && t - this.stillSince >= TUNING.stillEndMs) || duration >= TUNING.maxSegmentMs;
    if (!ended) return null;

    const seg = this.frames.slice(0, Math.min(this.frames.length, this.lastMovingIdx + 1 + PAD));
    const motionMs = this.lastMovingAt - this.firstMovingAt;
    this.reset(t);
    return motionMs >= TUNING.minMotionMs && seg.length >= TUNING.minFrames ? seg : null;
  }

  private keepPre(vec: number[]) {
    this.pre.push(vec);
    if (this.pre.length > PAD) this.pre.shift();
  }

  reset(t = performance.now()) {
    this.frames = [];
    this.pre = [];
    this.lastMovingIdx = -1;
    this.armed = false;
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
