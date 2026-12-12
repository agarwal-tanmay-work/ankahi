"""Extract Ankahi v2 lip features from any speaker/class video collection (folders or zips, nested zips too).

Used for the Indian-language test sets (Kannada, Bangla). Each video's speaker and class come from its
path inside the collection:
  speaker: the first path part matching --speaker-re (default: SPEAKER_01, S01, speaker1, ...)
  class:   the video's parent folder (or --class-re on the file name)
Writes <out>/<speaker>.npz (key c<class index>_<n> -> float16 frames x 110, NaN rows where no face) and
<out>/classes.json (class index -> folder name).

Usage: python ml/extract_tree.py <file or folder> <out dir> <face_landmarker.task> [--only SPK ...]
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys
import tempfile
import time
import zipfile

import numpy as np

sys.path.insert(0, os.path.dirname(__file__))
from extract_grid import make_landmarker, video_features  # noqa: E402

VIDEO = (".mp4", ".mov", ".avi", ".mkv", ".webm", ".mpg", ".mpeg", ".flv", ".3gp", ".m4v", ".wmv")


def list_videos(root: str, tmp: str):
    """Yield (logical path, opener) for every video; opener() returns a local file path to read."""
    def from_zip(zpath: str, prefix: str):
        z = zipfile.ZipFile(zpath)
        for name in sorted(z.namelist()):
            if "__MACOSX" in name or os.path.basename(name).startswith("._"):
                continue
            low = name.lower()
            if low.endswith(VIDEO):
                def opener(name=name, z=z):
                    out = os.path.join(tmp, "clip" + os.path.splitext(name)[1].lower())
                    with open(out, "wb") as f:
                        f.write(z.read(name))
                    return out
                yield prefix + "/" + name, opener
            elif low.endswith(".zip"):
                inner = os.path.join(tmp, "inner_" + re.sub(r"[^\w.]", "_", os.path.basename(name)))
                with z.open(name) as src, open(inner, "wb") as dst:
                    while True:
                        b = src.read(1 << 22)
                        if not b:
                            break
                        dst.write(b)
                yield from from_zip(inner, prefix + "/" + name[:-4])
                os.remove(inner)

    if os.path.isfile(root):
        yield from from_zip(root, os.path.basename(root)[:-4])
        return
    for d, _, files in os.walk(root):
        for f in sorted(files):
            p = os.path.join(d, f)
            rel = os.path.relpath(p, root).replace("\\", "/")
            if f.lower().endswith(VIDEO):
                yield rel, (lambda p=p: p)
            elif f.lower().endswith(".zip"):
                yield from from_zip(p, rel[:-4])


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("src")
    ap.add_argument("out")
    ap.add_argument("model")
    ap.add_argument("--speaker-re", default=r"(?i)^(speaker[ _-]?\d+|s\d+|spk[ _-]?\d+|p\d+)$")
    ap.add_argument("--class-re", default="", help="regex with one group, applied to the file name (default: parent folder)")
    ap.add_argument("--class-depth", type=int, default=2, help="the class is this path part from the end (2 = parent folder)")
    ap.add_argument("--only", nargs="*", default=None, help="only these speakers")
    ap.add_argument("--max-per-class", type=int, default=0, help="per speaker and class (0 = all)")
    args = ap.parse_args()
    os.makedirs(args.out, exist_ok=True)
    sre, cre = re.compile(args.speaker_re), re.compile(args.class_re) if args.class_re else None
    classes_path = os.path.join(args.out, "classes.json")
    classes: list[str] = json.load(open(classes_path, encoding="utf-8")) if os.path.exists(classes_path) else []
    landmarker = make_landmarker(args.model)
    tmp = tempfile.mkdtemp()
    feats: dict[str, dict[str, np.ndarray]] = {}
    counts: dict[tuple[str, int], int] = {}
    done = {f[:-4] for f in os.listdir(args.out) if f.endswith(".npz")}
    t, started, lost, current = 0, time.time(), 0, None

    def flush(spk: str):
        if spk and spk in feats:
            np.savez_compressed(os.path.join(args.out, f"{spk}.npz"), **feats.pop(spk))
            json.dump(classes, open(classes_path, "w", encoding="utf-8"), ensure_ascii=False, indent=0)
            print(f"{spk}: saved, {time.time() - started:.0f}s, frames without face so far {lost}", flush=True)

    for path, opener in list_videos(args.src, tmp):
        parts = path.split("/")
        spk = next((p for p in parts[:-1] if sre.match(p)), None)
        if spk is None:
            continue
        spk = spk.upper().replace(" ", "_").replace("-", "_")
        if spk in done or (args.only and spk not in args.only):
            continue
        if cre:
            m = cre.search(parts[-1])
            if not m:
                continue
            cls = m.group(1)
        else:
            cls = parts[-args.class_depth]
        if cls not in classes:
            classes.append(cls)
        ci = classes.index(cls)
        n = counts.get((spk, ci), 0)
        if args.max_per_class and n >= args.max_per_class:
            continue
        if current and spk != current:
            flush(current)
        current = spk
        local = opener()
        try:
            arr, t = video_features(local, landmarker, t)
        finally:
            if local.startswith(tmp):
                os.remove(local)
        if len(arr) == 0:
            continue
        lost += int(np.isnan(arr[:, 0]).sum())
        counts[(spk, ci)] = n + 1
        feats.setdefault(spk, {})[f"c{ci:03d}_{n:03d}"] = arr.astype(np.float16)
        total = sum(len(v) for v in feats.values())
        if total % 50 == 0:
            print(f"  {spk} {total} clips, {time.time() - started:.0f}s", flush=True)
    flush(current)
    print("done", flush=True)


if __name__ == "__main__":
    main()
