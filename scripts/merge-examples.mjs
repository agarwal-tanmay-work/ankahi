// Merges exported example files (Teach screen -> Export JSON) into the
// starter dataset that ships with the app.
//   1. Put every exported .json file in data/raw/
//   2. npm run merge-examples
// Output: public/starter-examples.json, plus counts per phrase and per person.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const dir = join("data", "raw");
const files = readdirSync(dir).filter((f) => f.endsWith(".json"));
const all = [];
for (const f of files) {
  const items = JSON.parse(readFileSync(join(dir, f), "utf8"));
  const fallbackBy = f.replace(/\.json$/, "");
  for (const x of items) {
    // Only v2 recordings (110 numbers per frame) work with the current lip engine.
    if (!x?.phraseId || !Array.isArray(x.frames) || x.frames.length < 6 || x.frames[0]?.length !== 110) continue;
    all.push({ phraseId: x.phraseId, frames: x.frames, by: x.by || fallbackBy, ...(x.variant ? { variant: x.variant } : {}) });
  }
}
const dims = new Set(all.map((x) => x.frames[0].length));
if (dims.size > 1) console.warn(`Warning: examples have different feature sizes ${[...dims]}. Re-record old ones.`);
writeFileSync(join("public", "starter-examples.json"), JSON.stringify(all));

const count = (key) => all.reduce((m, x) => ((m[x[key]] = (m[x[key]] || 0) + 1), m), {});
console.log(`Merged ${all.length} examples from ${files.length} files into public/starter-examples.json`);
console.table(count("by"));
console.table(count("phraseId"));
