"""Loading lip-feature datasets (v2 features from ml/extract_*.py) into labelled segments.

A segment is a (frames, 110) float32 array plus a class label and a speaker id.
  GRID     : words and word pairs cut with the official alignments (1/25000 s units -> 25 fps frames)
  CREMA-D  : one fixed sentence per clip; still lead-in/out frames trimmed
  MIRACL-VC1: isolated words/phrases (benchmark only)
"""
from __future__ import annotations

import io
import os
import re
import zipfile
from collections import defaultdict

import numpy as np

from lipfeat import N_COORD

MOTION_DIMS = slice(0, N_COORD)


def fill_missing(seq: np.ndarray) -> np.ndarray | None:
    """Linear-interpolate frames where no face was found; None if fewer than half have a face."""
    seq = seq.astype(np.float32)
    ok = ~np.isnan(seq[:, 0])
    if ok.sum() < max(4, len(seq) // 2):
        return None
    if ok.all():
        return seq
    idx = np.arange(len(seq))
    for j in range(seq.shape[1]):
        seq[:, j] = np.interp(idx, idx[ok], seq[ok, j])
    return seq


def motion(seq: np.ndarray) -> np.ndarray:
    """Frame-to-frame lip motion (mean absolute change of the 86 lip/chin coordinates)."""
    m = np.zeros(len(seq), dtype=np.float32)
    m[1:] = np.abs(np.diff(seq[:, MOTION_DIMS], axis=0)).mean(axis=1)
    return m


def trim_still(seq: np.ndarray, thresh: float, pad: int = 2) -> np.ndarray:
    m = motion(seq)
    moving = np.where(m > thresh)[0]
    if len(moving) < 3:
        return seq
    a, b = max(0, moving[0] - pad), min(len(seq), moving[-1] + pad + 1)
    return seq[a:b]


# ---------------------------------------------------------------- GRID
def grid_alignments(path: str) -> dict[tuple[str, str], list[tuple[int, int, str]]]:
    out: dict[tuple[str, str], list[tuple[int, int, str]]] = {}
    z = zipfile.ZipFile(path)
    for name in z.namelist():
        m = re.search(r"(s\d+)/(\w+)\.align$", name)
        if not m:
            continue
        rows = []
        for line in z.read(name).decode().split("\n"):
            parts = line.split()
            if len(parts) == 3:
                rows.append((int(parts[0]) // 1000, int(parts[1]) // 1000, parts[2]))
        out[(m.group(1), m.group(2))] = rows
    return out


def grid_alignment_owner(align: dict, videos: list[str], spk: str) -> str:
    """The alignment folder that belongs to these videos.

    In the Zenodo copy of GRID, several video archives and alignment folders carry different
    speaker numbers (e.g. the videos in s22.zip are aligned by alignments/s23, and vice versa;
    s5/s6, s14/s15, s18/s19 swap; s10-s13 rotate; s20.zip matches alignments/s21). Every speaker
    has their own random set of 1,000 sentences, so the folder whose sentence ids match the videos
    is the right one; fall back to the same number if nothing matches well."""
    ids = set(videos)
    best, hits = spk, 0
    for owner in {k[0] for k in align}:
        n = sum(1 for v in ids if (owner, v) in align)
        if n > hits:
            best, hits = owner, n
    return best if hits >= 0.8 * len(ids) else spk


def grid_segments(feat_dir: str, align_zip: str, speakers: list[str], pairs: bool = True):
    align = grid_alignments(align_zip)
    segs = []
    for spk in speakers:
        path = os.path.join(feat_dir, f"{spk}.npz")
        if not os.path.exists(path):
            continue
        data = np.load(path)
        owner = grid_alignment_owner(align, list(data.files), spk)
        for vid in data.files:
            seq = fill_missing(data[vid])
            rows = [r for r in align.get((owner, vid), []) if r[2] not in ("sil", "sp")]
            if seq is None or not rows:
                continue
            for i, (a, b, w) in enumerate(rows):
                if b - a >= 3 and b <= len(seq):
                    segs.append((seq[a:b], f"g:{w}", f"grid-{spk}"))
                if pairs and i + 1 < len(rows):
                    a2, b2, w2 = rows[i + 1]
                    if b2 - a >= 5 and b2 <= len(seq):
                        segs.append((seq[a:b2], f"g:{w}_{w2}", f"grid-{spk}"))
    return segs


# ---------------------------------------------------------------- CREMA-D
CREMA_TEXT = {
    "IEO": "It's eleven o'clock", "TIE": "That is exactly what happened", "IOM": "I'm on my way to the meeting",
    "IWW": "I wonder what this is about", "TAI": "The airplane is almost full", "MTI": "Maybe tomorrow it will be cold",
    "IWL": "I would like a new alarm clock", "ITH": "I think I have a doctor's appointment", "DFA": "Don't forget a jacket",
    "ITS": "I think I've seen this before", "TSI": "The surface is slick", "WSI": "We'll stop in a couple of minutes",
}


def cremad_segments(feat_dir: str, actors: list[str], thresh: float):
    segs = []
    for actor in actors:
        path = os.path.join(feat_dir, f"{actor}.npz")
        if not os.path.exists(path):
            continue
        data = np.load(path)
        for clip in data.files:
            seq = fill_missing(data[clip])
            if seq is None:
                continue
            _, sent, emo, _ = clip.split("_")
            segs.append((trim_still(seq, thresh), f"c:{sent}", f"crema-{actor}", emo))
    return segs


def by_label(segs) -> dict[str, list]:
    out = defaultdict(list)
    for s in segs:
        out[s[1]].append(s)
    return out


# ---------------------------------------------------------------- MIRACL-VC1 (benchmark only)
def miracl_segments(feat_dir: str, speakers: list[str] | None = None, kind: str | None = None):
    segs = []
    for f in sorted(os.listdir(feat_dir)):
        spk = f[:-4]
        if not f.endswith(".npz") or (speakers and spk not in speakers):
            continue
        data = np.load(os.path.join(feat_dir, f))
        for key in data.files:
            k, cls, rep = key.split("_")
            if kind and k != kind:
                continue
            seq = fill_missing(data[key])
            if seq is None or len(seq) < 4:
                continue
            segs.append((seq, f"m:{k}_{cls}", f"miracl-{spk}"))
    return segs
