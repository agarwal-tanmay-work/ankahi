// Ankahi lip features, version 2. Must stay identical to ml/lipfeat.py
// (scripts/check-lipfeat.ts compares the two on the same input).
//
// Per frame: 43 lip and chin landmarks in an eye-aligned frame (origin between
// the outer eye corners, x along the eye line, unit = eye distance), so head
// roll, position and distance from the camera drop out, plus 24 mouth blendshapes.
// Per segment: resample to T frames, subtract the segment's mean lip shape,
// standardise, append frame-to-frame differences.

export const OUTER = [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 185, 40, 39, 37, 0, 267, 269, 270, 409];
export const INNER = [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308, 191, 80, 81, 82, 13, 312, 311, 310, 415];
export const CHIN = [152, 148, 377];
export const POINTS = [...OUTER, ...INNER, ...CHIN];
const EYE_R = 33;
const EYE_L = 263;
export const BLEND = [
  "jawOpen", "mouthClose", "mouthDimpleLeft", "mouthDimpleRight", "mouthFrownLeft", "mouthFrownRight", "mouthFunnel",
  "mouthLeft", "mouthLowerDownLeft", "mouthLowerDownRight", "mouthPressLeft", "mouthPressRight", "mouthPucker",
  "mouthRight", "mouthRollLower", "mouthRollUpper", "mouthShrugLower", "mouthShrugUpper", "mouthSmileLeft",
  "mouthSmileRight", "mouthStretchLeft", "mouthStretchRight", "mouthUpperUpLeft", "mouthUpperUpRight",
].sort();
export const N_COORD = POINTS.length * 2; // 86
export const N_FRAME = N_COORD + BLEND.length; // 110
export const T = 24;

export type Pt = { x: number; y: number };

/** One frame -> 110 numbers. Landmarks are MediaPipe-normalised (0..1 of width / height). */
export function frameFeatures(lm: Pt[], width: number, height: number, blend: Record<string, number>): number[] {
  const px = (i: number) => lm[i].x * width;
  const py = (i: number) => lm[i].y * height;
  const vx = px(EYE_L) - px(EYE_R);
  const vy = py(EYE_L) - py(EYE_R);
  const s = Math.hypot(vx, vy) || 1;
  const c = vx / s;
  const sn = vy / s;
  const ox = (px(EYE_R) + px(EYE_L)) / 2;
  const oy = (py(EYE_R) + py(EYE_L)) / 2;
  const out: number[] = new Array(N_FRAME);
  POINTS.forEach((idx, k) => {
    const qx = (px(idx) - ox) / s;
    const qy = (py(idx) - oy) / s;
    out[2 * k] = c * qx + sn * qy;
    out[2 * k + 1] = -sn * qx + c * qy;
  });
  BLEND.forEach((name, k) => (out[N_COORD + k] = blend[name] ?? 0));
  return out;
}

/** Linear interpolation of an n x d sequence to t x d. */
export function resample(seq: number[][], t = T): number[][] {
  const n = seq.length;
  if (n === 1) return Array.from({ length: t }, () => seq[0].slice());
  const out: number[][] = [];
  for (let k = 0; k < t; k++) {
    const pos = (k * (n - 1)) / (t - 1);
    const i0 = Math.floor(pos);
    const i1 = Math.min(i0 + 1, n - 1);
    const w = pos - i0;
    const a = seq[i0];
    const b = seq[i1];
    out.push(a.map((v, j) => v * (1 - w) + b[j] * w));
  }
  return out;
}

/** Subtract the segment's mean lip shape (coordinates only; blendshapes stay absolute). */
export function center(seq: number[][]): number[][] {
  const mean = new Array(N_COORD).fill(0);
  for (const f of seq) for (let j = 0; j < N_COORD; j++) mean[j] += f[j];
  for (let j = 0; j < N_COORD; j++) mean[j] /= seq.length;
  return seq.map((f) => f.map((v, j) => (j < N_COORD ? v - mean[j] : v)));
}

/** n x 110 raw frames -> flat Float32Array of t x 220 (standardised frames, then differences). */
export function prepare(seq: number[][], mean: ArrayLike<number>, std: ArrayLike<number>, t = T): Float32Array {
  const x = center(resample(seq, t)).map((f) => f.map((v, j) => (v - mean[j]) / std[j]));
  const d = N_FRAME * 2;
  const out = new Float32Array(t * d);
  for (let k = 0; k < t; k++) {
    for (let j = 0; j < N_FRAME; j++) {
      out[k * d + j] = x[k][j];
      out[k * d + N_FRAME + j] = k === 0 ? 0 : x[k][j] - x[k - 1][j];
    }
  }
  return out;
}
