// Which answers can the lips tell apart reliably? Reads every take against everyone's other takes
// once, then grows the set of lip answers greedily (starting from the must-haves), always adding the
// answer that keeps accuracy highest, and prints the accuracy for each set size.
//   npx tsx scripts/pick-lip-set.ts <file.json> <file.json>
import { readFileSync } from "node:fs";
import { buildEncoder } from "../src/lib/lipencoder";
import { readFused } from "../src/lib/lipreader";
import type { Example } from "../src/lib/types";

const meta = JSON.parse(readFileSync("public/model/lipenc.json", "utf8"));
const bin = readFileSync("public/model/lipenc.bin");
const enc = buildEncoder(meta, new Float32Array(bin.buffer, bin.byteOffset, bin.byteLength / 4));
const all = process.argv.slice(2).flatMap((f) => JSON.parse(readFileSync(f, "utf8")) as Example[]);
const ids = [...new Set(all.map((x) => x.phraseId))];
const MUST = ["cant_breathe", "water", "pain", "call_nurse", "yes", "no"];

// One fused reading per take over all answers (cosine-softmax + DTW, as the app).
const rows = all.map((q) => ({ truth: q.phraseId, s: readFused(enc, q.frames, all.filter((x) => x !== q)).scores }));

function accuracy(set: string[]) {
  const inSet = new Set(set);
  let t1 = 0;
  let t3 = 0;
  let n = 0;
  for (const r of rows) {
    if (!inSet.has(r.truth)) continue;
    const order = set.slice().sort((a, b) => (r.s[b] ?? 0) - (r.s[a] ?? 0));
    t1 += +(order[0] === r.truth);
    t3 += +order.slice(0, 3).includes(r.truth);
    n++;
  }
  return { t1: t1 / n, t3: t3 / n };
}

let set = MUST.filter((id) => ids.includes(id));
console.log(`start ${set.length}: ${JSON.stringify(accuracy(set))}`);
while (set.length < ids.length) {
  let best = "";
  let bestScore = -1;
  for (const id of ids) {
    if (set.includes(id)) continue;
    const a = accuracy([...set, id]);
    const score = a.t1 + a.t3;
    if (score > bestScore) [best, bestScore] = [id, score];
  }
  set = [...set, best];
  const a = accuracy(set);
  console.log(`${String(set.length).padStart(2)} +${best.padEnd(14)} first ${Math.round(100 * a.t1)}%  on 3 cards ${Math.round(100 * a.t3)}%`);
}
