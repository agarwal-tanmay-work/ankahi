// Wraps MediaPipe Face Landmarker. Runs entirely in the browser from files
// shipped in /public/mediapipe, so it works offline and needs no API key.
import { FaceLandmarker, FilesetResolver, type FaceLandmarkerResult } from "@mediapipe/tasks-vision";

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
  /** Lip-shape measurements, scaled by face width so distance to the camera doesn't matter. */
  geo: number[];
  faceWidth: number; // 0..1 share of the frame width
}

// MediaPipe face-mesh landmark indices.
const LIP = { innerTop: 13, innerBottom: 14, outerTop: 0, outerBottom: 17, left: 61, right: 291 };
const CHEEK = { left: 234, right: 454 };

type Pt = { x: number; y: number; z: number };
const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

export function toFaceFrame(result: FaceLandmarkerResult, t: number): FaceFrame {
  const cats = result.faceBlendshapes?.[0]?.categories;
  const lm = result.faceLandmarks?.[0];
  if (!cats || !lm) return { t, found: false, blend: {}, geo: [], faceWidth: 0 };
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
  return { t, found: true, blend, geo: [innerGap, outerGap, width, roundness], faceWidth: maxX - minX };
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
      onFrame(toFaceFrame(lm.detectForVideo(video, t), t));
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
