# Ankahi · अनकही (the unsaid)

**A voice for hospital patients who cannot make a sound.** The nurse asks out loud; the patient silently mouths, whispers or blinks; Ankahi answers aloud in the nurse's language, in the patient's own voice.

| | |
|---|---|
| **Try it live** | https://ankahi-voice.vercel.app (Chrome; allow camera and microphone) |
| **Run it yourself** | `docker compose up --build` → http://localhost:8080. **No API keys needed.** |
| **Decks** | Finale: [`docs/Ankahi-finale-deck.pdf`](docs/Ankahi-finale-deck.pdf) · Round 2: [`docs/Ankahi-pitch-deck.pdf`](docs/Ankahi-pitch-deck.pdf) |
| **Hackathon** | Scaler × Wispr Flow "India Runs on Voice" · Theme: **Healthcare access** · Team **HeisenHertz** |

### New for the finale
- **Lip reading v2: two readers, fused.**
  - A lip-signature encoder, pre-trained on 41,551 labelled clips of full-face video from 90 speakers (GRID, CC BY 4.0; CREMA-D, ODbL), is combined with template matching (dynamic time warping) on the same features.
  - It learns each patient from **3 silent examples per phrase**.
  - On people and phrases it never saw in training, it picks the right phrase first time **91%** of the time. The encoder alone manages 88% and template matching alone 84% (details in [section 7](#7-lip-reading-engine-v2-and-honest-accuracy)).
- **The patient's own voice.** A 15-second recording (or an old voice note) becomes a voice that speaks any language (Sarvam voice cloning). Every pre-rendered answer is checked by speech recognition before it is saved.
- **The nurse's phone, for a whole ward.**
  - Scan a bed's QR code. Questions, answers and urgent alerts sync, with vibration, end-to-end encrypted. The nurse can ask out loud from the phone.
  - **The nurse answers back:** "I'm on it", "Coming now", "Calling the doctor" are shown and spoken at the bedside in the patient's language, so the patient knows help is coming.
  - **One phone, many beds:** each bed is paired separately, with its own key; alerts name the bed, and questions go to the bed you pick.
- **11 languages.** English, Hindi, Tamil, Malayalam, Telugu, Kannada, Bengali, Marathi, Gujarati, Punjabi and Odia, for the patient and for the nurse, in any pair. Hindi, Tamil and English phrases are written by us. The other eight come from Sarvam translation: we checked every one by translating it back to English and corrected 84 of the 389 by hand ("back" had become "behind me", "call the doctor" had become "phone the doctor"; `scripts/build-i18n.py`). Native speakers should still review them.
- **Stage view.** A live lip-contour overlay and a "How Ankahi decided" panel showing lips × question = answer.
- **Patient-initiated calls** by raising the eyebrows; **pain-level** answers.
- **End-to-end tests in a real browser:** real faces through a fake camera, a two-device relay, voice cloning, plus CI.

---

## Contents
1. [The problem](#1-the-problem)
2. [What Ankahi does](#2-what-ankahi-does)
3. [How it works](#3-how-it-works)
4. [Run it in one command](#4-run-it-in-one-command-no-keys-needed)
5. [API keys (all optional)](#5-api-keys-all-optional)
6. [Screens](#6-screens)
7. [Lip reading engine v2 and honest accuracy](#7-lip-reading-engine-v2-and-honest-accuracy)
8. [The patient's own voice](#8-the-patients-own-voice)
9. [The nurse's phone: end-to-end encrypted](#9-the-nurses-phone-end-to-end-encrypted)
10. [Testing and verification](#10-testing-and-verification)
11. [Architecture and project layout](#11-architecture-and-project-layout)
12. [HTTP API](#12-http-api)
13. [Privacy, safety and limitations](#13-privacy-safety-and-limitations)
14. [How Ankahi meets the judging criteria](#14-how-ankahi-meets-the-judging-criteria)
15. [Built by voice with Wispr Flow](#15-built-by-voice-with-wispr-flow)
16. [Credits and data licences](#16-credits-and-data-licences)

---

## 1. The problem

Many hospital patients in India are **awake and thinking clearly but cannot make a sound**:

- **After throat cancer surgery.** India records **35,169** new larynx cancers and **35,489** hypopharynx cancers a year (GLOBOCAN 2024, IARC). A laryngectomy removes the voice box: the lips and jaw still move, but no voice comes out.
- **In the ICU on a breathing tube.** We estimate **2–5 lakh** alert, voiceless ICU patients a year in India:
  - about 30,000–95,000 ICU beds (2020 estimates);
  - a median stay of 6 days, with 24% ventilated (INDICAPS-II, 132 Indian ICUs, 2021);
  - about half of ventilated patients alert enough to communicate (54%, Happ et al., *Heart & Lung* 2015).
- **After surgery or stroke**, some have only a whisper. Slurred speech affects 20–42% of stroke survivors (BMC Neurology 2022).

Today they point at charts, write (many are too weak, or cannot read), use an electrolarynx (₹10–50k), or the nurse guesses. Voicelessness ranks among the most distressing ICU experiences, alongside thirst, breathlessness and pain (Brambilla et al., *Nursing in Critical Care* 2025).

**India adds two gaps:**
- **Language.** Four southern states supply about 46% of the country's nurses (Rajya Sabha reply, Jul 2026), so the patient and the nurse often share no language.
- **Time.** Only 9.7% of Indian ICUs keep one nurse per patient (ININ-2018 survey, Kashyap et al. 2020).

The only hospital lip-reading product, SRAVI (UK, English only), closed when its maker Liopa went into liquidation in 2024.

## 2. What Ankahi does

One screen faces the bed; the nurse uses a second tab or **their own phone**.

1. **The nurse asks out loud** in any of 11 languages, mixed is fine ("Dard kahan ho raha hai?"):
   - from the nurse's phone (hold to ask),
   - from the bedside screen,
   - by typing or dictating with Wispr Flow,
   - or with a quick question button.
2. **Ankahi narrows the likely answers** from the question. "Where does it hurt?" brings up head, throat and chest; "How bad is the pain?" brings up a little, quite a lot, very bad.
3. **The patient answers however they can:**

   | Patient can… | Ankahi uses |
   |---|---|
   | **move the lips, no sound** | on-device lip reading: a pre-trained **lip encoder fused with template matching** compares the mouthed phrase with the patient's own taught examples (3 per phrase) |
   | **whisper** | hands-free whisper detection (adaptive noise floor), hold-to-whisper, or **Wispr Flow's whisper mode** typing into the whisper box; Sarvam speech-to-text |
   | **only move the eyes** | answers light up one by one; a **half-second blink** selects; a normal blink is ignored |
   | **raise the eyebrows** | "I want to say something": starts listening and alerts the nurse |

4. **Ankahi speaks the answer in the nurse's language**, in the patient's own voice if one was created: mouthed in Hindi, heard in Tamil.
5. **Urgent needs** ("I can't breathe") alert the nurse panel and buzz the paired phone, even before they are confirmed.

More behaviour:
- **Quiet by default:** Ankahi only reads the lips during a 20-second answer window after a question or a patient call, so it never talks by itself while people chat near the bed.
- **Unsure? Confirm, or mouth it again.** Low-confidence readings show the top three for a blink or tap, and Ankahi keeps watching the lips, so mouthing it again can settle it. Twitches (under 0.2 s of lip movement) are ignored. Two long blinks mean "that was wrong".
- **36 phrases** in 11 languages; any sentence also works by whisper or Wispr Flow.
- **The nurse answers back** from the phone ("Coming now", "In 2 minutes", "Calling the doctor", or anything typed); the bedside shows it and says it in the patient's language, in a different voice from the patient's.
- **Works offline:** lip reading, blinks, phrases and cached voices all run on the device.

## 3. How it works

```mermaid
flowchart LR
    N[Nurse asks out loud<br/>phone or bedside] -->|Sarvam speech-to-text| Q[Question]
    Q -->|Claude or offline ranker| C[Likely answers]
    subgraph Patient answers
      L[Silent lips] -->|MediaPipe → v2 features → lip encoder + template matching<br/>vs the patient's own examples| A
      W[Whisper / Wispr Flow] -->|speech-to-text + phrase match| A
      B[Long blink / eyebrows] --> A
    end
    C --> F{lips × question<br/>confident?}
    A --> F
    F -->|yes| S[Speak in the nurse's language<br/>in the patient's own voice]
    F -->|no| T[Top three → blink to confirm] --> S
    S --> P[Nurse panel / phone<br/>end-to-end encrypted]
```

**The key idea: the nurse's question does half the work.** Lip reading alone is hard, but after "Where does it hurt?" only a few answers make sense. Ankahi multiplies *what the lips looked like* by *what answers the question* (`src/lib/ranking.ts`). It speaks only when the top answer is above 0.75 and leads by 0.2, and only if the segment is close enough to a taught phrase; otherwise it asks for a blink.

## 4. Run it in one command (no keys needed)

```bash
git clone https://github.com/agarwal-tanmay-work/ankahi
cd ankahi
docker compose up --build
```

Open **http://localhost:8080**, allow the camera and microphone, click **Start**, then open the nurse panel in a second tab, or pair a phone from the patient screen.

- **Port busy?** Run `ANKAHI_PORT=8090 docker compose up --build` (PowerShell: `$env:ANKAHI_PORT=8090; docker compose up --build`).
- **No `.env` needed.** The app starts with no keys. Features that need a key say "key not set" and fall back.

**Development** (Node 22):

```bash
npm install
npm run dev      # API on :8080 + Vite on :5173
npm test         # type check + self-test + model equivalence checks
```

## 5. API keys (all optional)

Copy `.env.example` to `.env`:

| Variable | Turns on | Without it |
|---|---|---|
| `SARVAM_API_KEY` | Speech-to-text, Indian voices (`bulbul:v3`, with automatic fallback to `bulbul:v4-flash`), translation (`mayura:v1`), **the patient's own voice** (Instant Voice Cloning) | Type or tap questions; the Wispr Flow box works; the browser voice speaks |
| `ANTHROPIC_API_KEY` | Claude ranks answers for free-form questions | The offline ranker handles common Hindi, Tamil and English questions; questions in the other languages are translated to English first (Sarvam) |
| `VITE_ANKAHI_RELAY` (build time) | Use your own ntfy server for the nurse's phone | The public ntfy.sh relay (end-to-end encrypted) |

## 6. Screens

| Route | What it is |
|---|---|
| `#/setup` | Languages (11), bed name, voice, camera check, status ("Lip reading engine: Ready"), **the patient's own voice** (record or upload, consent, create, prepare all answers, delete) |
| `#/patient` | The bedside screen: the nurse's question, answer cards, watching-lips bar, "How Ankahi decided", spoken result, conversation log, whisper box, hold-to-ask, blink mode, **pair the nurse's phone (QR)**, live lip contour |
| `#/stage` | The same, laid out for a projector: big camera with lip overlay, decision panel, big type |
| `#/nurse` | Nurse panel, also on a phone: hold to ask out loud, type or Wispr Flow, quick questions (including pain level), **replies to the patient** (spoken at the bedside in the patient's language), alerts with sound, vibration and the bed's name, **several beds** (bed bar), log grouped by bed |
| `#/record` | Teach: "Teach in 60 seconds" (6 key answers × 3), any phrase × 3–5, live accuracy test, export and import |

## 7. Lip reading engine v2 and honest accuracy

**Features**, computed the same way in the browser (`src/lib/lipfeat.ts`) and in training (`ml/lipfeat.py`); `npm run check:feat` proves they match:
- 43 lip and chin landmarks from MediaPipe Face Landmarker, re-expressed in an eye-aligned frame: origin between the outer eye corners, x along the eye line, unit = eye distance. This removes head roll, position and camera distance.
- The 24 mouth blendshapes.
- Each mouthed segment is resampled to 24 frames, the speaker's resting lip shape is subtracted, and frame-to-frame changes are appended.

**Encoder** (`ml/train_encoder.py`, runs in the browser in plain TypeScript, `src/lib/lipencoder.ts`; `npm run check:enc` proves the browser equals PyTorch):
- **Model:** 3 temporal convolution layers, then mean+max pooling, then a 128-number signature.
- **Training:** a cosine-margin loss on 216 classes: GRID words and word pairs, plus CREMA-D sentences.
- **Augmentation:** random segment boundaries, rotation, scale and noise.

**Fusion: why two readers.**
- The encoder recognises a phrase even when it is mouthed differently from how it was taught (another day, mood or pace), and it can use other people's examples.
- Template matching (DTW: the new segment aligned frame by frame with each taught example) is very precise when the patient repeats a phrase the way they taught it.
- They make different mistakes, so Ankahi averages their probabilities (`src/lib/lipreader.ts`). When one is unsure, its probabilities are flat and the other decides.
- The equal weighting was fixed before testing. `npm run check:fused` proves the browser computes exactly what was evaluated.

**Data.** All full-face, multi-speaker, licensed:
- **GRID audio-visual corpus** (Cooke et al. 2006): CC BY 4.0, Zenodo 10.5281/zenodo.3625687.
  - 24 speakers: 20 for training, 4 held out for testing.
  - 200 videos each: the first 100 in each archive ("bin …" sentences) plus 100 spread over the "lay / place / set …" sentences, so all 51 GRID words appear.
  - In the Zenodo copy, 13 of these 24 speakers' video archives and word-timing folders carry different speaker numbers (for example s22 ↔ s23). Ankahi pairs them by their sentence ids (`ml/lipdata.py`).
- **CREMA-D** (Cao et al. 2014): ODbL 1.0 + DbCL 1.0. 70 training actors; 21 actors held out for testing.
- **MIRACL-VC1** (Rekik et al. 2014): research use, **benchmark only**, never trained on. 15 speakers, 10 words and 10 phrases, 10 repetitions each.

**In the app:**
- The encoder compares a new segment with each phrase's prototype (the mean signature of its examples); template matching compares it with the examples themselves; the two probabilities are averaged.
- A segment far from every taught phrase is treated as "unsure" (threshold calibrated on MIRACL: see `ml/encoder_metrics.json`).
- **Cutting live video into segments** (`src/lib/lips.ts`):
  - **Start:** once the face has been still for 0.3 s, the next lip movement starts a segment, even if the lips hold a shape as they start. Talking that never pauses never starts one.
  - **End:** a segment ends after 0.55 s of stillness and keeps only the movement plus 2 frames, like the taught examples.
  - **Twitches** (under 0.2 s of movement) are ignored.
  - **Replay check:** 756 held-out takes (21 actors; angry, disgusted and fearful deliveries) through a port of this logic (`ml/replay_segmenter.py`, 30 fps).
    - 98% produced a segment, and the first segment was read right 86% of the time.
    - The earlier start rule: 71% and 62%.
- The earlier SLRD mouth-crop word model now only helps before anything has been taught.

**Honest results.** Every test uses **speakers never seen in training** (`ml/encoder_metrics.json`).
- CREMA-D sentences and GRID words were also in the training vocabulary (spoken by other people), so those rows test new speakers.
- **MIRACL-VC1 tests new speakers and new phrases**, the situation of a patient's own phrases.

| Test | Examples per phrase | **Ankahi (fused)**: first guess / top three | Encoder only | Template matching (DTW) only |
|---|---|---|---|---|
| MIRACL-VC1, **unseen phrases**, same person enrolled | 1 | 81% / 94% | 74% / 88% | 73% / 91% |
| MIRACL-VC1, **unseen phrases**, same person enrolled | 3 | **91% / 99%** | 88% / 98% | 84% / 96% |
| MIRACL-VC1, **unseen phrases**, same person enrolled | 5 | 92% / 99% | 89% / 98% | 90% / 99% |
| MIRACL-VC1, **unseen words**, same person enrolled | 3 | 91% / 99% | 90% / 98% | 82% / 95% |
| MIRACL-VC1 phrases, **other people's** examples only | 3 | 51% / 83% | 49% / 77% | 36% / 71% |
| CREMA-D, 12 sentences, 21 unseen actors, same person (different emotions) | 3 | 86% / 95% | 86% / 95% | 28% / 52% |
| GRID, 51 words, 4 unseen speakers, same person | 3 | 68% / 84% | 67% / 84% | 47% / 66% |

**Live in a real browser** (`npm run e2e`): 34 of 36 held-out sentences recognised first try, 35 of 36 in the top three (3 actors × 12 sentences).
- **Setup:** held-out CREMA-D actors' videos play through a fake camera in Microsoft Edge, and the app's own code does the rest: MediaPipe, features, segmenter, the fused lip reader, fusion with the question.
- **Enrollment:** the actor's other recordings (different emotions).
- **Queries:** their angry take of each sentence.

**For reference:** the UK's SRAVI reported 75% first guess and 86% top three on 14 ICU tracheostomy patients (Musalia et al., *Critical Care* 2023).

**Limits we state openly:**
- The datasets are voiced English speech, while patients mouth silently, and models trained on voiced speech degrade on silent speech (Petridis et al., ICASSP 2018). That's why each patient's examples are recorded silently.
- The live browser test uses held-out actors, but its 12 sentences also occur in training (spoken by other people); MIRACL-VC1 is the measure for new phrases.
- No clinical study has been done yet.

**Reproduce** (full commands in [`ml/README.md`](ml/README.md)):
- Download data: `ml/fetch_grid_partial.py` (and `--mix`), `ml/fetch_cremad.py`; MIRACL via its official Google Drive link.
- Extract features: `ml/extract_grid.py`, `ml/extract_dir.py`, `ml/extract_miracl.py`; merge the two GRID batches with `ml/merge_feats.py`.
- Train and evaluate: `python ml/train_encoder.py --grid-dir … --align … --crema-dir … --miracl-dir … --out …` (`--eval-only` re-scores a saved model).

## 8. The patient's own voice

Voice and message banking before laryngectomy is recommended practice (RCSLT), and patients describe their voice as their identity. On **Setup → The patient's own voice**:
1. **Clip:** record 15 seconds (a paragraph to read is shown) or upload an old voice note.
2. **Consent:** tick the consent box.
3. **Create the voice:** Sarvam Instant Voice Cloning returns a voice that can speak **any** of its languages. A Hindi recording answers the Tamil nurse.
4. **Prepare all answers in this voice:** every phrase is rendered in the nurse's language and **transcribed back with speech recognition**. A take that says the wrong words is regenerated, up to 3 times; if it never comes out right, the stock voice is used. All of it is cached on the device for instant, offline playback.
5. **Delete this voice** removes it from Sarvam.

Tested end to end (`scripts/e2e-voice.mjs`): 36 of 36 answers passed verification in the cloned voice.

## 9. The nurse's phone: a whole ward, end-to-end encrypted

On the patient screen, **Pair the nurse's phone** shows a QR code and a link. Give each bed a name on Setup ("Bed 4 · Raju"); it travels with the link and with every message.

**Security:**
- The link carries a random room ID and a 256-bit key **after the `#`**, the part browsers never send to any server.
- Every message is AES-GCM encrypted in the browser and passed through an open-source **ntfy** relay. The relay only ever sees ciphertext under a random topic.
- A hospital can run its own ntfy server (`VITE_ANKAHI_RELAY`).
- Same-device tabs still use `BroadcastChannel`, with no network at all.

**On the phone:**
- Urgent answers and patient calls **vibrate** the phone and chime, with the bed's name.
- The nurse can **hold to ask out loud** from it.
- **Answering back:** "I'm on it" on an alert, or a quick reply ("Coming now", "In 2 minutes", "Calling the doctor", "Got it", "Say it again"), or anything typed or dictated. The bedside shows it in large type and says it in the patient's language, in a stock voice (never the patient's own). Typed replies are translated (Sarvam).
- **A ward:** scan each bed's QR code with the same phone. Every bed is its own encrypted room with its own key; the phone keeps one connection per bed, shows a bed bar, sends questions and replies to the bed you pick, and groups the conversation by bed.

Tested end to end (`scripts/e2e-relay.mjs`) with three separate browser profiles (two bedsides, one phone), through the public relay:
- pairing (the link carries the bed name);
- a question from the phone reaching the bedside screen;
- the answer, in Tamil, reaching the phone;
- the nurse's "Coming now" reaching the bedside in Hindi;
- a second bed pairing with the same phone;
- a question to that bed reaching only that bed, and its answer arriving labelled with its name.

## 10. Testing and verification

| Check | Command | Result |
|---|---|---|
| Type check, logic self-test, model equivalence | `npm test` | **441/441** self-test checks (including every phrase, label and reply in all 11 languages, each in its own script); browser lip encoder = PyTorch (max diff ≈ 2×10⁻⁶); browser features = Python features (≈ 2×10⁻⁷); browser fused reader = Python (probabilities ≈ 10⁻⁵, same first guess on 10/10 held-out clips) |
| Lip reading, live browser with real faces | `npm run e2e -- <assets>` (assets from `ml/make_e2e.py`) | 34 of 36 held-out sentences recognised first try, 35 of 36 in the top three (3 actors × 12 sentences) |
| Teach screen with a camera | `node scripts/e2e-teach.mjs <video.y4m>` | examples captured, 110 features per frame |
| Encrypted relay, three devices | `node scripts/e2e-relay.mjs` | pair → ask → answer → phone → nurse reply → second bed, targeted question: 8/8 pass |
| Own voice with real Sarvam calls | `node scripts/e2e-voice.mjs <clip.wav>` | 36/36 answers verified, voice deleted |
| Sarvam round trip (speech → text) | manual script | 6/6 sentences heard back word for word |
| Fresh clone, no `.env`, `docker compose up` | CI (`.github/workflows/ci.yml`) | main screen served with no keys |

## 11. Architecture and project layout

- **Frontend:** React + TypeScript (Vite). All face, lip and blink processing runs in the browser.
- **Backend:** a small Express API for Sarvam and Claude, so keys stay server-side.
- **Deployment:** Docker Compose or Vercel (static app + one serverless function).

```
src/lib/lipfeat.ts      v2 lip features (identical to ml/lipfeat.py)
src/lib/lipencoder.ts   lip-signature encoder (inference in plain TypeScript) + few-shot classifier
src/lib/lipreader.ts    fused reader: encoder + template matching (DTW); "unsure" threshold
src/lib/lips.ts         segmenter (calibrated on GRID silences vs words) and DTW
src/lib/face.ts         MediaPipe Face Landmarker, v2 features, lip points for the overlay
src/lib/channel.ts      BroadcastChannel + end-to-end encrypted relay (AES-GCM, ntfy); one room per bed, a ward per nurse phone
src/lib/i18n.ts         patient-facing words in 11 languages (generated by scripts/build-i18n.py)
src/lib/ranking.ts      question → likely answers (offline ranker, pain levels), fusion, confidence
src/lib/speech.ts       cached audio → own voice → stock voice → browser voice; pre-rendering
src/components/         OwnVoice (cloning UI), PairNurse (QR), Weave (conversation)
src/screens/            Setup · Patient (+ stage view) · Nurse · Record (Teach)
server/routes/speech.ts Sarvam speech-to-text, voices (+ v4 fallback), voice cloning (+ verification)
ml/                     data fetching, feature extraction, encoder training and evaluation
scripts/                self-test, model/feature checks, end-to-end browser tests, evaluation
public/model/           lipenc.* (encoder), lipword.* (cold-start SLRD model)
```

## 12. HTTP API

| Method | Path | Body | Returns |
|---|---|---|---|
| GET | `/api/health` | none | `{ ok, keys: { sarvam, llm }, llmModel }` |
| POST | `/api/stt` | multipart `audio` (16 kHz WAV) | `{ transcript, language }` |
| POST | `/api/tts` | `{ text, lang, gender, voiceId?, verify? }` | `audio/wav`; header `X-Ankahi-Voice: own | stock` |
| POST | `/api/voice` | multipart `audio`, `lang`, `name`, `consent=yes` | `{ voiceId, transcript }` |
| DELETE | `/api/voice/:id` | none | `{ ok }` |
| POST | `/api/rank` | `{ question, history, phrases }` | `{ ranking }` |
| POST | `/api/translate` | `{ text, to }` | `{ text }` (Claude, then Sarvam) |

Without `SARVAM_API_KEY`, the speech and voice routes answer `503 key_not_set`.

## 13. Privacy, safety and limitations

- **Video never leaves the device.** Face tracking and lip reading run in the browser.
- **Nurse alerts are end-to-end encrypted;** the key exists only in the pairing QR code.
- **The patient's voice** is created only with ticked consent and can be deleted at any time.
- **No accounts and no patient database.** Taught examples stay in the browser unless exported.
- **A communication aid, not a medical device.** Urgent phrases alert the nurse even before confirmation. Ankahi sits beside the call bell, never replacing it.
- **Limitations:**
  - Accuracy on real patients has not been measured.
  - Weak patients, poor light and oxygen masks reduce accuracy.
  - The pre-training data is voiced speech.
  - The public relay has rate limits; hospitals should run their own.

## 14. How Ankahi meets the judging criteria

| Criterion | Evidence |
|---|---|
| **Voice-first experience (30%)** | The conversation is spoken end to end: the nurse asks by voice from a phone; the patient answers with silent speech, a whisper or Wispr Flow; the answer is heard in natural Indian voices, in the patient's own voice. |
| **India relevance (25%)** | 11 languages (10 Indian + English) in any patient–nurse pair, code-mixed questions; cross-language answers for India's nurse–patient language gap; Indian voices; Indian data (GLOBOCAN India, INDICAPS-II, ININ-2018); free and offline on any phone for government hospitals. |
| **Working product (25%)** | Live link; Docker start with no keys; end-to-end browser tests with real faces, a three-device ward relay and voice cloning; 441 logic checks plus 4 model-equivalence checks; CI. |
| **Originality (20%)** | Silent speech in Indian languages; question-aware fusion; a fused few-shot lip reader (pre-trained encoder + template matching) running in plain TypeScript; the patient's own voice with automatic verification; encrypted nurse alerts. |

## 15. Built by voice with Wispr Flow

We built Ankahi by voice: prompts, commit messages and documentation were dictated with Wispr Flow.

Inside the product, Flow is the first rung of the answer ladder:
- patients who can whisper use Flow's whisper mode to type into Ankahi;
- nurses dictate questions with Flow;
- for patients with no sound at all, Ankahi reads the lips.

**Speak: Wispr Flow. Whisper: Wispr Flow. No sound: Ankahi.**

## 16. Credits and data licences

- **GRID audio-visual corpus:** Cooke, Barker, Cunningham, Shao (2006), CC BY 4.0, doi:10.5281/zenodo.3625687.
- **CREMA-D:** Cao, Cooper, Keutmann, Gur, Nenkova, Verma (2014), ODbL 1.0 + DbCL 1.0.
- **MIRACL-VC1:** Rekik, Ben-Hamadou, Mahdi (2014), research use, evaluation only.
- **SLRD, Sindhi Lip Reading Dataset:** Ishaque, Baloch, Memon (Mehran University), CC BY 4.0. Used for the cold-start word model.
- **Software:**
  - Google MediaPipe (Apache 2.0)
  - ntfy (open source)
  - Sarvam AI (speech, voices, translation, voice cloning)
  - Anthropic Claude (optional ranking)
  - Mukta fonts (SIL OFL)

Team **HeisenHertz** · Scaler × Wispr Flow "India Runs on Voice", 2026.
