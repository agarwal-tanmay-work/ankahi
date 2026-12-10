// Checks the app's fused lip reader (encoder + DTW, src/lib/lipreader.ts) against the Python
// computation used for the published accuracy numbers (ml/train_encoder.py), on real held-out
// clips (scripts/fixtures/fused.json, written by ml/make_fused_fixture.py).
// Usage: npx tsx scripts/check-fused.ts
import { readFileSync } from "node:fs";
import { buildEncoder } from "../src/lib/lipencoder";
import { readFused } from "../src/lib/lipreader";
import type { Example } from "../src/lib/types";

const meta = JSON.parse(readFileSync("public/model/lipenc.json", "utf8"));
const bin = readFileSync("public/model/lipenc.bin");
const enc = buildEncoder(meta, new Float32Array(bin.buffer, bin.byteOffset, bin.byteLength / 4));
const fx = JSON.parse(readFileSync("scripts/fixtures/fused.json", "utf8")) as {
  examples: Example[];
  queries: { truth: string; frames: number[][]; fused: Record<string, number> }[];
};

const top = (s: Record<string, number>) => Object.entries(s).sort((a, b) => b[1] - a[1])[0][0];
let maxDiff = 0;
let same = 0;
for (const q of fx.queries) {
  const r = readFused(enc, q.frames, fx.examples);
  for (const [id, p] of Object.entries(q.fused)) maxDiff = Math.max(maxDiff, Math.abs(p - (r.scores[id] ?? 0)));
  if (top(r.scores) === top(q.fused)) same++;
}
console.log(`fused lip reader: max probability difference vs Python ${maxDiff.toExponential(2)}; same first guess ${same}/${fx.queries.length}`);
process.exit(fx.queries.length >= 5 && maxDiff < 1e-3 && same === fx.queries.length ? 0 : 1);
