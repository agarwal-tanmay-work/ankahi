// Which way of reading the recorded lip library is most accurate? Compares reader settings on the
// library files themselves: each take is read against all the other takes (someone in the library)
// and against only the other person's takes (a stranger).
//   npx tsx scripts/tune-library.ts <file.json> <file.json>
import { readFileSync } from "node:fs";
import { buildEncoder, classifyWithEncoder } from "../src/lib/lipencoder";
import { N_COORD } from "../src/lib/lipfeat";
import { readWithDtw } from "../src/lib/lipreader";
import { topN } from "../src/lib/ranking";
import type { Example } from "../src/lib/types";

const meta = JSON.parse(readFileSync("public/model/lipenc.json", "utf8"));
const bin = readFileSync("public/model/lipenc.bin");
const enc = buildEncoder(meta, new Float32Array(bin.buffer, bin.byteOffset, bin.byteLength / 4));
const people = process.argv.slice(2).map((f) => JSON.parse(readFileSync(f, "utf8")) as Example[]);

/** Scales each take's lip movement to the same size: small mouthing then looks like big mouthing. */
function amplify(frames: number[][], target: number): number[][] {
  const n = frames.length;
  const mean = frames[0].map((_, j) => frames.reduce((s, f) => s + f[j], 0) / n);
  let v = 0;
  for (const f of frames) for (let j = 0; j < N_COORD; j++) v += (f[j] - mean[j]) ** 2;
  const sd = Math.sqrt(v / (n * N_COORD)) || 1e-6;
  const k = Math.min(4, Math.max(1, target / sd));
  return frames.map((f) => f.map((x, j) => (j < N_COORD ? mean[j] + (x - mean[j]) * k : Math.min(1, Math.max(0, mean[j] + (x - mean[j]) * k)))));
}

/** The middle of the take: drop the quietest frames at each end (keeps at least 60%). */
function core(frames: number[][]): number[][] {
  const m = frames.map((f, i) => (i ? f.slice(0, N_COORD).reduce((s, x, j) => s + Math.abs(x - frames[i - 1][j]), 0) / N_COORD : 0));
  const peak = Math.max(...m);
  let a = 0;
  let b = frames.length - 1;
  while (a < b && m[a] < 0.25 * peak && b - a > 0.6 * frames.length) a++;
  while (b > a && m[b] < 0.25 * peak && b - a > 0.6 * frames.length) b--;
  return frames.slice(Math.max(0, a - 2), Math.min(frames.length, b + 3));
}

type Cfg = { name: string; prep: (f: number[][]) => number[][]; w: number; temp: number; variants: boolean };
const key = (x: Example, v: boolean) => (v && x.variant ? `${x.phraseId}~${x.variant}` : x.phraseId);

function read(cfg: Cfg, q: number[][], lib: Example[]) {
  const e = classifyWithEncoder(enc, q, lib);
  const ex = Object.fromEntries(Object.entries(e.similarity).map(([k, c]) => [k, Math.exp((c - e.best) / cfg.temp)]));
  const tot = Object.values(ex).reduce((a, b) => a + b, 0);
  const d = cfg.w < 1 ? readWithDtw(q, lib, enc) : {};
  const s: Record<string, number> = {};
  for (const k of Object.keys(ex)) {
    const p = cfg.w * (ex[k] / tot) + (1 - cfg.w) * (d[k] ?? 0);
    s[k.split("~")[0]] = (s[k.split("~")[0]] ?? 0) + p;
  }
  return s;
}

function evaluate(cfg: Cfg) {
  const prepped = people.map((takes) => takes.map((x) => ({ ...x, frames: cfg.prep(x.frames) })));
  const res: string[] = [];
  for (const mode of ["in library", "stranger"] as const) {
    let t1 = 0;
    let t3 = 0;
    let n = 0;
    prepped.forEach((takes, i) => {
      const pool = mode === "stranger" ? prepped.filter((_, j) => j !== i).flat() : prepped.flat();
      for (const q of takes) {
        const lib = pool.filter((x) => x.frames !== q.frames).map((x) => ({ ...x, phraseId: key(x, cfg.variants) }));
        const g = topN(read(cfg, q.frames, lib), 3);
        t1 += +(g[0] === q.phraseId);
        t3 += +g.includes(q.phraseId);
        n++;
      }
    });
    res.push(`${mode}: ${Math.round((100 * t1) / n)}% / ${Math.round((100 * t3) / n)}%`);
  }
  console.log(`${cfg.name.padEnd(44)} ${res.join("   ")}`);
}

const id = (f: number[][]) => f;
const all = [...people];
for (const [name, set, only] of [
  ["8 answers, both ways", null, null],
  ["8 answers, Hindi only", null, "hi"],
  ["8 answers, English only", null, "en"],
  ["6: water pain yes no breathe nurse", ["water", "pain", "yes", "no", "cant_breathe", "call_nurse"], null],
  ["5: water pain breathe nurse thanks", ["water", "pain", "cant_breathe", "call_nurse", "thanks"], null],
  ["4: water pain breathe nurse", ["water", "pain", "cant_breathe", "call_nurse"], null],
  ["4: water pain yes no", ["water", "pain", "yes", "no"], null],
  ["3: water pain breathe", ["water", "pain", "cant_breathe"], null],
] as [string, string[] | null, string | null][]) {
  people.splice(0, people.length, ...all.map((t) => t.filter((x) => (!set || set.includes(x.phraseId)) && (!only || x.variant === only || !x.variant))));
  evaluate({ name, prep: id, w: 0.5, temp: 0.06, variants: false });
}
