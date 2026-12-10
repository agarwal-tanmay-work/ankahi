// Honest accuracy numbers on your own recordings (Teach -> Export, then npm run merge-examples).
//   npm run evaluate [-- path/to/examples.json]
// For every example, Ankahi tries to recognise it from:
//   - "After a minute of practice": the same person's other examples (personal, few-shot)
//   - "New patient": only other people's examples
// with Ankahi's reader (encoder + DTW fused, as in the app) and each method on its own.
import { readFileSync } from "node:fs";
import { buildEncoder, classifyWithEncoder, isV2 } from "../src/lib/lipencoder";
import { readFused, readWithDtw } from "../src/lib/lipreader";
import { topN } from "../src/lib/ranking";
import type { Example } from "../src/lib/types";

const file = process.argv[2] ?? "public/starter-examples.json";
const data = (JSON.parse(readFileSync(file, "utf8")) as Example[]).filter(isV2);
if (data.length < 20) {
  console.log(`Only ${data.length} v2 examples in ${file}. Record more with the Teach screen (Export), then npm run merge-examples.`);
  process.exit(0);
}
const meta = JSON.parse(readFileSync("public/model/lipenc.json", "utf8"));
const bin = readFileSync("public/model/lipenc.bin");
const enc = buildEncoder(meta, new Float32Array(bin.buffer, bin.byteOffset, bin.byteLength / 4));
const who = (x: Example) => x.by ?? "unknown";
const people = [...new Set(data.map(who))];

function score(pool: (x: Example, i: number) => Example[], method: "fused" | "encoder" | "dtw") {
  let n = 0;
  let top1 = 0;
  let top3 = 0;
  data.forEach((x, i) => {
    const others = pool(x, i);
    if (!others.some((o) => o.phraseId === x.phraseId)) return;
    const scores =
      method === "fused"
        ? readFused(enc, x.frames, others).scores
        : method === "encoder"
          ? classifyWithEncoder(enc, x.frames, others).scores
          : readWithDtw(x.frames, others, enc);
    const guess = topN(scores, 3);
    n++;
    if (guess[0] === x.phraseId) top1++;
    if (guess.includes(x.phraseId)) top3++;
  });
  const p = (k: number) => (n ? `${((100 * k) / n).toFixed(1)}%` : "-");
  return { tested: n, "first guess": p(top1), "top three": p(top3) };
}

const phrases = new Set(data.map((x) => x.phraseId)).size;
console.log(`${data.length} examples, ${people.length} people, ${phrases} phrases (chance = ${(100 / phrases).toFixed(1)}%)`);
const personal = (x: Example, i: number) => data.filter((o, j) => j !== i && who(o) === who(x));
const newPatient = (x: Example) => data.filter((o) => who(o) !== who(x));
console.table({
  "After practice, Ankahi (fused)": score(personal, "fused"),
  "After practice, encoder only": score(personal, "encoder"),
  "After practice, DTW only": score(personal, "dtw"),
  "New patient, Ankahi (fused)": score(newPatient, "fused"),
  "New patient, encoder only": score(newPatient, "encoder"),
  "New patient, DTW only": score(newPatient, "dtw"),
});
