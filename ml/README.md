# Ankahi's lip models

Two models run in the browser in plain TypeScript, offline, with no ML runtime:

| Model | Files | Role |
|---|---|---|
| **Lip-signature encoder (v2)** | `public/model/lipenc.{json,bin}`, `src/lib/lipencoder.ts` | The main reader: few-shot recognition of any phrase against the patient's own examples |
| SLRD word model (v1) | `public/model/lipword.{json,bin}`, `src/lib/lipword.ts` | Cold start only: 12 words before anything has been taught |

## Lip-signature encoder (v2)

### Features (identical in Python and the browser)
`ml/lipfeat.py` and `src/lib/lipfeat.ts` compute the same 110 numbers per frame. `npm run check:feat` compares them on a fixture written by `ml/make_feat_fixture.py`.
- **Landmarks:** 43 MediaPipe Face Landmarker lip/chin landmarks (20 outer lip, 20 inner lip, 3 chin), in pixel units, re-expressed in an eye-aligned frame.
  - **Origin:** between the outer eye corners (landmarks 33 and 263).
  - **Axes:** x along the eye line, unit = eye distance.
- **Blendshapes:** the 24 mouth blendshapes (jawOpen + mouth*).
- **Per segment:**
  - linear resample to 24 frames;
  - subtract the segment's mean lip shape (removes the speaker's resting shape);
  - standardise with the training mean/std;
  - append frame-to-frame differences.

  That gives 24 × 220 inputs.

### Data (full-face, multi-speaker, licensed)
| Dataset | Licence | Used for | What we took |
|---|---|---|---|
| GRID audio-visual corpus (Cooke et al. 2006) | CC BY 4.0 | training (19 speakers) + test (s22–s25) | 100–125 videos per speaker, cut into words and word pairs with the official alignments |
| CREMA-D (Cao et al. 2014) | ODbL 1.0 + DbCL 1.0 | training (actors 1001–1070) + test (1071–1091) | 12 fixed sentences, 3 emotions per sentence for training actors, 6 for test actors |
| MIRACL-VC1 (Rekik et al. 2014) | research use | **benchmark only** (never trained on) | 15 speakers × (10 words + 10 phrases) × 10 repetitions |

**Fetching:**
- **GRID:** fetched with HTTP range requests (`ml/fetch_grid_partial.py`), which reads each Zenodo zip's index remotely and skips macOS `__MACOSX/._*` stubs.
- **CREMA-D:** fetched from its GitHub LFS media URLs (`ml/fetch_cremad.py`).

**Features:** extracted with the same `face_landmarker.task` the browser uses (`ml/extract_grid.py`, `ml/extract_dir.py`, `ml/extract_miracl.py`).

### Model and training (`ml/train_encoder.py`)
- **Architecture:** 3 temporal convolutions (kernel 5, 5, 3; 128 channels; BatchNorm folded at export), then mean+max pooling, then a 128-number L2-normalised signature.
- **Loss:** cosine-margin (CosFace, s = 20, m = 0.3), with class-balanced batches over GRID words, GRID word pairs and CREMA-D sentences.
- **Augmentation:** random segment boundaries (up to 15% each end), rotation ±4°, scale ±6%, blendshape gain, Gaussian noise.
- **Few-shot classification in the app:** the prototype of a phrase is the normalised mean signature of its examples (the patient's own count double), and probabilities are softmax(cosine / 0.06).
- **"Unsure" threshold:** calibrated on MIRACL. The best cosine is compared for repetitions of taught phrases against untaught words (`open_set_calibration_miracl` in the metrics).

### Evaluation
`ml/encoder_metrics.json`: every number is measured on speakers never used in training, against DTW on the same features (Ankahi's previous method). The summary table is in the main README.

**Live check:** `ml/make_e2e.py` builds a test for one held-out CREMA-D actor, and `scripts/e2e-lips.mjs` plays it through a fake camera in Microsoft Edge. The app's own code runs everything.

### Reproduce
```bash
# Python 3.12 with mediapipe, opencv-python-headless, numpy, torch (CPU)
python ml/fetch_grid_partial.py grid 100 s1 s2 … s25          # ~45 MB per speaker
python ml/fetch_cremad.py cremad                              # ~1 GB
gdown 1TcPVwcGcFFi98_oNZJBJNUnRii4qCRwx -O miracl/miracl.zip  # MIRACL-VC1, 5.4 GB (benchmark)
python ml/extract_grid.py grid feats/grid public/mediapipe/face_landmarker.task 100 s1 …
python ml/extract_dir.py cremad feats/cremad public/mediapipe/face_landmarker.task 1001 … 1091
python ml/extract_miracl.py miracl/miracl.zip feats/miracl public/mediapipe/face_landmarker.task
python ml/train_encoder.py --grid-dir feats/grid --align grid/alignments.zip --crema-dir feats/cremad --miracl-dir feats/miracl --out out --steps 3000
cp out/lipenc.json out/lipenc.bin public/model/ && npm run check:enc
```
On a 4-core laptop CPU: MediaPipe runs at about 26 ms per frame; training takes 20–40 minutes.

## SLRD word model (v1, cold start)

A small CNN on grey mouth crops, trained on the **Sindhi Lip Reading Dataset**:
- **Dataset:** Ishaque, Baloch, Memon, Mehran University; CC BY 4.0; doi 10.34740/KAGGLE/DSV/20234204.
- **Content:** 30 speakers and 15 laryngectomy-relevant words.

**Accuracy:** on 4 unseen speakers, 21% first guess and 46% top three (chance 7% / 20%). On SLRD's real laryngectomy patient, 3/15 and 9/15 (`ml/metrics.json`).

Since v2 it is used only until a patient has taught any phrase. Scripts: `ml/prepare_slrd.py`, `ml/train.py`.
