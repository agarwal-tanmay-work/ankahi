# Ankahi · अनकही (the unsaid)

**A spoken voice for hospital patients who cannot make a sound.** The nurse asks out loud; the patient whispers, silently mouths or blinks; Ankahi says the answer aloud in the nurse's language.

| | |
|---|---|
| **Try it live** | https://ankahi-voice.vercel.app (Chrome; allow camera and microphone; open the nurse panel in a second tab) |
| **Run it yourself** | `docker compose up --build`, then open http://localhost:8080. **No API keys needed.** |
| **Pitch deck** | [`docs/Ankahi-pitch-deck.pdf`](docs/Ankahi-pitch-deck.pdf) (11 slides) |
| **Hackathon** | Scaler × Wispr Flow "India Runs on Voice" · Theme: **Healthcare access** · Team **HeisenHertz** |

---

## Contents
1. [The problem](#1-the-problem)
2. [What Ankahi does](#2-what-ankahi-does)
3. [How it works](#3-how-it-works)
4. [Run it in one command](#4-run-it-in-one-command-no-keys-needed)
5. [API keys (all optional)](#5-api-keys-all-optional)
6. [Screens](#6-screens)
7. [The lip model and honest accuracy](#7-the-lip-model-and-honest-accuracy)
8. [Testing and verification](#8-testing-and-verification)
9. [Architecture and project layout](#9-architecture-and-project-layout)
10. [HTTP API](#10-http-api)
11. [Privacy, safety and limitations](#11-privacy-safety-and-limitations)
12. [How Ankahi meets the judging criteria](#12-how-ankahi-meets-the-judging-criteria)
13. [Built by voice with Wispr Flow](#13-built-by-voice-with-wispr-flow)
14. [Roadmap](#14-roadmap)
15. [Credits](#15-credits)

---

## 1. The problem

Many hospital patients in India are **awake and thinking clearly but cannot make a sound**:

- **After a laryngectomy** (voice box removed for throat cancer), their lips, tongue and jaw still move, but no voice comes out. India records **35,169 new laryngeal cancer cases a year**, the second-highest number after China (GLOBOCAN 2024, IARC).
- **In the ICU, on a ventilator or tracheostomy,** patients are often alert but voiceless for days or weeks. We estimate **2–5 lakh such patients a year in India**. The estimate uses about 30,000–95,000 ICU beds (2020 estimates), a median stay of 6 days, 24% ventilated (INDICAPS-II, 132 Indian ICUs, 2021), and about half of ventilated patients alert enough to communicate (54%, Happ et al., *Heart & Lung* 2015).
- **After surgery or stroke,** some are left with only a whisper that nobody hears on a noisy ward. Slurred speech affects 20–42% of stroke survivors (BMC Neurology 2022).

Today they write on paper (many are too weak, or cannot write), point at picture boards, or the nurse guesses. Voicelessness ranks among the most distressing ICU experiences, alongside thirst, breathlessness and pain (Brambilla et al., *Nursing in Critical Care* 2025). **India adds a language gap:** the patient may speak Hindi or Bhojpuri while the nurse speaks Tamil or Malayalam, so even written notes fail.

## 2. What Ankahi does

One screen faces the bed; a nurse panel runs in a second tab or window.

1. **The nurse asks out loud** in Hindi, Tamil or English, mixed is fine ("Dard kahan ho raha hai?"). The nurse can also type, dictate with Wispr Flow, or tap a quick question.
2. **Ankahi narrows the likely answers** from the question ("Where does it hurt?" brings up head, throat, chest).
3. **The patient answers however they can:**

   | Patient can… | Ankahi uses |
   |---|---|
   | **whisper** | hands-free voice detection (adaptive noise floor), hold-to-whisper, or **Wispr Flow's whisper mode** typing into the whisper box; Sarvam speech-to-text |
   | **move the lips, no sound** | on-device lip reading: our **trained word model** (12 high-need words, no practice needed) plus the patient's **own taught examples** (any phrase) |
   | **only move the eyes** | answers light up one by one; a **half-second blink** selects; a normal blink is ignored |

4. **Ankahi speaks the answer aloud in the nurse's language** with natural Indian voices: said in Hindi, heard in Tamil.
5. **Urgent needs** ("I can't breathe", "The pain is very bad") flash a red alert with a chime on the nurse panel, even before they are confirmed.

Other behaviour:
- **Quiet by default.** Ankahi only reads the lips for 20 seconds after a question, or after someone presses "Patient wants to say something". It never talks by itself while people chat near the bed.
- **Unsure? Confirm.** Low-confidence guesses show the top three for a blink. Two long blinks mean "that was wrong".
- **34 phrases** in Hindi, English and Tamil, across needs, answers, people, feelings, body parts and urgent. Any sentence also works through whisper or Wispr Flow.
- **Works offline:** after one visit, a service worker keeps the app, models and phrase bank available with no internet.
- **Night mode** for dark wards, and an installable web app.

## 3. How it works

```mermaid
flowchart LR
    N[Nurse asks out loud<br/>Hindi · Tamil · English] -->|Sarvam speech-to-text| Q[Question text]
    Q -->|Claude or offline keyword ranker| C[Likely answers<br/>context scores]
    subgraph Patient answers
      W[Whisper / Wispr Flow] -->|speech-to-text + phrase match| A
      L[Silent lips] -->|word model + personal DTW| A
      B[Long blink] -->|scan and select| A
    end
    C --> F{lip score × context<br/>confident?}
    A --> F
    F -->|yes| S[Speak in nurse's language<br/>Sarvam voice / cached / browser voice]
    F -->|no| T[Top three → blink to confirm] --> S
    S --> P[Nurse panel log<br/>urgent alert + chime]
```

**The key idea: the nurse's question does half the work.** Lip reading alone is hard, but after "Where does it hurt?" only a handful of answers make sense. Ankahi multiplies *what the lips looked like* by *what answers the question* (`src/lib/ranking.ts`, `fuse`). It speaks only when the top answer is above 0.75 and leads the next by at least 0.2; otherwise it asks for a blink.

## 4. Run it in one command (no keys needed)

Requirements: Docker Desktop and Chrome. Then:

```bash
git clone https://github.com/agarwal-tanmay-work/ankahi
cd ankahi
docker compose up --build
```

Open **http://localhost:8080**, allow the camera and microphone, click **Start**, and open the nurse panel (Setup → Open nurse panel) in a second tab.

- **Port 8080 busy?** Run `ANKAHI_PORT=8090 docker compose up --build` (PowerShell: `$env:ANKAHI_PORT=8090; docker compose up --build`) and open http://localhost:8090.
- **No `.env` file is needed.** The app starts and shows its main screen without any keys. Features that need a key show a clear "key not set" message and fall back (see below).

**Development** (Node 22):

```bash
npm install
npm run dev         # Express API on :8080 + Vite on :5173 → open http://localhost:5173
npm run typecheck
npm run build && npm start
```

## 5. API keys (all optional)

Copy `.env.example` to `.env` and fill in what you have:

| Variable | Turns on | Without it |
|---|---|---|
| `SARVAM_API_KEY` | Speech-to-text for the nurse and whispers (`saarika:v2.5`, auto language detection), natural Indian voices (`bulbul:v3`), and translation of free-text whispers (`mayura:v1`) | Type or tap questions; the Wispr Flow box still works; the browser's built-in voice speaks |
| `ANTHROPIC_API_KEY` | Claude ranks likely answers for any free-form question, and translates first | The offline keyword ranker handles common Hindi, Tamil and English questions in romanised and native script |
| `SARVAM_TTS_MODEL`, `SARVAM_MALE_VOICE`, `SARVAM_FEMALE_VOICE`, `SARVAM_STT_MODEL`, `SARVAM_TRANSLATE_MODEL`, `ANKAHI_LLM_MODEL` | Override model and voice names if a vendor renames them | Sensible defaults |

**Works with no keys and no internet:** lip reading, blink selection, the phrase bank in three languages, offline question understanding, cached voices and the browser voice.

## 6. Screens

| Route | What it is |
|---|---|
| `#/setup` | Languages (patient and nurse), voice, camera check, service status ("12 words ready", key status), Start (unlocks browser audio) |
| `#/patient` | The bedside screen: the nurse's question, large English-first answer cards with the patient's script beneath and a "Mouth:" cue, the watching-lips bar, spoken result, conversation log, whisper box, hold-to-ask, blink mode, and a live preview of what the lip model sees |
| `#/nurse` | Nurse panel: ask by typing or Wispr Flow dictation, quick questions (work offline), urgent alerts with sound, conversation log, counts |
| `#/record` | Teach: "Teach in 60 seconds", record any phrase ×5, a live 10-round accuracy test, export/import of examples |
| `#/permissions` | How to allow the camera and microphone |

The patient screen and nurse panel sync through `BroadcastChannel` (two tabs of the same browser, no server round trip).

## 7. The lip model and honest accuracy

**Data.** No public Hindi or Tamil lip-reading dataset of patient words exists; we searched catalogues (Hugging Face, Kaggle, Zenodo, Mendeley, OpenSLR), papers and commercial vendors. We trained on **SLRD, the Sindhi Lip Reading Dataset**:
- by Muhammad Ishaque, Zartasha Baloch and Madeha Memon, Mehran University; CC BY 4.0; https://www.kaggle.com/dsv/20234204;
- built for laryngectomy patients: 30 speakers × 15 words × 10 repetitions, plus 15 clips from a real laryngectomy patient.

Its words (paani, dawa, madad, doctor, garam, bas, saaf, ghar…) are everyday Hindustani words that look the same, or nearly the same, on Hindi lips. 12 of them map to Ankahi phrases; the table is in [`ml/README.md`](ml/README.md).

**Model.** A small neural network (about 290k parameters):
- 4 convolution blocks per 32×64 grey mouth frame;
- 2 temporal convolutions over 20 frames;
- mean + max pooling, then 15 classes.

It was trained in PyTorch (`ml/train.py`) and **runs in the browser in plain TypeScript** (`src/lib/lipword.ts`), with no ML runtime. The browser output matches PyTorch to within 3×10⁻⁶ (`npm run check:model`). The mouth crop is cut from the webcam using MediaPipe lip landmarks (`src/lib/face.ts`).

**Honest, speaker-independent results** (`ml/metrics.json`). Lips only, no question context, no practice, choosing from 15 words:

| Tested on | First guess right | Right word in top three |
|---|---|---|
| 4 speakers the model never saw (597 clips) | **21%** | **46%** |
| A real laryngectomy patient, never trained on (15 clips) | **3 of 15** | **9 of 15** |
| Random guessing | 7% | 20% |

That is about three times better than chance, and not good enough to speak unchecked. So Ankahi:
1. multiplies lip scores by the question's context;
2. shows the top three for a blink to confirm;
3. lets every patient **teach their own phrases** in about a minute. These are matched with dynamic time warping on 25+ MediaPipe mouth blendshapes plus 4 lip-shape measurements (`src/lib/lips.ts`).

**Reproduce:** `python ml/prepare_slrd.py slrd.zip clips.npz Final_Padded_Data`, then `python ml/train.py clips.npz out 20`. See [`ml/README.md`](ml/README.md).

## 8. Testing and verification

| Check | Command | Result |
|---|---|---|
| Logic self-test: whisper/Wispr text → phrase (34 phrases × 3 languages plus real-world variants and negations such as "paani nahi chahiye"), question → likely answers (romanised and native script), blink timing, lip segmenter, DTW and fusion | `npm run selftest` | **138 / 138 pass** |
| Lip model: TypeScript inference equals PyTorch | `npm run check:model` | max difference 2.4×10⁻⁶ |
| Types | `npm run typecheck` | clean |
| Sarvam round trip: generate Hindi, Tamil and English speech, feed it back to speech-to-text | manual script, run locally and against the live site | **6 / 6** sentences heard back word for word, correct language detected |
| Fresh clone with no `.env`: `docker compose up --build` | manual | health OK, main screen 200, models served, keyed features answer "key not set" |
| Live deployment | https://ankahi-voice.vercel.app/api/health | `{"ok":true,…}` |

## 9. Architecture and project layout

- **Frontend:** React + TypeScript (Vite). All face, lip and blink processing runs in the browser.
- **Backend:** a small Express API used for Sarvam and Claude, so keys stay server-side.
- **Deployment:** Docker Compose (multi-stage, `node:22-slim`, non-root user) or Vercel (static app + one serverless function for `/api`).

```
server/app.ts        shared /api app (health, speech, llm) used by Docker and Vercel
server/index.ts      Docker/Node server: /api + static dist/ with cache headers
server/routes/       health.ts · speech.ts (Sarvam STT/TTS) · llm.ts (ranking; translation via Claude → Sarvam)
api/index.ts         Vercel serverless entry
src/screens/         Setup · Patient · Nurse · Record (Teach) · PermissionHelp
src/lib/face.ts      MediaPipe Face Landmarker (GPU→CPU fallback), lip geometry, mouth crop
src/lib/lipword.ts   the trained word model, inference in plain TypeScript
src/lib/lips.ts      mouth features, segmenter, DTW classifier for taught examples
src/lib/ranking.ts   default ranking, offline keyword ranker, fusion, confidence rule
src/lib/match.ts     whisper/Wispr text → phrase (edit distance + key words, negation guard)
src/lib/blink.ts     deliberate-blink detection (≥0.5 s; double = undo)
src/lib/vad.ts       hands-free whisper detection with an adaptive noise floor
src/lib/speech.ts    cached audio → Sarvam voice → browser voice
public/phrases.json  34 phrases in Hindi, English, Tamil with short mouth cues
public/model/        lip model weights (lipword.bin) and shapes (lipword.json)
public/mediapipe/    face model (committed) + WASM runtime (copied at build)
ml/                  dataset preparation, training, metrics
scripts/             selftest, model check, MediaPipe fetch, example merge/evaluate
docs/                pitch deck (HTML + PDF), video script, submission pack
```

About **3,500 lines** of our own TypeScript and Python, written during the hackathon.

## 10. HTTP API

| Method | Path | Body | Returns |
|---|---|---|---|
| GET | `/api/health` | none | `{ ok, keys: { sarvam, llm }, llmModel }` |
| POST | `/api/stt` | multipart `audio` (16 kHz mono WAV) | `{ transcript, language }` or 503 `key_not_set` |
| POST | `/api/tts` | `{ text, lang: "hi"\|"en"\|"ta", gender }` | `audio/wav` or 503 `key_not_set` |
| POST | `/api/rank` | `{ question, history, phrases }` | `{ ranking }` (Claude; the client falls back to offline ranking) |
| POST | `/api/translate` | `{ text, to }` | `{ text }` (Claude, then Sarvam `mayura:v1`) |

## 11. Privacy, safety and limitations

- **Video never leaves the device.** Face tracking, lip reading and blinks run in the browser. Only audio sent for transcription and text for voices or translation go to the cloud, and only when keys are set.
- **No accounts and no patient database.** Taught examples stay in the browser (IndexedDB) unless exported.
- **A communication aid, not a medical device.** Urgent phrases alert the nurse even before confirmation, marked "unconfirmed". Ankahi sits beside the nurse call bell, never replacing it.
- **Known limitations:**
  - lip reading accuracy on new speakers is modest (above);
  - weak patients, poor light, beards and oxygen masks reduce it further;
  - the training data is Sindhi, not Hindi or Tamil;
  - no clinical study has been done yet.

## 12. How Ankahi meets the judging criteria

| Criterion | Evidence |
|---|---|
| **Voice-first experience (30%)** | The whole conversation is spoken. The nurse asks by voice (Sarvam speech-to-text, Hindi, Tamil and English auto-detected; or Wispr Flow dictation). The patient answers by whisper (hands-free detection or Wispr Flow) or with silent speech (lip reading), and hears and is heard through natural Indian voices. No forms. |
| **India relevance (25%)** | Hindi, Tamil and English, code-mixed questions, cross-language answers (said in Hindi, heard in Tamil), Indian voices, native scripts. Built for Indian ICUs and cancer wards with Indian data (GLOBOCAN India, INDICAPS-II). Runs free and offline in a browser for government hospitals. |
| **Working product (25%)** | Live link; one-command Docker start with no keys; 138 automated checks; Sarvam round trip 6/6; a trained model with speaker-independent evaluation; offline service worker. |
| **Originality (20%)** | Silent speech for voiceless patients in Indian languages. The nurse's question is fused with lip reading. One app goes from whisper to lips to blinks. Our own lip model, trained on a laryngectomy dataset, runs in plain TypeScript in the browser. |

## 13. Built by voice with Wispr Flow

We built Ankahi by voice: prompts to our coding tools, commit messages, this README and our submission answers were dictated with Wispr Flow, in English and Hinglish.

Inside the product, Flow is part of the answer ladder:
- nurses dictate questions into the nurse panel;
- patients who can still whisper use Flow's whisper mode to type into Ankahi, which speaks it aloud;
- for patients with no sound at all, Ankahi reads the lips.

**Speak: Wispr Flow. Whisper: Wispr Flow. No sound: Ankahi.**

## 14. Roadmap

- **Hindi and Tamil lip data** from consented volunteers through the Teach screen (`npm run merge-examples`, `npm run evaluate`).
- **A muscle-sensor necklace** (open-source BioAmp sensors from Upside Down Labs), so silent speech works under an oxygen mask and in the dark.
- **The patient's own voice**, recreated from old voice notes, with consent.
- **A real-patient pilot** with speech therapists in one head-and-neck cancer ward and one ICU.
- **More languages** through Sarvam, and an Android app.

## 15. Credits

- **SLRD, the Sindhi Lip Reading Dataset:** Muhammad Ishaque, Zartasha Baloch, Madeha Memon (Mehran University of Engineering and Technology), CC BY 4.0, DOI 10.34740/KAGGLE/DSV/20234204. Paper: "A Real-Time Lip-Reading System for Sindhi Speech to Aid Laryngectomy Patients", *Journal of Real-Time Image Processing*, 2026.
- **Google MediaPipe** Face Landmarker (Apache 2.0).
- **Sarvam AI** speech-to-text, voices and translation; **Anthropic Claude** (optional) for answer ranking.
- Fonts: Mukta and Mukta Malar (SIL Open Font License), self-hosted.

Team **HeisenHertz** · Scaler × Wispr Flow "India Runs on Voice", 2026.
