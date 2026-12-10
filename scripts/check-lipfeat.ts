// Proves the browser lip features (src/lib/lipfeat.ts) equal the Python ones (ml/lipfeat.py)
// that the models are trained on. Fixture: python ml/make_feat_fixture.py
import { readFileSync } from "node:fs";
import { frameFeatures, prepare, type Pt } from "../src/lib/lipfeat";

type Fixture = {
  width: number;
  height: number;
  frames: { lm: number[][]; blend: Record<string, number> }[];
  raw: number[][];
  mean: number[];
  std: number[];
  prepared: number[];
};
const fx = JSON.parse(readFileSync("scripts/fixtures/lipfeat.json", "utf8")) as Fixture;
const raw = fx.frames.map((f) => frameFeatures(f.lm.map(([x, y]) => ({ x, y }) as Pt), fx.width, fx.height, f.blend));
let worstRaw = 0;
raw.forEach((row, i) => row.forEach((v, j) => (worstRaw = Math.max(worstRaw, Math.abs(v - fx.raw[i][j])))));
const prep = prepare(raw, fx.mean, fx.std);
let worstPrep = 0;
prep.forEach((v, i) => (worstPrep = Math.max(worstPrep, Math.abs(v - fx.prepared[i]))));
console.log(`frame features max difference ${worstRaw.toExponential(2)}; prepared input max difference ${worstPrep.toExponential(2)}`);
process.exit(worstRaw < 1e-4 && worstPrep < 1e-3 ? 0 : 1);
