"""Merge per-speaker feature files from several folders into one folder.

Example: GRID features from the first download (feats/grid, "bin ..." sentences) and the mixed
download (feats/grid_mix, "lay/place/set ..." sentences) -> feats/grid_all, one .npz per speaker.
Video ids are unique within a speaker, so the merge is a plain union of keys.

Usage: python ml/merge_feats.py <out dir> <in dir> [<in dir> ...]
"""
import os
import sys

import numpy as np


def main() -> None:
    out, ins = sys.argv[1], sys.argv[2:]
    os.makedirs(out, exist_ok=True)
    names = sorted({f for d in ins if os.path.isdir(d) for f in os.listdir(d) if f.endswith(".npz")})
    for f in names:
        merged = {}
        for d in ins:
            path = os.path.join(d, f)
            if os.path.exists(path):
                data = np.load(path)
                for k in data.files:
                    merged.setdefault(k, data[k])
        np.savez(os.path.join(out, f), **merged)
        print(f, len(merged), "videos", flush=True)


if __name__ == "__main__":
    main()
