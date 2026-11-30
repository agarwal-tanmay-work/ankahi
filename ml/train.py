"""Train Ankahi's word lip-reading model on SLRD mouth crops and export it to ONNX.

Speaker-independent: the test speakers are never seen in training, so the test
score is what a brand-new patient would get with no practice.

Usage:  python ml/train.py out/clips.npz out/  [epochs]
Writes: out/lipword.onnx, out/metrics.json
"""
import json
import math
import sys
import time

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F

T = 20  # frames the model sees (the browser resamples every segment to this)
WORDS = ["paani", "maani", "saah", "nand", "kam", "soor", "dawa", "madad",
         "thadho", "doctor", "bas", "ghar", "saaf", "pakko", "garam"]
# SLRD word -> Ankahi phrase id (words with no Ankahi phrase stay as distractors)
TO_PHRASE = {"paani": "water", "saah": "cant_breathe", "nand": "sleep", "dawa": "medicine",
             "madad": "call_nurse", "thadho": "cold", "doctor": "call_doctor", "bas": "stop",
             "ghar": "call_family", "saaf": "clean", "pakko": "fan", "garam": "hot"}

torch.manual_seed(0)
np.random.seed(0)
torch.set_num_threads(8)


def standardise(x: torch.Tensor) -> torch.Tensor:
    """Per-clip zero mean, unit variance: removes lighting and camera differences."""
    dims = tuple(range(1, x.dim()))
    return (x - x.mean(dims, keepdim=True)) / (x.std(dims, keepdim=True) + 1e-5)


def resample(clip: np.ndarray, start: float, length: float) -> np.ndarray:
    idx = np.clip(np.round(np.linspace(start, start + length - 1, T)).astype(int), 0, clip.shape[0] - 1)
    return clip[idx]


def augment(clip: np.ndarray) -> np.ndarray:
    n = clip.shape[0]
    length = np.random.uniform(0.7, 1.0) * n
    start = np.random.uniform(0, n - length)
    x = resample(clip, start, length).astype(np.float32)
    # small shift, zoom, flip, brightness and contrast, like a different camera
    if np.random.rand() < 0.5:
        x = x[:, :, ::-1]
    dy, dx = np.random.randint(-2, 3), np.random.randint(-4, 5)
    x = np.roll(x, (dy, dx), axis=(1, 2))
    x = x * np.random.uniform(0.7, 1.3) + np.random.uniform(-25, 25)
    if np.random.rand() < 0.3:  # blur-ish: average with a shifted copy
        x = 0.5 * (x + np.roll(x, 1, axis=2))
    return np.ascontiguousarray(x)


class LipWord(nn.Module):
    def __init__(self, classes: int = len(WORDS)):
        super().__init__()

        def block(i, o):
            return nn.Sequential(nn.Conv2d(i, o, 3, padding=1, bias=False), nn.BatchNorm2d(o), nn.ReLU())

        self.frame = nn.Sequential(
            block(1, 16), nn.MaxPool2d(2),   # 16 x 32
            block(16, 32), nn.MaxPool2d(2),  # 8 x 16
            block(32, 64), nn.MaxPool2d(2),  # 4 x 8
            block(64, 64), nn.AdaptiveAvgPool2d((2, 4)),
        )
        self.proj = nn.Linear(64 * 8, 128)
        self.time = nn.Sequential(
            nn.Conv1d(128, 128, 5, padding=2, bias=False), nn.BatchNorm1d(128), nn.ReLU(), nn.Dropout(0.3),
            nn.Conv1d(128, 128, 5, padding=2, bias=False), nn.BatchNorm1d(128), nn.ReLU(),
        )
        self.head = nn.Sequential(nn.Dropout(0.4), nn.Linear(256, classes))

    def forward(self, x):  # x: batch x T x 32 x 64, already standardised
        b, t, h, w = x.shape
        f = self.frame(x.reshape(b * t, 1, h, w)).reshape(b * t, -1)
        f = F.relu(self.proj(f)).reshape(b, t, -1).transpose(1, 2)  # b x 128 x T
        f = self.time(f)
        return self.head(torch.cat([f.mean(2), f.amax(2)], 1))


def evaluate(model, X, y):
    model.eval()
    correct1 = correct3 = 0
    sub_ok = sub_n = 0
    keep = torch.tensor([i for i, w in enumerate(WORDS) if w in TO_PHRASE])
    with torch.no_grad():
        for i in range(0, len(X), 64):
            xb = standardise(torch.from_numpy(np.stack([resample(c, 0, c.shape[0]) for c in X[i:i + 64]]).astype(np.float32)))
            logits = model(xb)
            yb = torch.from_numpy(y[i:i + 64]).long()
            top3 = logits.topk(3, 1).indices
            correct1 += (top3[:, 0] == yb).sum().item()
            correct3 += (top3 == yb[:, None]).any(1).sum().item()
            # 12 words that map to Ankahi phrases, choosing only among those 12
            mask = torch.isin(yb, keep)
            if mask.any():
                sub = logits[mask][:, keep]
                pred = keep[sub.argmax(1)]
                sub_ok += (pred == yb[mask]).sum().item()
                sub_n += mask.sum().item()
    n = len(X)
    return {"top1": correct1 / n, "top3": correct3 / n, "top1_12_phrases": sub_ok / max(sub_n, 1), "clips": n}


def export_weights(model: LipWord, sample_clip: np.ndarray, out: str) -> None:
    """Writes lipword.bin (float32, BatchNorm folded into the convolutions) and
    lipword.json (layer shapes, words, plus one test input/output pair so the
    browser implementation can be checked against PyTorch)."""
    def fold(conv, bn):
        scale = bn.weight / torch.sqrt(bn.running_var + bn.eps)
        w = conv.weight * scale.reshape(-1, *([1] * (conv.weight.dim() - 1)))
        b = bn.bias - bn.running_mean * scale
        return w.detach(), b.detach()

    layers, blobs = [], []

    def add(kind, w, b):
        layers.append({"kind": kind, "w": list(w.shape), "b": list(b.shape)})
        blobs.extend([w.flatten(), b.flatten()])

    for i in (0, 2, 4, 6):  # frame CNN blocks (index 1, 3, 5 are pools)
        blk = model.frame[i]
        add("conv2d", *fold(blk[0], blk[1]))
    add("linear", model.proj.weight.detach(), model.proj.bias.detach())
    add("conv1d", *fold(model.time[0], model.time[1]))
    add("conv1d", *fold(model.time[4], model.time[5]))
    add("linear", model.head[1].weight.detach(), model.head[1].bias.detach())
    flat = torch.cat(blobs).numpy().astype("<f4")
    flat.tofile(f"{out}/lipword.bin")
    x = standardise(torch.from_numpy(resample(sample_clip, 0, sample_clip.shape[0]).astype(np.float32))[None])
    with torch.no_grad():
        logits = model(x)[0].tolist()
    json.dump({"words": WORDS, "to_phrase": TO_PHRASE, "frames": T, "height": 32, "width": 64, "layers": layers,
               "test": {"input": [round(v, 5) for v in x.flatten().tolist()], "logits": logits}},
              open(f"{out}/lipword.json", "w"))


def main(npz: str, out: str, epochs: str = "35"):
    epochs = int(epochs)
    d = np.load(npz)
    X, y, spk = d["X"], d["word"].astype(np.int64), d["speaker"]
    PATIENT = 31  # SLRD's real laryngectomy patient: never trained on, reported separately
    speakers = sorted(set(spk.tolist()) - {PATIENT})
    test_spk, val_spk = speakers[-4:], speakers[-8:-4]
    tr = ~np.isin(spk, test_spk + val_spk + [PATIENT])
    pt = spk == PATIENT
    va, te = np.isin(spk, val_spk), np.isin(spk, test_spk)
    print(f"speakers {len(speakers)}: train {tr.sum()} clips, val {va.sum()}, test {te.sum()} (test speakers {test_spk})", flush=True)

    model = LipWord()
    opt = torch.optim.AdamW(model.parameters(), lr=2e-3, weight_decay=1e-3)
    steps = epochs * math.ceil(tr.sum() / 32)
    sched = torch.optim.lr_scheduler.OneCycleLR(opt, max_lr=2e-3, total_steps=steps, pct_start=0.15)
    Xtr, ytr = X[tr], y[tr]
    best, best_state, history = -1.0, None, []
    for ep in range(epochs):
        model.train()
        t0, loss_sum = time.time(), 0.0
        order = np.random.permutation(len(Xtr))
        for i in range(0, len(order), 32):
            idx = order[i:i + 32]
            xb = standardise(torch.from_numpy(np.stack([augment(Xtr[j]) for j in idx])))
            loss = F.cross_entropy(model(xb), torch.from_numpy(ytr[idx]), label_smoothing=0.1)
            opt.zero_grad()
            loss.backward()
            opt.step()
            sched.step()
            loss_sum += loss.item() * len(idx)
        v = evaluate(model, X[va], y[va])
        history.append({"epoch": ep + 1, "loss": loss_sum / len(Xtr), **v})
        print(f"epoch {ep + 1:2d} loss {loss_sum / len(Xtr):.3f} val top1 {v['top1']:.3f} top3 {v['top3']:.3f} ({time.time() - t0:.0f}s)", flush=True)
        if v["top1"] > best:
            best, best_state = v["top1"], {k: t.clone() for k, t in model.state_dict().items()}

    model.load_state_dict(best_state)
    test = evaluate(model, X[te], y[te])
    val = evaluate(model, X[va], y[va])
    patient = evaluate(model, X[pt], y[pt]) if pt.any() else None
    print("TEST (unseen speakers):", test, flush=True)
    print("REAL PATIENT (laryngectomy, unseen):", patient, flush=True)

    model.eval()
    torch.save(model.state_dict(), f"{out}/lipword.pt")
    export_weights(model, X[te][0], out)
    dummy = torch.zeros(1, T, 32, 64)
    torch.onnx.export(model, dummy, f"{out}/lipword.onnx", input_names=["frames"], output_names=["logits"],
                      opset_version=17, dynamo=False)
    json.dump({"dataset": "SLRD (Sindhi Lip Reading Dataset), CC BY 4.0", "words": WORDS, "to_phrase": TO_PHRASE,
               "frames": T, "height": 32, "width": 64, "train_speakers": int(len(speakers) - 8),
               "val_speakers": val_spk, "test_speakers": test_spk, "val": val, "test": test, "real_patient": patient, "history": history},
              open(f"{out}/metrics.json", "w"), indent=1)
    print("exported", flush=True)


if __name__ == "__main__":
    main(*sys.argv[1:])
