// Speed of the browser lip encoder (warm), on this machine.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { buildEncoder } from "../src/lib/lipencoder";

const dir = process.argv[2] ?? "public/model";
const meta = JSON.parse(readFileSync(join(dir, "lipenc.json"), "utf8"));
const b = readFileSync(join(dir, "lipenc.bin"));
const enc = buildEncoder(meta, new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4));
for (let i = 0; i < 5; i++) enc.embed(meta.test.seq);
const t = performance.now();
for (let i = 0; i < 30; i++) enc.embed(meta.test.seq);
console.log(`warm: ${((performance.now() - t) / 30).toFixed(1)} ms per segment`);
