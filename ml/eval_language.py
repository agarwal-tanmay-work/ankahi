"""Score a trained lip encoder on a language it never saw (features from ml/extract_tree.py).

Same protocol as ml/train_encoder.py (encoder, DTW and the app's 50/50 fusion on identical query tasks):
  personal k-shot : a speaker teaches k takes of each phrase, the rest of that speaker's takes are read
  cross-speaker   : the examples come from other speakers only
Also reports "10-way" accuracy: each query chooses among its true phrase and 9 others drawn at random,
which matches a bedside where about 10 answers are taught (and MIRACL-VC1's 10 words / 10 phrases).

Usage: python ml/eval_language.py <model dir with lipenc.pt> <features dir> <name> [--speakers S ...] [--out file.json]
"""
from __future__ import annotations

import argparse
import json
import os
import random
import sys
from collections import defaultdict

import numpy as np
import torch

sys.path.insert(0, os.path.dirname(__file__))
from lipdata import fill_missing, trim_still  # noqa: E402
from lipfeat import prepare  # noqa: E402
from train_encoder import ENC_W, TEMP, LipEncoder, dtw, dtw_feats, dtw_probs, softmax_rows  # noqa: E402


def load_segments(feat_dir: str, name: str, speakers: list[str] | None, still: float = 0.004, min_frames: int = 6):
    segs, dropped = [], 0
    for f in sorted(os.listdir(feat_dir)):
        if not f.endswith(".npz"):
            continue
        spk = f[:-4]
        if speakers and spk not in speakers:
            continue
        data = np.load(os.path.join(feat_dir, f))
        for key in data.files:
            seq = fill_missing(data[key])
            if seq is None or len(seq) < min_frames:
                dropped += 1
                continue
            cls = key.rsplit("_", 1)[0]  # everything before the take number
            segs.append((trim_still(seq, still), f"{name}:{cls}", f"{name}-{spk}"))
    return segs, dropped


def score_tasks(segs, enc, mean, std, k: int, personal: bool, max_queries: int, rng: random.Random):
    labels = sorted({s[1] for s in segs})
    li = {l: i for i, l in enumerate(labels)}
    by_spk = defaultdict(lambda: defaultdict(list))
    for s in segs:
        by_spk[s[2]][s[1]].append(s)
    for per in by_spk.values():
        for items in per.values():
            rng.shuffle(items)
    speakers = sorted(by_spk)
    tasks = []
    for spk in speakers:
        per = by_spk[spk]
        if personal:
            support = {lab: items[:k] for lab, items in per.items() if len(items) > k}
            queries = [(it, lab) for lab, items in per.items() if len(items) > k for it in items[k:]]
        else:
            support = {}
            for lab in labels:
                pool = [it for o in speakers if o != spk for it in by_spk[o].get(lab, [])]
                rng.shuffle(pool)
                support[lab] = pool[:k]
            queries = [(it, lab) for lab, items in per.items() for it in items]
        if len(support) < 3:
            continue
        tasks += [(support, it, lab) for it, lab in queries]
    if len(tasks) > max_queries:
        tasks = rng.sample(tasks, max_queries)

    emb_cache, feat_cache = {}, {}

    def emb(s):
        if id(s) not in emb_cache:
            with torch.no_grad():
                emb_cache[id(s)] = enc(torch.from_numpy(prepare(s[0], mean, std))[None])[0].numpy()
        return emb_cache[id(s)]

    def dfeat(s):
        if id(s) not in feat_cache:
            feat_cache[id(s)] = dtw_feats(s[0], mean, std)
        return feat_cache[id(s)]

    R_e, R_d, truth = [], [], []
    for support, it, lab in tasks:
        re = np.full(len(labels), np.nan)
        rd = np.full(len(labels), np.nan)
        for slab, items in support.items():
            if not items:
                continue
            proto = np.mean([emb(s) for s in items], axis=0)
            re[li[slab]] = float(emb(it) @ (proto / (np.linalg.norm(proto) + 1e-8)))
            ds = sorted(dtw(dfeat(it), dfeat(s)) for s in items)
            rd[li[slab]] = -np.mean(ds[:3])
        R_e.append(re)
        R_d.append(rd)
        truth.append(li[lab])
    return np.array(R_e), np.array(R_d), np.array(truth), len(labels), len(speakers)


def metrics(S: np.ndarray, truth: np.ndarray, ways: int | None, rng: random.Random, draws: int = 20):
    """Top-1 / top-3 over all phrases with examples, or over `ways` phrases (truth + random others)."""
    S = np.where(np.isnan(S), -np.inf, S)
    t1, t3, n = 0.0, 0.0, 0
    for row, t in zip(S, truth):
        avail = [j for j in range(len(row)) if np.isfinite(row[j]) and j != t]
        for _ in range(draws if ways else 1):
            cand = [t] + (rng.sample(avail, min(ways - 1, len(avail))) if ways else avail)
            order = sorted(cand, key=lambda j: -row[j])
            t1 += order[0] == t
            t3 += t in order[:3]
            n += 1
    return round(float(t1) / n, 3), round(float(t3) / n, 3)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("model_dir")
    ap.add_argument("feat_dir")
    ap.add_argument("name")
    ap.add_argument("--speakers", nargs="*")
    ap.add_argument("--max-queries", type=int, default=600)
    ap.add_argument("--out")
    args = ap.parse_args()
    ck = torch.load(os.path.join(args.model_dir, "lipenc.pt"), weights_only=False)
    enc = LipEncoder()
    enc.load_state_dict(ck["enc"])
    enc.eval()
    mean, std = ck["mean"], ck["std"]
    segs, dropped = load_segments(args.feat_dir, args.name, args.speakers)
    print(f"{args.name}: {len(segs)} takes ({dropped} without a face), {len({s[2] for s in segs})} speakers, "
          f"{len({s[1] for s in segs})} phrases", flush=True)
    out = {"dataset": args.name, "takes": len(segs), "dropped_no_face": dropped, "results": {}}
    for mode, personal, ks in (("personal", True, (1, 3, 5)), ("cross_speaker", False, (1, 3))):
        for k in ks:
            rng = random.Random(1)
            R_e, R_d, truth, n_cls, n_spk = score_tasks(segs, enc, mean, std, k, personal, args.max_queries, rng)
            if len(truth) == 0:
                continue
            fused = ENC_W * softmax_rows(R_e, TEMP) + (1 - ENC_W) * dtw_probs(R_d)
            row = {"queries": int(len(truth)), "phrases": n_cls, "speakers": n_spk}
            for method, S in (("encoder", R_e), ("dtw", R_d), ("fused", fused)):
                row[method] = {"all": metrics(S, truth, None, random.Random(2)), "10way": metrics(S, truth, 10, random.Random(3))}
            out["results"][f"{mode}_{k}shot"] = row
            print(f"  {mode} {k}-shot ({len(truth)} queries, {n_cls} phrases): "
                  + "  ".join(f"{m} all {row[m]['all']} 10-way {row[m]['10way']}" for m in ("encoder", "dtw", "fused")), flush=True)
    if args.out:
        json.dump(out, open(args.out, "w", encoding="utf-8"), indent=1)
        print("saved", args.out)


if __name__ == "__main__":
    main()
