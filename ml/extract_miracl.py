"""Extract Ankahi v2 lip features from MIRACL-VC1 (Rekik, Ben-Hamadou, Mahdi 2014; research use).

Layout inside the zip: SPK/{words,phrases}/{01..10}/{01..10}/color_NNN.jpg (640x480 Kinect frames).
Saves one .npz per speaker: "{words|phrases}_{class}_{rep}" -> float16 (frames, 110).
Usage: python ml/extract_miracl.py <miracl.zip> <out dir> <model.task> [speakers...]
"""
from __future__ import annotations

import os
import re
import sys
import time
import zipfile
from collections import defaultdict

import cv2
import mediapipe as mp
import numpy as np

sys.path.insert(0, os.path.dirname(__file__))
from extract_grid import make_landmarker  # noqa: E402
from lipfeat import N_FRAME, frame_features  # noqa: E402

PAT = re.compile(r"^(\w+)/(words|phrases)/(\d+)/(\d+)/color_(\d+)\.jpg$")
WORDS = ["Begin", "Choose", "Connection", "Navigation", "Next", "Previous", "Start", "Stop", "Hello", "Web"]
PHRASES = ["Stop navigation", "Excuse me", "I am sorry", "Thank you", "Good bye", "I love this game", "Nice to meet you",
           "You are welcome", "How are you", "Have a good time"]


def main() -> None:
    zpath, out_dir, model_path = sys.argv[1], sys.argv[2], sys.argv[3]
    want = set(sys.argv[4:])
    os.makedirs(out_dir, exist_ok=True)
    z = zipfile.ZipFile(zpath)
    groups: dict[str, dict[str, list[tuple[int, str]]]] = defaultdict(lambda: defaultdict(list))
    for name in z.namelist():
        m = PAT.match(name)
        if m and (not want or m.group(1) in want):
            spk, kind, cls, rep, idx = m.groups()
            groups[spk][f"{kind}_{cls}_{rep}"].append((int(idx), name))
    landmarker = make_landmarker(model_path)
    t = 0
    for spk in sorted(groups):
        out_path = os.path.join(out_dir, f"{spk}.npz")
        if os.path.exists(out_path):
            continue
        feats, started = {}, time.time()
        for key, frames in sorted(groups[spk].items()):
            rows = []
            for _, name in sorted(frames):
                img = cv2.imdecode(np.frombuffer(z.read(name), np.uint8), cv2.IMREAD_COLOR)
                h, w = img.shape[:2]
                res = landmarker.detect_for_video(mp.Image(image_format=mp.ImageFormat.SRGB, data=cv2.cvtColor(img, cv2.COLOR_BGR2RGB)), t)
                t += 67  # Kinect colour stream, about 15 fps
                if res.face_landmarks and res.face_blendshapes:
                    lm = np.array([[p.x, p.y, p.z] for p in res.face_landmarks[0]], dtype=np.float32)
                    rows.append(frame_features(lm, w, h, {c.category_name: c.score for c in res.face_blendshapes[0]}))
                else:
                    rows.append(np.full(N_FRAME, np.nan, dtype=np.float32))
            t += 1000
            feats[key] = np.array(rows, dtype=np.float16).reshape(-1, N_FRAME)
        np.savez_compressed(out_path, **feats)
        print(f"{spk}: {len(feats)} utterances, {time.time() - started:.0f}s", flush=True)


if __name__ == "__main__":
    main()
