"""Train Ankahi's lip-signature encoder (v2 features) and evaluate few-shot recognition honestly.

Pre-training data (full-face video, MediaPipe features identical to the browser's):
  GRID (CC BY 4.0): words and word pairs, speakers listed in --grid
  CREMA-D (ODbL): 12 fixed sentences, training actors 1001-1070
Evaluation, on speakers never used in training:
  CREMA-D actors 1071-1091 (12 sentences x 6 emotions each)
  GRID held-out speakers (words)
Each test compares the encoder (cosine to the class prototypes) with DTW nearest neighbours
on the same features (Ankahi's previous method).

Usage: python ml/train_encoder.py --grid-dir G --align A --crema-dir C --out OUT [--steps N]
"""
from __future__ import annotations

import argparse
import json
import math
import os
import random
import sys
import time
from collections import defaultdict

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F

sys.path.insert(0, os.path.dirname(__file__))
from lipdata import cremad_segments, fill_missing, grid_segments, miracl_segments, trim_still  # noqa: E402
from lipfeat import N_COORD, N_FRAME, T, center, prepare, resample  # noqa: E402

torch.set_num_threads(4)
SEED = 0
random.seed(SEED)
np.random.seed(SEED)
torch.manual_seed(SEED)


class LipEncoder(nn.Module):
    def __init__(self, d_in: int = 2 * N_FRAME, h: int = 128, emb: int = 128):
        super().__init__()

        def block(i, o, k):
            return nn.Sequential(nn.Conv1d(i, o, k, padding=k // 2, bias=False), nn.BatchNorm1d(o), nn.ReLU())

        self.c1, self.c2, self.c3 = block(d_in, h, 5), block(h, h, 5), block(h, h, 3)
        self.drop = nn.Dropout(0.15)
        self.proj = nn.Linear(2 * h, emb)

    def forward(self, x):  # x: B x T x 220
        z = x.transpose(1, 2)
        z = self.drop(self.c1(z))
        z = self.drop(self.c2(z))
        z = self.c3(z)
        z = torch.cat([z.mean(2), z.amax(2)], 1)
        return F.normalize(self.proj(z), dim=1)


class CosFace(nn.Module):
    def __init__(self, emb: int, classes: int, s: float = 20.0, m: float = 0.3):
        super().__init__()
        self.w = nn.Parameter(torch.randn(classes, emb) * 0.01)
        self.s, self.m = s, m

    def forward(self, e, y):
        cos = e @ F.normalize(self.w, dim=1).t()
        return self.s * (cos - self.m * F.one_hot(y, cos.shape[1]))


# ------------------------------------------------------------- augmentation
def augment(seq: np.ndarray) -> np.ndarray:
    n = len(seq)
    a = random.randint(0, max(0, int(0.15 * n)))
    b = n - random.randint(0, max(0, int(0.15 * n)))
    s = seq[a:b] if b - a >= 3 else seq
    s = s.copy()
    coords = s[:, :N_COORD].reshape(len(s), -1, 2)
    ang = math.radians(random.uniform(-4, 4))
    rot = np.array([[math.cos(ang), -math.sin(ang)], [math.sin(ang), math.cos(ang)]], dtype=np.float32)
    coords = coords @ rot.T * random.uniform(0.94, 1.06)
    s[:, :N_COORD] = coords.reshape(len(s), -1)
    s[:, N_COORD:] = np.clip(s[:, N_COORD:] * random.uniform(0.85, 1.15), 0, 1)
    return s


# ------------------------------------------------------------- DTW baseline
def dtw(a: np.ndarray, b: np.ndarray, band: int = 10) -> float:
    """Length-normalised DTW with a Sakoe-Chiba band, vectorised along anti-diagonals."""
    n, m = len(a), len(b)
    w = max(band, abs(n - m))
    cost = np.sqrt(((a[:, None, :] - b[None, :, :]) ** 2).sum(-1))
    i_idx, j_idx = np.meshgrid(np.arange(n), np.arange(m), indexing="ij")
    cost[np.abs(i_idx - j_idx) > w] = np.inf
    acc = np.full((n + 1, m + 1), np.inf)
    acc[0, 0] = 0
    for i in range(1, n + 1):
        row = cost[i - 1]
        prev = acc[i - 1]
        best = np.minimum(prev[1:], prev[:-1])
        cur = acc[i]
        # cur[j] = row[j-1] + min(best[j-1], cur[j-1]) -> running minimum along j
        tmp = row + best
        for j in range(1, m + 1):
            v = tmp[j - 1]
            c = row[j - 1] + cur[j - 1]
            cur[j] = v if v < c else c
    return float(acc[n, m] / (n + m))


def dtw_feats(seq: np.ndarray, mean: np.ndarray, std: np.ndarray) -> np.ndarray:
    return (center(seq) - mean) / std


def extra_segments(feat_dir: str, prefix: str, still: float, max_per_class: int = 0, center_share: float = 1.0):
    """Training takes from ml/extract_tree.py features: <speaker>.npz with keys c<class>_<n>."""
    segs, per = [], defaultdict(int)
    for f in sorted(os.listdir(feat_dir)):
        if not f.endswith(".npz"):
            continue
        data = np.load(os.path.join(feat_dir, f))
        for key in data.files:
            cls = key.rsplit("_", 1)[0]
            if max_per_class and per[cls] >= max_per_class:
                continue
            seq = fill_missing(data[key])
            if seq is None:
                continue
            if center_share < 1.0:  # in-the-wild word clips carry the neighbouring words at both ends
                n = len(seq)
                cut = int(round(n * (1 - center_share) / 2))
                seq = seq[cut:n - cut] if n - 2 * cut >= 6 else seq
            else:
                seq = trim_still(seq, still)
            if len(seq) < 6:
                continue
            per[cls] += 1
            segs.append((seq, f"{prefix}:{cls}", f"{prefix}-{f[:-4]}"))
    return segs


# ------------------------------------------------------------- evaluation
def rank_metrics(scores: np.ndarray, truth: list[int]) -> tuple[float, float]:
    order = np.argsort(-scores, axis=1)
    top1 = float(np.mean(order[:, 0] == np.array(truth)))
    top3 = float(np.mean([t in o[:3] for o, t in zip(order, truth)]))
    return top1, top3


TEMP = 0.06  # encoder softmax temperature (src/lib/lipencoder.ts TEMP)
ENC_W = 0.5  # encoder share of the fused probabilities (src/lib/lipreader.ts ENCODER_WEIGHT)


def softmax_rows(R: np.ndarray, temp) -> np.ndarray:
    X = np.where(np.isnan(R), -np.inf, R / temp)
    X = X - X.max(axis=1, keepdims=True)
    P = np.exp(X)
    return P / P.sum(axis=1, keepdims=True)


def dtw_probs(R: np.ndarray) -> np.ndarray:
    """R = -distance. As the app: softmax(-d / (0.1 x median d)) over the phrases with examples."""
    med = np.nanmedian(-R, axis=1, keepdims=True)
    return softmax_rows(R, np.maximum(0.1 * med, 1e-6))


def few_shot(segs, enc, mean, std, k: int, personal: bool, use_dtw: bool, max_queries: int = 400):
    """segs: list of (seq, label, speaker, ...). Prototype classification over the labels present.
    Scores the encoder, DTW and their fusion (as in the app) on the SAME query tasks."""
    labels = sorted({s[1] for s in segs})
    li = {l: i for i, l in enumerate(labels)}
    by_spk = defaultdict(lambda: defaultdict(list))
    for s in segs:
        by_spk[s[2]][s[1]].append(s)
    rng = random.Random(1)
    for spk, per_label in by_spk.items():
        for lab, items in per_label.items():
            rng.shuffle(items)
    emb_cache = {}

    def emb(s):
        key = id(s)
        if key not in emb_cache:
            with torch.no_grad():
                x = torch.from_numpy(prepare(s[0], mean, std))[None]
                emb_cache[key] = enc(x)[0].numpy()
        return emb_cache[key]

    speakers = sorted(by_spk)
    tasks = []  # (support dict, query item, label)
    for spk in speakers:
        per_label = by_spk[spk]
        if personal:
            support = {lab: items[:k] for lab, items in per_label.items() if len(items) > k}
            queries = [(it, lab) for lab, items in per_label.items() if len(items) > k for it in items[k:]]
        else:
            support = defaultdict(list)
            others = [o for o in speakers if o != spk]
            for lab in labels:
                pool = [it for o in others for it in by_spk[o].get(lab, [])]
                rng.shuffle(pool)
                support[lab] = pool[:k]
            queries = [(it, lab) for lab, items in per_label.items() for it in items]
        if len(support) < 3:
            continue
        tasks += [(support, it, lab) for it, lab in queries]
    if len(tasks) > max_queries:
        tasks = rng.sample(tasks, max_queries)
    feat_cache = {}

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
            if use_dtw:
                ds = sorted(dtw(dfeat(it), dfeat(s)) for s in items)
                rd[li[slab]] = -np.mean(ds[:3])
        R_e.append(re)
        R_d.append(rd)
        truth.append(li[lab])
    R_e, R_d = np.array(R_e), np.array(R_d)

    def pack(S):
        t1, t3 = rank_metrics(np.where(np.isnan(S), -1e9, S), truth)
        return {"top1": round(t1, 3), "top3": round(t3, 3), "queries": len(truth), "classes": len(labels)}

    out = {"encoder": pack(R_e)}
    if use_dtw:
        out["dtw"] = pack(R_d)
        out["fused"] = pack(ENC_W * softmax_rows(R_e, TEMP) + (1 - ENC_W) * dtw_probs(R_d))
    return out


def open_set_calibration(enrolled_segs, unknown_segs, enc, mean, std, k: int = 3):
    """Best cosine similarity for (a) repetitions of taught phrases and (b) phrases never taught
    (same speaker), to choose the "unsure" threshold the app uses (UNSURE_BELOW)."""
    def emb(seq):
        with torch.no_grad():
            return enc(torch.from_numpy(prepare(seq, mean, std))[None])[0].numpy()
    by_spk = defaultdict(lambda: defaultdict(list))
    for s_ in enrolled_segs:
        by_spk[s_[2]][s_[1]].append(s_[0])
    unk = defaultdict(list)
    for s_ in unknown_segs:
        unk[s_[2]].append(s_[0])
    known_best, unknown_best = [], []
    for spk, per in by_spk.items():
        protos = {}
        queries = []
        for lab, items in per.items():
            if len(items) <= k:
                continue
            e = np.mean([emb(x) for x in items[:k]], axis=0)
            protos[lab] = e / (np.linalg.norm(e) + 1e-8)
            queries += [emb(x) for x in items[k:k + 3]]
        if len(protos) < 3:
            continue
        P = np.stack(list(protos.values()))
        known_best += [float((P @ q).max()) for q in queries]
        unknown_best += [float((P @ emb(x)).max()) for x in unk.get(spk, [])[:30]]
    kb, ub = np.array(known_best), np.array(unknown_best)
    table = {}
    for th in (0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7):
        table[str(th)] = {"taught_accepted": round(float((kb >= th).mean()), 3), "untaught_rejected": round(float((ub < th).mean()), 3)}
    return {"taught_median": round(float(np.median(kb)), 3), "untaught_median": round(float(np.median(ub)), 3), "thresholds": table}


# ------------------------------------------------------------- export
def export(enc: LipEncoder, mean, std, out: str, info: dict):
    enc.eval()

    def fold(conv, bn):
        scale = bn.weight / torch.sqrt(bn.running_var + bn.eps)
        return (conv.weight * scale[:, None, None]).detach(), (bn.bias - bn.running_mean * scale).detach()

    layers, blobs = [], []
    for blk in (enc.c1, enc.c2, enc.c3):
        w, b = fold(blk[0], blk[1])
        layers.append({"kind": "conv1d", "w": list(w.shape), "b": list(b.shape)})
        blobs += [w.flatten(), b.flatten()]
    layers.append({"kind": "linear", "w": list(enc.proj.weight.shape), "b": list(enc.proj.bias.shape)})
    blobs += [enc.proj.weight.detach().flatten(), enc.proj.bias.detach().flatten()]
    torch.cat(blobs).numpy().astype("<f4").tofile(os.path.join(out, "lipenc.bin"))
    rng = np.random.default_rng(3)
    test_seq = rng.normal(0, 0.05, size=(30, N_FRAME)).astype(np.float32)
    test_seq[:, N_COORD:] = np.abs(test_seq[:, N_COORD:])
    with torch.no_grad():
        test_emb = enc(torch.from_numpy(prepare(test_seq, mean, std))[None])[0].tolist()
    meta = {"version": 2, "frames": T, "dims": N_FRAME, "mean": mean.tolist(), "std": std.tolist(), "layers": layers,
            "test": {"seq": test_seq.round(6).tolist(), "embedding": test_emb}, **info}
    json.dump(meta, open(os.path.join(out, "lipenc.json"), "w"))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--grid-dir")
    ap.add_argument("--align")
    ap.add_argument("--crema-dir")
    ap.add_argument("--miracl-dir")
    ap.add_argument("--skip-dtw", action="store_true", help="skip the slow DTW baseline (quick runs)")
    ap.add_argument("--out", required=True)
    ap.add_argument("--steps", type=int, default=3000)
    ap.add_argument("--still", type=float, default=0.004, help="motion threshold for trimming still frames")
    ap.add_argument("--eval-only", action="store_true", help="re-evaluate <out>/lipenc.pt without training")
    ap.add_argument("--extra", action="append", default=[], help="more training data from ml/extract_tree.py: DIR=PREFIX")
    ap.add_argument("--extra-max", type=int, default=0, help="at most this many takes per extra class (0 = all)")
    ap.add_argument("--extra-center", type=float, default=1.0, help="keep this central share of each extra take")
    args = ap.parse_args()
    os.makedirs(args.out, exist_ok=True)

    grid_files = sorted(f[:-4] for f in os.listdir(args.grid_dir) if f.endswith(".npz")) if args.grid_dir else []
    grid_test = [s for s in ("s22", "s23", "s24", "s25") if s in grid_files]
    grid_train = [s for s in grid_files if s not in grid_test]
    crema_files = sorted(f[:-4] for f in os.listdir(args.crema_dir) if f.endswith(".npz")) if args.crema_dir else []
    crema_train = [a for a in crema_files if int(a) <= 1070]
    crema_test = [a for a in crema_files if int(a) > 1070]
    print(f"GRID train {len(grid_train)} test {len(grid_test)} | CREMA-D train {len(crema_train)} test {len(crema_test)}", flush=True)

    if args.eval_only:
        ck = torch.load(os.path.join(args.out, "lipenc.pt"), weights_only=False)
        enc = LipEncoder()
        enc.load_state_dict(ck["enc"])
        mean, std = ck["mean"], ck["std"]
        old = os.path.join(args.out, "encoder_metrics.json")
        info = json.load(open(old))["info"] if os.path.exists(old) else {"classes": len(ck["labels"])}
        evaluate(args, enc, mean, std, crema_test, grid_test, info)
        return

    train = []
    if grid_train:
        train += grid_segments(args.grid_dir, args.align, grid_train)
    if crema_train:
        train += [s[:3] for s in cremad_segments(args.crema_dir, crema_train, args.still)]
    extra_info = {}
    for spec in args.extra:
        d, prefix = spec.rsplit("=", 1)
        segs = extra_segments(d, prefix, args.still, args.extra_max, args.extra_center)
        extra_info[prefix] = {"dir": os.path.basename(os.path.normpath(d)), "takes": len(segs), "classes": len({s[1] for s in segs})}
        print(f"extra {prefix}: {len(segs)} takes, {extra_info[prefix]['classes']} classes", flush=True)
        train += segs
    counts = defaultdict(int)
    for s in train:
        counts[s[1]] += 1
    keep = {l for l, c in counts.items() if c >= 25}
    train = [s for s in train if s[1] in keep]
    labels = sorted(keep)
    li = {l: i for i, l in enumerate(labels)}
    by_lab = defaultdict(list)
    for s in train:
        by_lab[s[1]].append(s[0])
    print(f"training segments {len(train)}, classes {len(labels)}", flush=True)

    sample = [center(resample(s[0])) for s in random.sample(train, min(4000, len(train)))]
    stack = np.concatenate(sample)
    mean = stack.mean(0).astype(np.float32)
    std = np.maximum(stack.std(0), 1e-3).astype(np.float32)

    enc = LipEncoder()
    head = CosFace(128, len(labels))
    opt = torch.optim.AdamW(list(enc.parameters()) + list(head.parameters()), lr=2e-3, weight_decay=1e-3)
    sched = torch.optim.lr_scheduler.OneCycleLR(opt, max_lr=2e-3, total_steps=args.steps, pct_start=0.1)
    t0 = time.time()
    for step in range(args.steps):
        enc.train()
        labs = random.choices(labels, k=192)  # class-balanced batches
        xb = np.stack([prepare(augment(random.choice(by_lab[l])), mean, std) for l in labs])
        xb += np.random.normal(0, 0.03, size=xb.shape).astype(np.float32)
        yb = torch.tensor([li[l] for l in labs])
        loss = F.cross_entropy(head(enc(torch.from_numpy(xb)), yb), yb)
        opt.zero_grad()
        loss.backward()
        opt.step()
        sched.step()
        if step % 250 == 0 or step == args.steps - 1:
            print(f"step {step} loss {loss.item():.3f} ({time.time() - t0:.0f}s)", flush=True)
    info = {"trained_on": {"grid_speakers": grid_train, "crema_actors": len(crema_train), **({"extra": extra_info} if extra_info else {})}, "classes": len(labels),
            "segments": len(train), "steps": args.steps}
    torch.save({"enc": enc.state_dict(), "mean": mean, "std": std, "labels": labels}, os.path.join(args.out, "lipenc.pt"))
    export(enc, mean, std, args.out, info)
    evaluate(args, enc, mean, std, crema_test, grid_test, info)


def evaluate(args, enc, mean, std, crema_test, grid_test, info):
    enc.eval()
    results = {}
    crema_eval = cremad_segments(args.crema_dir, crema_test, args.still) if crema_test else []
    grid_eval = [s for s in grid_segments(args.grid_dir, args.align, grid_test, pairs=False)] if grid_test else []
    miracl_words = miracl_segments(args.miracl_dir, kind="words") if args.miracl_dir else []
    miracl_phrases = miracl_segments(args.miracl_dir, kind="phrases") if args.miracl_dir else []
    for name, segs in (("crema_d_unseen_speakers_12_sentences", crema_eval), ("grid_unseen_speakers_words", grid_eval),
                       ("miracl_unseen_speakers_unseen_words", miracl_words), ("miracl_unseen_speakers_unseen_phrases", miracl_phrases)):
        if not segs:
            continue
        r = {}
        for mode, personal in (("personal", True), ("cross_speaker", False)):
            for k in ((1, 3, 5) if personal else (1, 3)):
                for method, v in few_shot(segs, enc, mean, std, k, personal, use_dtw=not args.skip_dtw).items():
                    r[f"{mode}_{k}shot_{method}"] = v
                print(name, mode, k, {m: (v["top1"], v["top3"]) for m, v in r.items() if m.startswith(f"{mode}_{k}shot")}, flush=True)
        results[name] = r

    if miracl_phrases and miracl_words:
        results["open_set_calibration_miracl"] = open_set_calibration(miracl_phrases, miracl_words, enc, mean, std)
        print("open-set calibration", json.dumps(results["open_set_calibration_miracl"]), flush=True)

    json.dump({"info": info, "results": results}, open(os.path.join(args.out, "encoder_metrics.json"), "w"), indent=1)
    print("saved", args.out, flush=True)


if __name__ == "__main__":
    main()
