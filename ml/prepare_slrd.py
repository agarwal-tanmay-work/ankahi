"""Turn the Sindhi Lip Reading Dataset (SLRD) zip into one compact array file.

SLRD: 30 speakers x 15 words x 10 repetitions, 49 grey mouth-crop frames per clip
(CC BY 4.0, Muhammad Ishaque, Mehran University; https://www.kaggle.com/dsv/20234204).

Reads frames straight from the zip (no extraction), resizes each to 64x32 and
saves clips.npz with X (uint8, clips x 49 x 32 x 64), word, speaker, rep.

Usage:  python ml/prepare_slrd.py path/to/slrd.zip out/clips.npz [folder-filter]
"""
import io
import re
import sys
import zipfile
from collections import defaultdict

import numpy as np
from PIL import Image

W, H, FRAMES = 64, 32, 49
PATTERN = re.compile(r"/S(\d+)/W(\d+)_S(\d+)_(\d+)/frame_(\d+)\.(?:jpg|png)$", re.I)


def main(zip_path: str, out_path: str, folder: str = "Final_Padded_Data") -> None:
    z = zipfile.ZipFile(zip_path)
    clips: dict[tuple[int, int, int], list[tuple[int, str]]] = defaultdict(list)
    for name in z.namelist():
        if folder not in name:
            continue
        m = PATTERN.search(name)
        if not m:
            continue
        _, word, spk, rep, frame = (int(g) for g in m.groups())
        clips[(spk, word, rep)].append((frame, name))
    keys = sorted(clips)
    print(f"{len(keys)} clips in {folder}", flush=True)
    X = np.zeros((len(keys), FRAMES, H, W), dtype=np.uint8)
    meta = np.zeros((len(keys), 3), dtype=np.int16)
    for i, key in enumerate(keys):
        frames = sorted(clips[key])[:FRAMES]
        for j, (_, name) in enumerate(frames):
            img = Image.open(io.BytesIO(z.read(name))).convert("L").resize((W, H), Image.BILINEAR)
            X[i, j] = np.asarray(img)
        for j in range(len(frames), FRAMES):  # pad short clips with the last frame
            X[i, j] = X[i, len(frames) - 1]
        meta[i] = key
        if i % 500 == 0:
            print(f"  {i}/{len(keys)}", flush=True)
    np.savez_compressed(out_path, X=X, speaker=meta[:, 0], word=meta[:, 1] - 1, rep=meta[:, 2])
    print("saved", out_path, X.shape)


if __name__ == "__main__":
    main(*sys.argv[1:])
