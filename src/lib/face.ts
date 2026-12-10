// Wraps MediaPipe Face Landmarker. Runs entirely in the browser from files
// shipped in /public/mediapipe, so it works offline and needs no API key.
import { FaceLandmarker, FilesetResolver, type FaceLandmarkerResult } from "@mediapipe/tasks-vision";
import { frameFeatures, POINTS } from "./lipfeat";

let landmarker: FaceLandmarker | null = null;

export async function loadFaceLandmarker(): Promise<FaceLandmarker> {
  if (landmarker) return landmarker;
  const files = await FilesetResolver.forVisionTasks("/mediapipe/wasm");
  const options = (delegate: "GPU" | "CPU") => ({
    baseOptions: { modelAssetPath: "/mediapipe/face_landmarker.task", delegate },
    runningMode: "VIDEO" as const,
    numFaces: 1,
    outputFaceBlendshapes: true,
  });
  try {
    landmarker = await FaceLandmarker.createFromOptions(files, options("GPU"));
  } catch {
    landmarker = await FaceLandmarker.createFromOptions(files, options("CPU"));
  }
  return landmarker;
}

export async function startCamera(video: HTMLVideoElement): Promise<MediaStream> {
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
    audio: false,
  });
  video.srcObject = stream;
  await video.play();
  return stream;
}

export interface FaceFrame {
  t: number;
  found: boolean;
  blend: Record<string, number>;
  /** Lip features v2 (src/lib/lipfeat.ts): 86 aligned lip/chin coordinates + 24 mouth blendshapes. */
  feat: number[];
  /** The 43 lip/chin landmarks (0..1 of the video frame), for drawing the overlay. */
  lips: { x: number; y: number }[];
  /** Lip-shape measurements, scaled by face width so distance to the camera doesn't matter. */
  geo: number[];
  faceWidth: number; // 0..1 share of the frame width
  /** Grey mouth crop (MOUTH_CROP.height x MOUTH_CROP.width, 0..255) for the word model. */
  mouth?: Uint8ClampedArray;
}

/** Mouth crop framing, matched to the SLRD training crops (lips fill most of a 2:1 box). */
export const MOUTH_CROP = { width: 64, height: 32, widthScale: 1.2, raise: 0.08 };

let cropCanvas: HTMLCanvasElement | null = null;

/** Cuts a level, grey mouth crop from the video using the lip-corner landmarks. */
function mouthCrop(video: HTMLVideoElement, lm: Pt[]): Uint8ClampedArray | undefined {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh) return undefined;
  cropCanvas ??= Object.assign(document.createElement("canvas"), { width: MOUTH_CROP.width, height: MOUTH_CROP.height });
  const ctx = cropCanvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return undefined;
  const l = lm[LIP.left];
  const r = lm[LIP.right];
  const lx = l.x * vw, ly = l.y * vh, rx = r.x * vw, ry = r.y * vh;
  const cx = ((lx + rx) / 2 + ((lm[LIP.innerTop].x + lm[LIP.innerBottom].x) / 2) * vw) / 2;
  const cy = ((ly + ry) / 2 + ((lm[LIP.innerTop].y + lm[LIP.innerBottom].y) / 2) * vh) / 2;
  const angle = Math.atan2(ry - ly, rx - lx);
  const cropW = Math.hypot(rx - lx, ry - ly) * MOUTH_CROP.widthScale;
  if (cropW < 8) return undefined;
  const cropH = cropW / 2;
  // SLRD crops sit the lips a little below centre: move the box up (perpendicular to the lip line).
  const up = MOUTH_CROP.raise * cropH;
  const ccx = cx + up * Math.sin(angle);
  const ccy = cy - up * Math.cos(angle);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.translate(MOUTH_CROP.width / 2, MOUTH_CROP.height / 2);
  ctx.scale(MOUTH_CROP.width / cropW, MOUTH_CROP.height / cropH);
  ctx.rotate(-angle);
  ctx.translate(-ccx, -ccy);
  ctx.drawImage(video, 0, 0, vw, vh);
  const d = ctx.getImageData(0, 0, MOUTH_CROP.width, MOUTH_CROP.height).data;
  const out = new Uint8ClampedArray(MOUTH_CROP.width * MOUTH_CROP.height);
  for (let i = 0, j = 0; i < d.length; i += 4, j++) out[j] = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  return out;
}

// MediaPipe face-mesh landmark indices.
const LIP = { innerTop: 13, innerBottom: 14, outerTop: 0, outerBottom: 17, left: 61, right: 291 };
const CHEEK = { left: 234, right: 454 };

type Pt = { x: number; y: number; z: number };
const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

export function toFaceFrame(result: FaceLandmarkerResult, t: number, vw = 640, vh = 480): FaceFrame {
  const cats = result.faceBlendshapes?.[0]?.categories;
  const lm = result.faceLandmarks?.[0];
  if (!cats || !lm) return { t, found: false, blend: {}, feat: [], lips: [], geo: [], faceWidth: 0 };
  const blend: Record<string, number> = {};
  for (const c of cats) blend[c.categoryName] = c.score;
  let minX = 1;
  let maxX = 0;
  for (const p of lm) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
  }
  const face = dist(lm[CHEEK.left], lm[CHEEK.right]) || 1;
  const innerGap = dist(lm[LIP.innerTop], lm[LIP.innerBottom]) / face;
  const outerGap = dist(lm[LIP.outerTop], lm[LIP.outerBottom]) / face;
  const width = dist(lm[LIP.left], lm[LIP.right]) / face;
  const roundness = innerGap / (width || 1);
  return {
    t,
    found: true,
    blend,
    feat: frameFeatures(lm, vw, vh, blend),
    lips: POINTS.map((i) => ({ x: lm[i].x, y: lm[i].y })),
    geo: [innerGap, outerGap, width, roundness],
    faceWidth: maxX - minX,
  };
}

/** Calls onFrame for every video frame with the detected face. Returns a stop function. */
export function runFaceLoop(video: HTMLVideoElement, lm: FaceLandmarker, onFrame: (f: FaceFrame) => void) {
  let stopped = false;
  let last = -1;
  const tick = () => {
    if (stopped) return;
    if (video.readyState >= 2 && video.currentTime !== last) {
      last = video.currentTime;
      const t = performance.now();
      const result = lm.detectForVideo(video, t);
      const frame = toFaceFrame(result, t, video.videoWidth || 640, video.videoHeight || 480);
      if (frame.found && result.faceLandmarks?.[0]) frame.mouth = mouthCrop(video, result.faceLandmarks[0]);
      onFrame(frame);
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  return () => { stopped = true; };
}

/** Rough brightness (0..255) of the current video frame, for the "Add light" hint. */
export function frameBrightness(video: HTMLVideoElement): number {
  const c = document.createElement("canvas");
  c.width = 32; c.height = 24;
  const ctx = c.getContext("2d");
  if (!ctx || video.readyState < 2) return 128;
  ctx.drawImage(video, 0, 0, 32, 24);
  const d = ctx.getImageData(0, 0, 32, 24).data;
  let sum = 0;
  for (let i = 0; i < d.length; i += 4) sum += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  return sum / (d.length / 4);
}
