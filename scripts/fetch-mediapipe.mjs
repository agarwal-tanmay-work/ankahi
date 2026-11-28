// Puts the MediaPipe runtime and face model inside /public so the app works
// offline and inside Docker without loading anything from a CDN at runtime.
import { copyFileSync, existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const outDir = join("public", "mediapipe");
const wasmSrc = join("node_modules", "@mediapipe", "tasks-vision", "wasm");
const wasmOut = join(outDir, "wasm");
mkdirSync(wasmOut, { recursive: true });
for (const f of readdirSync(wasmSrc)) copyFileSync(join(wasmSrc, f), join(wasmOut, f));

const modelPath = join(outDir, "face_landmarker.task");
const MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";
if (!existsSync(modelPath)) {
  const res = await fetch(MODEL_URL);
  if (!res.ok) throw new Error(`Could not download face model: HTTP ${res.status}`);
  writeFileSync(modelPath, Buffer.from(await res.arrayBuffer()));
  console.log("Downloaded face_landmarker.task");
}
console.log("MediaPipe files ready in public/mediapipe");
