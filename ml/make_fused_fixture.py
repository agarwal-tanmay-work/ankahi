"""Writes scripts/fixtures/fused.json for scripts/check-fused.ts: real held-out clips (GRID speaker
s22, CC BY 4.0, word pairs) and the fused probabilities computed here in Python exactly as in
ml/train_encoder.py, so the check can prove the app's lip reader computes the same numbers.

Usage: python ml/make_fused_fixture.py <dir with lipenc.pt> <grid feats dir> <grid alignments.zip>
"""
import json
import os
import sys

import numpy as np
import torch

sys.path.insert(0, os.path.dirname(__file__))
from lipdata import grid_segments  # noqa: E402
from lipfeat import prepare  # noqa: E402
from train_encoder import ENC_W, TEMP, LipEncoder, dtw, dtw_feats, dtw_probs, softmax_rows  # noqa: E402

ck = torch.load(os.path.join(sys.argv[1], "lipenc.pt"), weights_only=False)
enc = LipEncoder()
enc.load_state_dict(ck["enc"])
enc.eval()
mean, std = ck["mean"], ck["std"]

segs = [s for s in grid_segments(sys.argv[2], sys.argv[3], ["s22"]) if "_" in s[1] and len(s[0]) >= 8]
by = {}
for seq, lab, _ in segs:
    by.setdefault(lab, []).append(np.round(seq.astype(np.float64), 4))
labels = sorted(lab for lab, items in by.items() if len(items) >= 5)[:5]
examples = [(lab, x) for lab in labels for x in by[lab][:3]]
queries = [(lab, by[lab][3]) for lab in labels] + [(lab, by[lab][4]) for lab in labels]


def emb(x):
    with torch.no_grad():
        return enc(torch.from_numpy(prepare(x.astype(np.float32), mean, std))[None])[0].numpy()


protos = []
for lab in labels:
    p = np.mean([emb(x) for l, x in examples if l == lab], axis=0)
    protos.append(p / np.linalg.norm(p))
feats = {lab: [dtw_feats(x.astype(np.float32), mean, std) for l, x in examples if l == lab] for lab in labels}

out = []
for lab, x in queries:
    e = emb(x)
    f = dtw_feats(x.astype(np.float32), mean, std)
    re = np.array([[float(e @ p) for p in protos]])
    rd = np.array([[-np.mean(sorted(dtw(f, g) for g in feats[l])[:3]) for l in labels]])
    p = ENC_W * softmax_rows(re, TEMP) + (1 - ENC_W) * dtw_probs(rd)
    out.append({"truth": lab, "frames": x.tolist(), "fused": dict(zip(labels, [round(float(v), 6) for v in p[0]]))})

path = os.path.join(os.path.dirname(__file__), "..", "scripts", "fixtures", "fused.json")
json.dump({"examples": [{"phraseId": l, "frames": x.tolist()} for l, x in examples], "queries": out}, open(path, "w"))
print(f"wrote {path}: {len(examples)} examples, {len(out)} queries, labels {labels}")
