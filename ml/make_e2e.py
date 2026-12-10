"""Builds the end-to-end browser test (scripts/e2e-lips.mjs) from one held-out CREMA-D actor:
  phrases.json  - the 12 CREMA-D sentences as Ankahi phrases
  examples.json - that actor's NEU/HAP/SAD takes as "taught" examples (v2 features, still frames trimmed)
  q_<SENT>.y4m  - the actor's ANG take as a fake-camera video, with still frames before and after
Usage: python ml/make_e2e.py <cremad video dir> <cremad feature dir> <actor> <out dir>
"""
import json
import os
import subprocess
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(__file__))
from lipdata import CREMA_TEXT, fill_missing, trim_still  # noqa: E402

video_dir, feat_dir, actor, out = sys.argv[1:5]
os.makedirs(out, exist_ok=True)
data = np.load(os.path.join(feat_dir, f"{actor}.npz"))
phrases = [{"id": k, "category": "needs", "urgent": False, "mouth": v, "hi": v, "en": v, "ta": v} for k, v in CREMA_TEXT.items()]
examples = []
for clip in data.files:
    _, sent, emo, _ = clip.split("_")
    if emo in ("NEU", "HAP", "SAD"):
        seq = fill_missing(data[clip])
        if seq is not None:
            examples.append({"phraseId": sent, "frames": np.round(trim_still(seq, 0.0035), 5).tolist(), "by": "e2e"})
json.dump(phrases, open(os.path.join(out, "phrases.json"), "w"))
json.dump(examples, open(os.path.join(out, "examples.json"), "w"))
made = 0
for sent in CREMA_TEXT:
    src = os.path.join(video_dir, f"{actor}_{sent}_ANG_{'MD' if sent == 'IEO' else 'XX'}.flv")
    if not os.path.exists(src):
        continue
    dst = os.path.join(out, f"q_{sent}.y4m")
    subprocess.run(["C:/ffmpeg/bin/ffmpeg", "-loglevel", "error", "-y", "-i", src, "-vf",
                    "tpad=start_duration=2:start_mode=clone:stop_duration=3:stop_mode=clone,fps=30",
                    "-pix_fmt", "yuv420p", "-an", "-f", "yuv4mpegpipe", dst], check=True)
    made += 1
print(f"{len(examples)} examples, {made} query videos in {out}")
