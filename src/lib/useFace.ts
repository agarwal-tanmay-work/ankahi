import { useEffect, useRef, useState } from "react";
import { loadFaceLandmarker, runFaceLoop, startCamera, type FaceFrame } from "./face";

export type CameraState = "loading" | "ready" | "denied" | "error";

/** Starts the camera + face tracker and calls onFrame for every frame. */
export function useFace(onFrame: (f: FaceFrame) => void) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const handler = useRef(onFrame);
  handler.current = onFrame;
  const [state, setState] = useState<CameraState>("loading");

  useEffect(() => {
    let stop: (() => void) | undefined;
    let stream: MediaStream | undefined;
    let cancelled = false;
    (async () => {
      try {
        const video = videoRef.current;
        if (!video) return;
        const [lm, s] = await Promise.all([loadFaceLandmarker(), startCamera(video)]);
        stream = s;
        if (cancelled) return;
        stop = runFaceLoop(video, lm, (f) => handler.current(f));
        setState("ready");
      } catch (err) {
        const name = (err as DOMException)?.name;
        setState(name === "NotAllowedError" || name === "SecurityError" ? "denied" : "error");
      }
    })();
    return () => {
      cancelled = true;
      stop?.();
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  return { videoRef, state };
}
