"""Ankahi lip features, version 2. Must stay identical to src/lib/lipfeat.ts.

Per video frame: 43 lip/chin landmarks from MediaPipe Face Landmarker, in pixel
units, re-expressed in an eye-aligned frame (origin between the outer eye
corners, x along the eye line, scaled by the eye distance) so head roll,
position and camera distance drop out; plus the 24 mouth blendshapes.

Per segment (a mouthed word or phrase): resample to T frames, subtract the
segment's mean lip shape (removes the speaker's resting lip shape), standardise
with the training mean/std, and append frame-to-frame differences.
"""
from __future__ import annotations

import numpy as np

OUTER = [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 185, 40, 39, 37, 0, 267, 269, 270, 409]
INNER = [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308, 191, 80, 81, 82, 13, 312, 311, 310, 415]
CHIN = [152, 148, 377]
POINTS = OUTER + INNER + CHIN  # 43 points -> 86 coordinates
EYE_R, EYE_L = 33, 263
BLEND = sorted(["jawOpen"] + [
    "mouthClose", "mouthDimpleLeft", "mouthDimpleRight", "mouthFrownLeft", "mouthFrownRight", "mouthFunnel",
    "mouthLeft", "mouthLowerDownLeft", "mouthLowerDownRight", "mouthPressLeft", "mouthPressRight", "mouthPucker",
    "mouthRight", "mouthRollLower", "mouthRollUpper", "mouthShrugLower", "mouthShrugUpper", "mouthSmileLeft",
    "mouthSmileRight", "mouthStretchLeft", "mouthStretchRight", "mouthUpperUpLeft", "mouthUpperUpRight",
])  # 24
N_COORD = 2 * len(POINTS)  # 86
N_FRAME = N_COORD + len(BLEND)  # 110
T = 24  # frames per resampled segment


def frame_features(landmarks: np.ndarray, width: int, height: int, blend: dict[str, float]) -> np.ndarray:
    """landmarks: (478, >=2) normalised MediaPipe coordinates. Returns 110 float32 values."""
    p = landmarks[:, :2].astype(np.float64) * np.array([width, height], dtype=np.float64)
    r, l = p[EYE_R], p[EYE_L]
    v = l - r
    s = float(np.hypot(v[0], v[1])) or 1.0
    c, sn = v[0] / s, v[1] / s
    q = (p[POINTS] - (r + l) / 2.0) / s
    x = c * q[:, 0] + sn * q[:, 1]
    y = -sn * q[:, 0] + c * q[:, 1]
    coords = np.stack([x, y], axis=1).reshape(-1)
    b = np.array([blend.get(n, 0.0) for n in BLEND], dtype=np.float64)
    return np.concatenate([coords, b]).astype(np.float32)


def resample(seq: np.ndarray, t: int = T) -> np.ndarray:
    """Linear interpolation of an (n, d) sequence to (t, d)."""
    n = seq.shape[0]
    if n == 1:
        return np.repeat(seq, t, axis=0)
    pos = np.linspace(0.0, n - 1.0, t)
    i0 = np.floor(pos).astype(int)
    i1 = np.minimum(i0 + 1, n - 1)
    w = (pos - i0)[:, None]
    return (seq[i0] * (1.0 - w) + seq[i1] * w).astype(np.float32)


def center(seq: np.ndarray) -> np.ndarray:
    """Subtract the segment's mean lip shape (coordinates only; blendshapes stay absolute)."""
    out = seq.astype(np.float32).copy()
    out[:, :N_COORD] -= out[:, :N_COORD].mean(axis=0, keepdims=True)
    return out


def prepare(seq: np.ndarray, mean: np.ndarray, std: np.ndarray, t: int = T) -> np.ndarray:
    """(n, 110) raw frames -> (t, 220) model input."""
    x = (center(resample(seq, t)) - mean) / std
    d = np.zeros_like(x)
    d[1:] = x[1:] - x[:-1]
    return np.concatenate([x, d], axis=1).astype(np.float32)
