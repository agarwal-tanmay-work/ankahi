// Honest accuracy numbers for the deck and video.
//   npm run evaluate
// Leave-one-person-out: every example is classified using ONLY other people's
// examples, which is what a brand-new patient experiences on first use.
// Personal: every example is classified using the same person's other
// examples, which is what a patient sees after a short practice.
import { readFileSync } from "node:fs";
import { classify } from "../src/lib/lips";
import { topN } from "../src/lib/ranking";
import type { Example } from "../src/lib/types";

const data = JSON.parse(readFileSync("public/starter-examples.json", "utf8")) as Example[];
if (data.length < 20) {
  console.log(`Only ${data.length} examples. Record more with the Teach screen, then npm run merge-examples.`);
  process.exit(0);
}
const people = [...new Set(data.map((x) => x.by ?? "unknown"))];

function score(pool: (x: Example, i: number) => Example[]) {
  let n = 0, top1 = 0, top3 = 0;
  data.forEach((x, i) => {
    const others = pool(x, i);
    if (!others.some((o) => o.phraseId === x.phraseId)) return;
    const guess = topN(classify(x.frames, others), 3);
    n++;
    if (guess[0] === x.phraseId) top1++;
    if (guess.includes(x.phraseId)) top3++;
  });
  return { tested: n, top1: n ? `${((100 * top1) / n).toFixed(1)}%` : "-", top3: n ? `${((100 * top3) / n).toFixed(1)}%` : "-" };
}

const phrasesCovered = new Set(data.map((x) => x.phraseId)).size;
console.log(`${data.length} examples, ${people.length} people, ${phrasesCovered} phrases (chance = ${(100 / phrasesCovered).toFixed(1)}%)`);
console.table({
  "New patient (other people's examples only)": score((x) => data.filter((o) => (o.by ?? "unknown") !== (x.by ?? "unknown"))),
  "After practice (own other examples only)": score((x, i) => data.filter((o, j) => j !== i && (o.by ?? "unknown") === (x.by ?? "unknown"))),
  "Everything except this example": score((_, i) => data.filter((_, j) => j !== i)),
});
