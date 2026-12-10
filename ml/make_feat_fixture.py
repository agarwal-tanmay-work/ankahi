"""Writes scripts/fixtures/lipfeat.json: random landmarks + the Python v2 features for them,
so scripts/check-lipfeat.ts can prove the browser computes exactly the same numbers."""
import json
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(__file__))
from lipfeat import BLEND, N_FRAME, frame_features, prepare  # noqa: E402

rng = np.random.default_rng(7)
W, H = 640, 480
frames_in, raw = [], []
base = rng.uniform(0.3, 0.7, size=(478, 3))
for t in range(37):
    lm = base + rng.normal(0, 0.01, size=(478, 3))
    blend = {n: float(rng.uniform()) for n in BLEND}
    frames_in.append({"lm": lm[:, :2].round(6).tolist(), "blend": blend})
    raw.append(frame_features(np.round(lm, 6), W, H, blend))
raw = np.array(raw)
mean = rng.normal(0, 0.1, size=N_FRAME).astype(np.float32)
std = rng.uniform(0.5, 2.0, size=N_FRAME).astype(np.float32)
prep = prepare(raw, mean, std)
out = {"width": W, "height": H, "frames": frames_in, "raw": raw.tolist(), "mean": mean.tolist(), "std": std.tolist(), "prepared": prep.reshape(-1).tolist()}
os.makedirs("scripts/fixtures", exist_ok=True)
json.dump(out, open("scripts/fixtures/lipfeat.json", "w"))
print("fixture written", raw.shape, prep.shape)
