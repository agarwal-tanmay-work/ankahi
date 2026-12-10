// Checks the TypeScript lip-signature encoder against PyTorch: same input -> same embedding.
// Usage: npx tsx scripts/check-lipenc.ts [folder with lipenc.json + lipenc.bin]
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { buildEncoder } from "../src/lib/lipencoder";

const dir = process.argv[2] ?? "public/model";
const meta = JSON.parse(readFileSync(join(dir, "lipenc.json"), "utf8"));
const buf = readFileSync(join(dir, "lipenc.bin"));
const enc = buildEncoder(meta, new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4));
const t0 = performance.now();
const out = enc.embed(meta.test.seq);
const ms = performance.now() - t0;
const diff = Math.max(...meta.test.embedding.map((v: number, i: number) => Math.abs(v - out[i])));
console.log(`lip encoder max difference ${diff.toExponential(2)} (${ms.toFixed(0)} ms per segment)`);
process.exit(diff < 1e-4 ? 0 : 1);
