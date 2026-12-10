"""Replays held-out CREMA-D takes through a port of the app's live Segmenter (src/lib/lips.ts) and reads
the first segment with the fused lip reader, as the bedside screen would.

Each take is padded like the live test (2 s still before, 3 s after, tracker jitter) and replayed at
30 and 15 frames per second. Three start rules are compared:
  old start     - 3 consecutive moving frames right after >= 300 ms of stillness (the earlier rule)
  dip-tolerant  - a hold shorter than 150 ms while the lips start does not reset the count
  armed + dip   - the app's rule: once the face has been still for 300 ms the segmenter is armed,
                  and the next movement (holds allowed) starts a segment; talking that never pauses
                  never arms it
Enrollment: the actor's NEU/HAP/SAD takes trimmed like Teach; queries: the given emotions.

Usage: python ml/replay_segmenter.py <ml dir> <lipenc.pt> <cremad feats dir> [emotions, default ANG]
"""
import sys

import numpy as np
import torch

sys.path.insert(0, sys.argv[1])
from lipdata import fill_missing, trim_still  # noqa: E402
from lipfeat import prepare  # noqa: E402
from train_encoder import ENC_W, TEMP, LipEncoder, dtw, dtw_feats, dtw_probs, softmax_rows  # noqa: E402

ck = torch.load(sys.argv[2], weights_only=False)
enc = LipEncoder()
enc.load_state_dict(ck["enc"])
enc.eval()
mean, std = ck["mean"], ck["std"]
EMOS = (sys.argv[4] if len(sys.argv) > 4 else "ANG").split(",")
T = dict(motionStart=0.0035, startFrames=3, stillBeforeMs=300, stillEndMs=550, minFrames=6, minMotionMs=200, maxSegmentMs=4000)
PAD = 2


def motion(a, b):
    return float(np.abs(a[:86] - b[:86]).mean())


def segment(frames, dt, dip_ms, armed_mode=False):
    """Port of Segmenter.push; dip_ms=0 is the old start logic. armed_mode: once the face has been
    still for stillBeforeMs, the next movement may start a segment (until a segment ends)."""
    armed = False
    prev = None
    frames_buf, pre, last_idx = [], [], -1
    first_at = last_at = 0.0
    active, mc, still, started, lead = False, 0, 0.0, 0.0, 0.0
    out, t = [], 0.0
    for v in frames:
        t += dt
        if prev is None:
            still = t
        m = motion(v, prev) if prev is not None else 0.0
        prev = v
        mv = m > T["motionStart"]
        if not active:
            if not mv:
                if dip_ms and mc > 0 and t - last_at < dip_ms:
                    frames_buf.append(v)
                    pre = (pre + [v])[-PAD:]
                    continue
                mc, frames_buf = 0, []
                if still == 0:
                    still = t
                if armed_mode and t - still >= T["stillBeforeMs"]:
                    armed = True
                pre = (pre + [v])[-PAD:]
                continue
            if mc == 0:
                lead = t - still if still else 0
                if armed_mode and still and t - still >= T["stillBeforeMs"]:
                    armed = True
                frames_buf = list(pre)
                first_at = t
            last_at = t
            mc += 1
            still = 0
            frames_buf.append(v)
            last_idx = len(frames_buf) - 1
            pre = (pre + [v])[-PAD:]
            if mc >= T["startFrames"] and (armed if armed_mode else lead >= T["stillBeforeMs"]):
                active, started = True, t
            continue
        frames_buf.append(v)
        if mv:
            still, last_idx, last_at = 0, len(frames_buf) - 1, t
        elif still == 0:
            still = t
        if (still and t - still >= T["stillEndMs"]) or t - started >= T["maxSegmentMs"]:
            seg = frames_buf[:last_idx + 1 + PAD]
            ok = last_at - first_at >= T["minMotionMs"] and len(seg) >= T["minFrames"]
            frames_buf, active, mc, still, pre, last_idx, armed = [], False, 0, t, [], -1, False
            if ok:
                out.append(np.array(seg))
    return out


def emb(x):
    with torch.no_grad():
        return enc(torch.from_numpy(prepare(x.astype(np.float32), mean, std))[None])[0].numpy()


rng = np.random.default_rng(0)
res = {}
n = 0
for actor in range(1071, 1092):
    data = np.load(f"{sys.argv[3]}/{actor}.npz")
    ex, qs = {}, []
    for k in data.files:
        _, sent, emo, _ = k.split("_")
        seq = fill_missing(data[k])
        if seq is None:
            continue
        if emo in ("NEU", "HAP", "SAD"):
            ex.setdefault(sent, []).append(trim_still(seq, 0.0035))
        elif emo in EMOS:
            qs.append((sent, seq))
    labels = sorted(ex)
    P = np.stack([np.mean([emb(x) for x in ex[l]], 0) for l in labels])
    P /= np.linalg.norm(P, axis=1, keepdims=True)
    F = {l: [dtw_feats(x.astype(np.float32), mean, std) for x in ex[l]] for l in labels}

    def read(q):
        re = (P @ emb(q))[None]
        f = dtw_feats(q.astype(np.float32), mean, std)
        rd = np.array([[-np.mean(sorted(dtw(f, g) for g in F[l])[:3]) for l in labels]])
        p = ENC_W * softmax_rows(re, TEMP) + (1 - ENC_W) * dtw_probs(rd)
        return labels[int(np.argmax(p[0]))]

    for sent, seq in qs:
        n += 1
        padded = np.concatenate([np.repeat(seq[:1], 60, 0), seq, np.repeat(seq[-1:], 90, 0)])
        padded[:, :86] += rng.normal(0, 0.0008, size=(len(padded), 86))
        for fps in (30, 15):
            frames = padded if fps == 30 else padded[::2]
            for name, dip, arm in (("old start", 0, False), ("dip-tolerant", 150, False), ("armed + dip", 150, True)):
                segs = segment(frames, 1000 / fps, dip, arm)
                r = res.setdefault((fps, name), [0, 0])
                if segs:
                    r[0] += 1
                    r[1] += read(segs[0]) == sent
for (fps, name), (found, right) in sorted(res.items()):
    print(f"{fps} fps, {name:13s}: segment found {found}/{n} ({found / n:.1%}), first segment read right {right}/{n} ({right / n:.1%})")
