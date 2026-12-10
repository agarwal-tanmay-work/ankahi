"""Extract Ankahi v2 lip features from GRID corpus videos (CC BY 4.0, Cooke et al. 2006).

Runs MediaPipe Face Landmarker (the same face_landmarker.task the browser uses) on
every frame of the first N videos of each speaker zip, and saves one .npz per speaker:
  <video id> -> float16 (frames, 110) features, NaN rows where no face was found.

Usage: python ml/extract_grid.py <grid dir with sN.zip> <out dir> <model.task> <videos per speaker> s1 s2 ...
"""
from __future__ import annotations

import os
import sys
import tempfile
import time
import zipfile

import cv2
import mediapipe as mp
import numpy as np
from mediapipe.tasks import python as mpt
from mediapipe.tasks.python import vision

sys.path.insert(0, os.path.dirname(__file__))
from lipfeat import N_FRAME, frame_features  # noqa: E402


def make_landmarker(model_path: str):
    opts = vision.FaceLandmarkerOptions(
        base_options=mpt.BaseOptions(model_asset_path=model_path),
        running_mode=vision.RunningMode.VIDEO,
        num_faces=1,
        output_face_blendshapes=True,
    )
    return vision.FaceLandmarker.create_from_options(opts)


def video_features(path: str, landmarker, t0: int) -> tuple[np.ndarray, int]:
    cap = cv2.VideoCapture(path)
    fps = cap.get(cv2.CAP_PROP_FPS) or 25.0
    rows, t = [], t0
    while True:
        ok, frame = cap.read()
        if not ok:
            break
        h, w = frame.shape[:2]
        rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
        res = landmarker.detect_for_video(mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb), t)
        t += int(round(1000.0 / fps))
        if res.face_landmarks and res.face_blendshapes:
            lm = np.array([[p.x, p.y, p.z] for p in res.face_landmarks[0]], dtype=np.float32)
            blend = {c.category_name: c.score for c in res.face_blendshapes[0]}
            rows.append(frame_features(lm, w, h, blend))
        else:
            rows.append(np.full(N_FRAME, np.nan, dtype=np.float32))
    cap.release()
    return np.array(rows, dtype=np.float32).reshape(-1, N_FRAME), t + 1000


def main() -> None:
    grid_dir, out_dir, model_path, per = sys.argv[1], sys.argv[2], sys.argv[3], int(sys.argv[4])
    speakers = sys.argv[5:]
    os.makedirs(out_dir, exist_ok=True)
    landmarker = make_landmarker(model_path)
    t = 0
    tmp = tempfile.mkdtemp()
    for spk in speakers:
        out_path = os.path.join(out_dir, f"{spk}.npz")
        if os.path.exists(out_path):
            print(spk, "done already", flush=True)
            continue
        z = zipfile.ZipFile(os.path.join(grid_dir, f"{spk}.zip"))
        names = sorted(n for n in z.namelist() if n.lower().endswith(".mpg") and "__MACOSX" not in n and not os.path.basename(n).startswith("._"))[:per]
        feats, started, lost = {}, time.time(), 0
        for i, name in enumerate(names):
            vid = os.path.splitext(os.path.basename(name))[0]
            path = os.path.join(tmp, f"{spk}_{vid}.mpg")
            with open(path, "wb") as f:
                f.write(z.read(name))
            arr, t = video_features(path, landmarker, t)
            os.remove(path)
            lost += int(np.isnan(arr[:, 0]).sum())
            feats[vid] = arr.astype(np.float16)
            if i % 50 == 0:
                print(f"{spk} {i}/{len(names)} {time.time() - started:.0f}s", flush=True)
        np.savez_compressed(out_path, **feats)
        print(f"{spk} saved {len(feats)} videos, frames without face: {lost}, {time.time() - started:.0f}s", flush=True)


if __name__ == "__main__":
    main()
