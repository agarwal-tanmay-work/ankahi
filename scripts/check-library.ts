// Checks recorded lip-library files (#/collect downloads): takes per answer and way of saying it,
// lip movement in each take, and how well each person is read from the other person's takes
// (a stranger to the library), as the simple bedside reads: Hindi and English patterns, added up.
//   npx tsx scripts/check-library.ts <file.json> [<file.json> ...]
import { readFileSync } from "node:fs";
import { buildEncoder, isV2 } from "../src/lib/lipencoder";
import { readFused } from "../src/lib/lipreader";
import { motion } from "../src/lib/lips";
import { topN } from "../src/lib/ranking";
import type { Example } from "../src/lib/types";

const files = process.argv.slice(2);
const meta = JSON.parse(readFileSync("public/model/lipenc.json", "utf8"));
const bin = readFileSync("public/model/lipenc.bin");
const enc = buildEncoder(meta, new Float32Array(bin.buffer, bin.byteOffset, bin.byteLength / 4));
const people = files.map((f) => JSON.parse(readFileSync(f, "utf8")) as Example[]);
const key = (x: Example) => (x.variant ? `${x.phraseId}~${x.variant}` : x.phraseId);
const answer = (k: string) => k.split("~")[0];

for (const [i, takes] of people.entries()) {
  const by = takes[0]?.by ?? files[i];
  const counts: Record<string, number> = {};
  for (const x of takes) counts[key(x)] = (counts[key(x)] ?? 0) + 1;
  const lens = takes.map((x) => x.frames.length).sort((a, b) => a - b);
  const mov = takes.map((x) => x.frames.slice(1).reduce((s, f, j) => s + motion(f, x.frames[j]), 0) / Math.max(1, x.frames.length - 1));
  const weak = takes.filter((_, j) => mov[j] < 0.003).map(key);
  console.log(`\n${by}: ${takes.length} takes, all usable: ${takes.every(isV2)}`);
  console.log(`  per answer and way: ${Object.entries(counts).map(([k, n]) => `${k} ${n}`).join(", ")}`);
  console.log(`  frames per take: min ${lens[0]}, median ${lens[lens.length >> 1]}, max ${lens[lens.length - 1]}`);
  console.log(`  takes with very little lip movement: ${weak.length ? weak.join(", ") : "none"}`);
}

function score(queries: Example[], library: Example[]) {
  let t1 = 0;
  let t3 = 0;
  const lib = library.map((x) => ({ ...x, phraseId: key(x) }));
  for (const q of queries) {
    const raw = readFused(enc, q.frames, lib.filter((x) => x.frames !== q.frames)).scores;
    const s: Record<string, number> = {};
    for (const [k, p] of Object.entries(raw)) s[answer(k)] = (s[answer(k)] ?? 0) + p;
    const g = topN(s, 3);
    if (g[0] === q.phraseId) t1++;
    if (g.includes(q.phraseId)) t3++;
  }
  return `${Math.round((100 * t1) / queries.length)}% first, ${Math.round((100 * t3) / queries.length)}% on the 3 cards (${queries.length} takes)`;
}

console.log("\nA stranger to the library (each person read from the other's takes):");
for (const [i, q] of people.entries()) {
  const others = people.filter((_, j) => j !== i).flat();
  if (others.length) console.log(`  ${q[0]?.by}: ${score(q, others)}`);
}
console.log("\nSomeone already in the library (each take read from everyone's other takes):");
for (const q of people) console.log(`  ${q[0]?.by}: ${score(q, people.flat())}`);
