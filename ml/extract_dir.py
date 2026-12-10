"""Extract Ankahi v2 lip features from a folder of video files, one .npz per speaker.

The speaker is the file-name prefix before the first "_" (CREMA-D: 1001_DFA_ANG_XX.flv).
Usage: python ml/extract_dir.py <video dir> <out dir> <model.task> <speaker> [<speaker> ...]
"""
from __future__ import annotations

import os
import sys
import time

import numpy as np

sys.path.insert(0, os.path.dirname(__file__))
from extract_grid import make_landmarker, video_features  # noqa: E402


def main() -> None:
    src, out_dir, model_path = sys.argv[1], sys.argv[2], sys.argv[3]
    speakers = sys.argv[4:]
    os.makedirs(out_dir, exist_ok=True)
    landmarker = make_landmarker(model_path)
    files = sorted(os.listdir(src))
    t = 0
    for spk in speakers:
        out_path = os.path.join(out_dir, f"{spk}.npz")
        if os.path.exists(out_path):
            continue
        mine = [f for f in files if f.split("_")[0] == spk]
        feats, started, lost = {}, time.time(), 0
        for name in mine:
            arr, t = video_features(os.path.join(src, name), landmarker, t)
            lost += int(np.isnan(arr[:, 0]).sum()) if len(arr) else 0
            feats[os.path.splitext(name)[0]] = arr.astype(np.float16)
        np.savez_compressed(out_path, **feats)
        print(f"{spk}: {len(feats)} clips, frames without face {lost}, {time.time() - started:.0f}s", flush=True)


if __name__ == "__main__":
    main()
