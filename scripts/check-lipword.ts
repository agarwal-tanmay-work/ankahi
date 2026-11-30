// Checks the TypeScript lip model against PyTorch: same input -> same logits.
// Usage: npx tsx scripts/check-lipword.ts [folder with lipword.json + lipword.bin]
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { buildModel } from "../src/lib/lipword";

const dir = process.argv[2] ?? "public/model";
const meta = JSON.parse(readFileSync(join(dir, "lipword.json"), "utf8"));
const buf = readFileSync(join(dir, "lipword.bin"));
const m = buildModel(meta, new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4));
const t0 = performance.now();
const out = m.run(Float32Array.from(meta.test.input));
const ms = performance.now() - t0;
const diff = Math.max(...meta.test.logits.map((v: number, i: number) => Math.abs(v - out[i])));
console.log(`max difference ${diff.toExponential(2)} (${ms.toFixed(0)} ms per word)`);
process.exit(diff < 1e-3 ? 0 : 1);
