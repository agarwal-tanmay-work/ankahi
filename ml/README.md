# Ankahi's lip models

Everything runs in the browser in plain TypeScript, offline, with no ML runtime:

| Part | Files | Role |
|---|---|---|
| **Fused lip reader (v2)** | `src/lib/lipreader.ts` | The main reader: encoder + template matching against the patient's own examples, probabilities averaged |
| Lip-signature encoder | `public/model/lipenc.{json,bin}`, `src/lib/lipencoder.ts` | Learned 128-number signature of a mouthed segment |
| Template matching (DTW) | `src/lib/lips.ts` (`dtw`), `src/lib/lipreader.ts` | Frame-by-frame alignment with each taught example |
| SLRD word model (v1) | `public/model/lipword.{json,bin}`, `src/lib/lipword.ts` | Cold start only: 12 words before anything has been taught |

## Features (identical in Python and the browser)
`ml/lipfeat.py` and `src/lib/lipfeat.ts` compute the same 110 numbers per frame. `npm run check:feat` compares them on a fixture written by `ml/make_feat_fixture.py`.
- **Landmarks:** 43 MediaPipe Face Landmarker lip/chin landmarks (20 outer lip, 20 inner lip, 3 chin), in pixel units, re-expressed in an eye-aligned frame.
  - **Origin:** between the outer eye corners (landmarks 33 and 263).
  - **Axes:** x along the eye line, unit = eye distance.
- **Blendshapes:** the 24 mouth blendshapes (jawOpen + mouth*).
- **Segments:** the movement plus 2 still frames on each side, both live (`Segmenter` in `src/lib/lips.ts`) and when teaching (`trim` in `src/screens/Record.tsx`), as in training (`trim_still`).

## Encoder
- **Input:** a segment linearly resampled to 24 frames, the segment's mean lip shape subtracted (removes the speaker's resting shape), standardised with the training mean/std, frame-to-frame differences appended: 24 × 220.
- **Architecture:** 3 temporal convolutions (kernel 5, 5, 3; 128 channels; BatchNorm folded at export), then mean+max pooling, then a 128-number L2-normalised signature. `npm run check:enc` proves the browser equals PyTorch.
- **Loss:** cosine-margin (CosFace, s = 20, m = 0.3), with class-balanced batches over GRID words, GRID word pairs and CREMA-D sentences.
- **Augmentation:** random segment boundaries (up to 15% each end), rotation ±4°, scale ±6%, blendshape gain, Gaussian noise.
- **In the app:** a phrase's prototype is the normalised mean signature of its examples (the patient's own count double); probabilities are softmax(cosine / 0.06).

## Template matching and fusion
- **DTW:** the segment's centred frames, standardised with the encoder's mean/std, are aligned with each taught example (Sakoe-Chiba band of 10 frames, length-normalised). A phrase's distance is the mean of its 3 closest examples; probabilities are softmax(−d / (0.1 × median d)).
- **Fusion:** p = 0.5 × encoder + 0.5 × DTW. This was fixed before testing.
  - On the first model, a sweep of 90 alternatives (weights, temperatures, product instead of average) found none more than 0.5 points better on average across 16 test conditions.
  - Fusing by z-scores instead collapsed where DTW is weak (CREMA-D), which averaging probabilities avoids.
- **Why it helps:** the encoder generalises across sessions, moods and speakers; DTW is precise for a person's own consistent repetitions. They make different mistakes.
- **Check:** `npm run check:fused` compares the browser's fused probabilities with Python's on real held-out clips (`ml/make_fused_fixture.py`).
- **"Unsure":** if the best cosine to any prototype is below 0.55 the answer is offered for confirmation instead of spoken. The threshold is calibrated on MIRACL taught vs untaught items: `open_set_calibration_miracl` in the metrics.

## Data (full-face, multi-speaker, licensed)
| Dataset | Licence | Used for | What we took |
|---|---|---|---|
| GRID audio-visual corpus (Cooke et al. 2006) | CC BY 4.0 | training (20 speakers) + test (s22–s25) | 200 videos per speaker, cut into words and word pairs with the official alignments |
| CREMA-D (Cao et al. 2014) | ODbL 1.0 + DbCL 1.0 | training (actors 1001–1070) + test (1071–1091) | 12 fixed sentences, 3 emotions per sentence for training actors, 6 for test actors |
| MIRACL-VC1 (Rekik et al. 2014) | research use | **benchmark only** (never trained on) | 15 speakers × (10 words + 10 phrases) × 10 repetitions |

**GRID, two things to know:**
- **Sampling.** Each speaker's archive is alphabetical, so its first 100 videos are all "bin …" sentences in blue or green, covering 46 of the 51 words. We add 100 videos spread evenly over the "lay / place / set …" sentences (`fetch_grid_partial.py --mix`), so all 51 words and all colours appear.
- **Labels.** In the Zenodo copy, 13 of these 24 speakers' video archives and alignment folders carry different speaker numbers:
  - s5/s6, s14/s15, s18/s19 and s22/s23 are swapped;
  - s10–s13 are rotated;
  - the s20 videos match alignments/s21.

  Every speaker has their own random set of 1,000 sentences, so `grid_segments` pairs each archive with the alignment folder whose sentence ids match (`grid_alignment_owner` in `ml/lipdata.py`). Before this fix, those speakers' videos produced no training segments at all.

**Fetching:**
- **GRID:** fetched with HTTP range requests (`ml/fetch_grid_partial.py`), which reads each Zenodo zip's index remotely and skips macOS `__MACOSX/._*` stubs.
- **CREMA-D:** fetched from its GitHub LFS media URLs (`ml/fetch_cremad.py`).

**Features:** extracted with the same `face_landmarker.task` the browser uses (`ml/extract_grid.py`, `ml/extract_dir.py`, `ml/extract_miracl.py`).

## Data we looked for, and why there is no Hindi in training

The encoder needs **full-face** video: its features are aligned to the eyes, so mouth-only crops can't be used. It also needs a licence that allows a product. Searched in December 2026 on Zenodo, Figshare, Hugging Face, Mendeley Data and in the papers:

| Dataset | Language | What we found | Used? |
|---|---|---|---|
| LRW, LRS2 (BBC) | English | Non-commercial research only, under an agreement with the BBC | No |
| LRS3 (TED) | English | CC BY-NC-ND | No |
| vVISWa | Hindi, Marathi, English (10 speakers) | Not publicly downloadable | No |
| MARC (Zero-AVSR, 2025) | 82 languages, Hindi included | Assembled from LRS3, MuAViC, VoxCeleb2 and AVSpeech, under their licences | No |
| LipBengal | Bengali (150 speakers) | 62 GB, gated on Hugging Face | No |
| Kannada lip-reading set (Mendeley, 2026) | Kannada (8 speakers, 27 words and phrases) | CC BY 4.0; downloads sit behind a browser check | Test set, once downloaded by hand (`ml/extract_tree.py`, `ml/eval_language.py`) |
| LRW-B (Mendeley) | Bangla | CC BY 4.0; same | Same |
| ID-LR | Indonesian (230 words) | CC BY 4.0, but the archive is password-protected | No |
| LRRo | Romanian | CC BY 4.0, but 64×64 mouth crops only | No |
| SLRD | Sindhi (30 speakers, laryngectomy words) | CC BY 4.0, mouth crops only | Only the cold-start word model |

**What this means:** no Hindi lip-reading data we could download and use. So the language comes from each patient: three silent takes per answer, plus every answer they confirm at the bedside (`withLearned` in `src/lib/people.ts`, at most 4 per answer). A consented silent-lip dataset in Hindi and Tamil, stored as landmark numbers and never video, is the pilot's job.

**Testing on a new language** (any speaker/class video collection, folders or zips):
```bash
python ml/extract_tree.py <download> feats/kannada public/mediapipe/face_landmarker.task
python ml/eval_language.py <model dir with lipenc.pt> feats/kannada kannada --out kannada.json
```
`--extra feats/kannada=kn` adds such a set to training in `ml/train_encoder.py`.

## Evaluation
`ml/encoder_metrics.json`: every number is measured on speakers never used in training.
- **Same tasks for every method.** The encoder, DTW and the fused reader are scored on identical query tasks (up to 400 per condition).
- **Vocabulary.** CREMA-D sentences and GRID words also occur in training (spoken by other people), so those conditions test new speakers. MIRACL-VC1 tests new speakers and new phrases.
- **Live check:** `ml/make_e2e.py` builds a test for one held-out CREMA-D actor, and `scripts/e2e-lips.mjs` plays it through a fake camera in Microsoft Edge. The app's own code runs everything.
- **Segmenter replay:** `ml/replay_segmenter.py` replays held-out takes through a port of the live segmenter (start, hold tolerance, end, trimming, twitch filter) at 30 and 15 fps and reads the first segment with the fused reader. It is how the start rule was chosen.

## Reproduce
```bash
# Python 3.12 with mediapipe, opencv-python-headless, numpy, torch (CPU)
python ml/fetch_grid_partial.py grid 100 s1 s2 … s25                 # first 100 per speaker (~45 MB each)
python ml/fetch_grid_partial.py --mix grid_mix 100 s1 s2 … s25       # 100 more, all sentence types
python ml/fetch_cremad.py cremad                                     # ~1 GB
gdown 1TcPVwcGcFFi98_oNZJBJNUnRii4qCRwx -O miracl/miracl.zip         # MIRACL-VC1, 5.4 GB (benchmark)
python ml/extract_grid.py grid feats/grid public/mediapipe/face_landmarker.task 100 s1 …
python ml/extract_grid.py grid_mix feats/grid_mix public/mediapipe/face_landmarker.task 100 s1 …
python ml/merge_feats.py feats/grid_all feats/grid feats/grid_mix
python ml/extract_dir.py cremad feats/cremad public/mediapipe/face_landmarker.task 1001 … 1091
python ml/extract_miracl.py miracl/miracl.zip feats/miracl public/mediapipe/face_landmarker.task
python ml/train_encoder.py --grid-dir feats/grid_all --align grid/alignments.zip --crema-dir feats/cremad --miracl-dir feats/miracl --out out --steps 4000
cp out/lipenc.json out/lipenc.bin public/model/ && cp out/encoder_metrics.json ml/ && npm run check:enc
python ml/make_fused_fixture.py out feats/grid_all grid/alignments.zip && npm run check:fused
```
On a 4-core laptop CPU: MediaPipe runs at about 26 ms per frame; training takes 15–25 minutes; the full evaluation (with DTW) about 15 minutes. `--eval-only` re-scores a saved model.

## SLRD word model (v1, cold start)

A small CNN on grey mouth crops, trained on the **Sindhi Lip Reading Dataset**:
- **Dataset:** Ishaque, Baloch, Memon, Mehran University; CC BY 4.0; doi 10.34740/KAGGLE/DSV/20234204.
- **Content:** 30 speakers and 15 laryngectomy-relevant words.

**Accuracy:** on 4 unseen speakers, 21% first guess and 46% top three (chance 7% / 20%). On SLRD's real laryngectomy patient, 3/15 and 9/15 (`ml/metrics.json`).

Since v2 it is used only until a patient has taught any phrase. Scripts: `ml/prepare_slrd.py`, `ml/train.py`.
