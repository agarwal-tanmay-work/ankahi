# Ankahi's lip word model

A small neural network that reads a silently mouthed word from grey mouth crops. It runs in the browser in plain TypeScript (`src/lib/lipword.ts`), offline, with no extra runtime. The weights are `public/model/lipword.bin`, with shapes in `public/model/lipword.json`.

## Data

**SLRD, the Sindhi Lip Reading Dataset**, by Muhammad Ishaque, Zartasha Baloch and Madeha Memon (Mehran University of Engineering and Technology). It was built for laryngectomy patients.
- 30 speakers, 15 words, 10 repetitions each, recorded in a studio and cropped to the mouth.
- It also includes 15 clips from a real laryngectomy patient.
- Licence: CC BY 4.0. Dataset: https://www.kaggle.com/dsv/20234204 (DOI 10.34740/KAGGLE/DSV/20234204).
- Paper: "A Real-Time Lip-Reading System for Sindhi Speech to Aid Laryngectomy Patients", Journal of Real-Time Image Processing, 2026.

**Why a Sindhi dataset works for Hindi:** no public dataset of Hindi patient words exists; we searched catalogues, papers and vendors. SLRD's words are everyday Hindustani words that look the same or nearly the same on the lips in Hindi. We map 12 of the 15 to Ankahi phrases:

| SLRD word | Ankahi phrase (Hindi cue) | Match |
|---|---|---|
| paani | I need water (Paani) | same word |
| garam | I feel hot (Garam) | same word |
| doctor | Call the doctor (Doctor) | same word |
| dawa | I need my medicine (Dawa) | same word |
| madad | Help! Call the nurse (Madad) | same word |
| bas | Stop, that is enough (Bas) | same word |
| saaf | Please clean me (Saaf) | same word |
| ghar | Call my family (Ghar) | same word |
| thadho | I feel cold (Thanda) | close |
| nand | I want to sleep (Neend) | close |
| saah | I can't breathe (Saans) | close |
| pakko | Please turn on the fan (Pankha) | close |

The other three (maani, kam, soor) stay in the model as "none of these" distractors. All other phrases come from each patient's own examples (Teach screen, matched with DTW on MediaPipe mouth features). Both readers are combined with the nurse's question.

## Model

Each frame (32×64 grey, standardised per clip) goes through 4 convolution blocks to a 128-number vector. Two temporal convolutions follow, then mean and max over 20 frames, then a layer that picks one of 15 words. That is about 290k parameters.

Training uses AdamW with one-cycle learning rate and label smoothing. Augmentation covers time crop and stretch, flips, shifts, brightness and contrast, and blur.

## Honest evaluation

The split is speaker-independent: 22 speakers train, 4 choose the best epoch, and 4 are only tested. The real patient (speaker 31) is never trained on and is reported separately. Results are in `ml/metrics.json`, summarised in the main README.

## Reproduce

```bash
python -m venv venv && venv/bin/pip install torch numpy pillow onnx
python ml/prepare_slrd.py slrd.zip clips.npz Final_Padded_Data    # ~2 min
python ml/train.py clips.npz out 20                               # ~40 min on a laptop CPU
cp out/lipword.json out/lipword.bin public/model/
npx tsx scripts/check-lipword.ts                                  # TypeScript == PyTorch check
```
