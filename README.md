# Ankahi · अनकही (the unsaid)

**A voice for hospital patients who cannot make a sound.** The nurse asks out loud; the patient silently mouths, whispers or blinks; Ankahi answers aloud in the nurse's language, in the patient's own voice.

| | |
|---|---|
| **Try it live** | https://ankahi-voice.vercel.app (Chrome; allow camera and microphone) |
| **Run it yourself** | `docker compose up --build` → http://localhost:8080. **No API keys needed.** |
| **Decks** | Finale: [`docs/Ankahi-finale-deck.pdf`](docs/Ankahi-finale-deck.pdf) · Round 2: [`docs/Ankahi-pitch-deck.pdf`](docs/Ankahi-pitch-deck.pdf) |
| **Hackathon** | Scaler × Wispr Flow "India Runs on Voice" · Theme: **Healthcare access** · Team **HeisenHertz** |

### Highlights
- **Lip reading that learns each patient, on the device.**
  - A lip-signature encoder, pre-trained on 41,551 labelled training segments of full-face video from 90 speakers (GRID, CC BY 4.0; CREMA-D, ODbL), is combined with template matching (dynamic time warping) on the same features.
  - It learns each patient from **3 silent examples per answer**, and keeps learning: every answer the patient confirms (a blink or a tap on the right card) becomes one more example, on the device.
  - In the lab, on people it never trained on, it picks the right phrase **out of 10** first time **91%** of the time (MIRACL-VC1); the encoder alone manages 88% and template matching alone 84%. More choices are harder: out of 51 GRID words, 68%. These are healthy speakers on video, speaking aloud; real patients are what a pilot has to measure ([section 7](#7-lip-reading-engine-v2-and-honest-accuracy)).
- **Safety rules built in** ([section 13](#13-privacy-safety-and-limitations)):
  - an urgent answer the lips point to is never pushed down by the nurse's question;
  - Ankahi speaks unasked only when the lips and the question agree and it is sure, and never a bare "yes" or "no";
  - urgent alerts repeat on the nurse's phone until someone taps "I'm on it", and sound at the bedside if nobody answers within a minute;
  - whispered or typed free text that mentions breathing, chest pain, bleeding or help is sent as urgent.
- **The patient's own voice.** A 15-second recording (or an old voice note) becomes a voice that speaks any language (Sarvam voice cloning). Every answer in that voice is checked by speech recognition before it is played or saved; if it doesn't come out right, the stock voice says it instead.
- **The nurse's phone, for a whole ward.**
  - Scan a bed's QR code. Questions, answers and urgent alerts sync, with vibration, end-to-end encrypted. The nurse can ask out loud from the phone.
  - **The nurse answers back:** "I'm on it", "Coming now", "Calling the doctor" are shown and spoken at the bedside in the patient's language, so the patient knows help is coming.
  - **One phone, many beds:** each bed is paired separately, with its own key; alerts name the bed, and questions go to the bed you pick.
- **11 languages.** English, Hindi, Tamil, Malayalam, Telugu, Kannada, Bengali, Marathi, Gujarati, Punjabi and Odia, for the patient and for the nurse, in any pair. Hindi, Tamil and English phrases are written by us. The other eight come from Sarvam translation: we checked every one by translating it back to English and corrected 115 of the 464 by hand ("back" had become "behind me", "call the doctor" had become "phone the doctor", pain levels were blurred; `scripts/build-i18n.py`). Native speakers have not reviewed them yet.
- **44 answers**, including chest pain, bleeding, "something is wrong with my tube", "I can't swallow my saliva" and "Will my voice come back?".
- **Try it with your own face, in 20 seconds.** A visitor mouths three answers twice each; the bedside then reads only their lips (the patient's examples are kept apart), and switches back when the try ends.
- **Inside Ankahi.** A screen that shows what we built beyond the APIs, the fallback behind each one, and live checks anyone can run: relay round trip, translation, and a spoken round trip (our voice out, speech recognition back in).
- **The nurse replies out loud.** "Hold to reply out loud" on the phone: transcribed, then said at the bedside in the patient's language.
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
9. [The nurse's phone: a whole ward, end-to-end encrypted](#9-the-nurses-phone-a-whole-ward-end-to-end-encrypted)
10. [Testing and verification](#10-testing-and-verification)
11. [Architecture and project layout](#11-architecture-and-project-layout)
12. [HTTP API](#12-http-api)
13. [Privacy, safety and limitations](#13-privacy-safety-and-limitations)
14. [How Ankahi meets the finale's judging criteria](#14-how-ankahi-meets-the-finales-judging-criteria)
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
  - Patients with a **tracheostomy** can mouth words to Ankahi. With a tube in the mouth the lips can't move freely: those patients answer with **blinks**, on the same screen and the same nurse phone.
- **After surgery or stroke**, some have only a whisper. Slurred speech affects 20–42% of stroke survivors (BMC Neurology 2022).

Today they point at charts, write (many are too weak, or cannot read), use an electrolarynx (₹10–50k), or the nurse guesses. Voicelessness ranks among the most distressing ICU experiences, alongside thirst, breathlessness and pain (Brambilla et al., *Nursing in Critical Care* 2025).

**India adds two gaps:**
- **Language.** Four southern states supply about 46% of the country's nurses (Rajya Sabha reply, Jul 2026), so the patient and the nurse often share no language.
- **Time.** Only 9.7% of Indian ICUs keep one nurse per patient (ININ-2018 survey, Kashyap et al. 2020).

The only hospital lip-reading product, SRAVI (UK, English only), read every patient with one generic model. It scored 75% in a 14-patient pilot (*Critical Care* 2023), then 21.8% and 34.6% (its two versions) in a 31-patient study, after which a larger trial was judged "not currently feasible" (NHS Health Research Authority summary). Its maker Liopa went into liquidation in 2024. Ankahi never reads cold: it learns each patient first.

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
5. **Urgent needs** ("I can't breathe", chest pain, bleeding, a tube problem) alert the nurse panel and buzz the paired phone, even before they are confirmed, and keep alerting until someone answers. "Help! Call the nurse" and suction alert too.

More behaviour:
- **Quiet by default:** Ankahi only reads the lips during a 20-second answer window after a question or a patient call, so chatting near the bed doesn't make it speak.
- **Unsure? Confirm, or mouth it again.** Unless the lips and the question agree and the reading is clear, the top three are shown for a blink or tap, and Ankahi keeps watching the lips, so mouthing it again can settle it. A bare "yes" or "no" is always confirmed. Twitches (under 0.2 s of lip movement) are ignored. Two long blinks mean "that was wrong", and the nurse's phone is told.
- **44 phrases** in 11 languages; any sentence also works by whisper or Wispr Flow.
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

**The key idea: the nurse's question does half the work.** Lip reading alone is hard, but after "Where does it hurt?" only a few answers make sense. Ankahi multiplies *what the lips looked like* by *what answers the question* (`src/lib/ranking.ts`).
- It speaks without asking only when the lips' own first choice is also the combined first choice, above 0.85 and ahead by 0.2, the segment is close to a taught phrase, and the answer is not a bare yes or no. Otherwise the patient confirms with a blink or tap.
- The question can raise an answer but never lower an urgent one: if the lips point to "I can't breathe", it is offered first whatever was asked, and the nurse is alerted at once.

## 4. Run it in one command (no keys needed)

```bash
git clone https://github.com/agarwal-tanmay-work/ankahi
cd ankahi
docker compose up --build
```

Open **http://localhost:8080**, allow the camera and microphone, click **Start**, then open the nurse panel in a second tab, or pair a phone from the patient screen.

- **Port busy?** Run `ANKAHI_PORT=8090 docker compose up --build` (PowerShell: `$env:ANKAHI_PORT=8090; docker compose up --build`).
- **No `.env` needed.** The app starts with no keys. Without them, the browser's own voice speaks and questions are understood on the device.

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
| `ANTHROPIC_API_KEY` | Claude ranks answers for free-form questions (not set on the live site) | The on-device ranker handles common Hindi, Tamil and English questions; questions in the other languages are translated to English first (Sarvam) |
| `ALLOWED_ORIGINS` | Other sites allowed to call the API (comma-separated) | Only the app's own pages can call it |
| `VITE_ANKAHI_RELAY` (build time) | Use your own ntfy server for the nurse's phone | The public ntfy.sh relay (end-to-end encrypted) |

## 6. Screens

| Route | What it is |
|---|---|
| `#/setup` | What Ankahi is and how to try it ("Start the bedside screen", "Be the nurse"); languages (11), bed name, voice, system check, **the patient's own voice** (record or upload, consent, create, prepare all answers, delete), **New patient** (clears this device: examples, voice, bed name, pairing, cached answers) |
| `#/patient` | The bedside screen: the nurse's question, answer cards, watching-lips bar, "How Ankahi decided", spoken result, conversation log, whisper box, hold-to-ask, blink mode, **pair the nurse's phone (QR)**, live lip contour |
| `#/stage` | The same, laid out for a projector: big camera with lip overlay, decision panel, big type |
| `#/nurse` | Nurse panel, also on a phone: hold to ask out loud, type or Wispr Flow, quick questions (including pain level), **replies to the patient** (quick replies, typed, or **hold to reply out loud**; spoken at the bedside in the patient's language), alerts with sound, vibration and the bed's name until acknowledged, **several beds** (bed bar), log grouped by bed |
| `#/record` | Teach: **"Try it with your own face"** (3 answers × 2, about 20 s, for a visitor), "Teach in 60 seconds" (6 key answers × 3), any phrase × 3–5, "Whose lips" (the bedside reads one person at a time), live accuracy test, export and import |
| `#/inside` | **Inside Ankahi:** built by us vs the APIs we call vs the fallback for each; how one silent answer is decided; measured results; **Run the live checks** (server and keys, camera and microphone, lip model, relay round trip, translation, spoken round trip) |

## 7. Lip reading engine v2 and honest accuracy

**Features**, computed the same way in the browser (`src/lib/lipfeat.ts`) and in training (`ml/lipfeat.py`); `npm run check:feat` proves they match:
- 43 lip and chin landmarks from MediaPipe Face Landmarker, re-expressed in an eye-aligned frame: origin between the outer eye corners, x along the eye line, unit = eye distance. This removes head roll, position and camera distance.
- The 24 mouth blendshapes.
- Each mouthed segment is resampled to 24 frames, the speaker's resting lip shape is subtracted, and frame-to-frame changes are appended.

**Encoder** (41,551 training segments; GRID word pairs overlap single words, so segments share frames; `ml/train_encoder.py`, runs in the browser in plain TypeScript, `src/lib/lipencoder.ts`; `npm run check:enc` proves the browser equals PyTorch):
- **Model:** 3 temporal convolution layers, then mean+max pooling, then a 128-number signature.
- **Training:** a cosine-margin loss on 216 classes: GRID words and word pairs, plus CREMA-D sentences.
- **Augmentation:** random segment boundaries, rotation, scale and noise.

**Fusion: why two readers.**
- The encoder recognises a phrase even when it is mouthed differently from how it was taught (another day, mood or pace), and it can use other people's examples.
- Template matching (DTW: the new segment aligned frame by frame with each taught example) is very precise when the patient repeats a phrase the way they taught it.
- They make different mistakes, so Ankahi averages their probabilities (`src/lib/lipreader.ts`). When one is unsure, its probabilities are flat and the other decides.
- The equal weighting was set before this model was tested. On the first model, a sweep of 90 alternatives (weights, temperatures, product instead of average) found none more than half a point better, so we kept the simplest. `npm run check:fused` proves the browser computes exactly what was evaluated.
- Where template matching is weak (CREMA-D, a different emotion from the examples), fusion equals the encoder rather than beating it.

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

**Live in a real browser** (`npm run e2e`): 34 of 36 held-out sentences recognised first try, 35 of 36 in the top three (3 actors × 12 sentences). Re-checked on one actor after the safety changes: 11 of 12 first try, 12 of 12 in the top three.
- **Setup:** held-out CREMA-D actors' videos play through a fake camera in Microsoft Edge, and the app's own code does the rest: MediaPipe, features, segmenter, the fused lip reader, fusion with the question.
- **Enrollment:** the actor's other recordings (different emotions).
- **Queries:** their angry take of each sentence.

**For reference, not comparison:** the UK's SRAVI reported 75% first guess and 86% top three on 14 ICU tracheostomy patients (Musalia et al., *Critical Care* 2023), and 21.8% / 34.6% for its two versions in a later 31-patient study (NHS Health Research Authority summary). Those are real patients; our numbers are lab video.

**Limits we state openly:**
- The datasets are voiced English speech, while patients mouth silently, and models trained on voiced speech degrade on silent speech (Petridis et al., ICASSP 2018). That's why each patient's examples are recorded silently.
- The live browser test uses held-out actors, but its 12 sentences also occur in training (spoken by other people); MIRACL-VC1 is the measure for new phrases.
- No clinical study has been done yet.
- No Hindi training data: we found no Hindi lip-reading dataset we could download and use (searched Zenodo, Figshare, Hugging Face, Mendeley Data and the papers; vVISWa, with Hindi words from 10 speakers, isn't public). Each patient's own examples carry the language; a consented silent-Hindi dataset is the pilot's job.

**Reproduce** (full commands in [`ml/README.md`](ml/README.md)):
- Download data: `ml/fetch_grid_partial.py` (and `--mix`), `ml/fetch_cremad.py`; MIRACL via its official Google Drive link.
- Extract features: `ml/extract_grid.py`, `ml/extract_dir.py`, `ml/extract_miracl.py`; merge the two GRID batches with `ml/merge_feats.py`.
- Train and evaluate: `python ml/train_encoder.py --grid-dir … --align … --crema-dir … --miracl-dir … --out …` (`--eval-only` re-scores a saved model).

## 8. The patient's own voice

Voice and message banking before laryngectomy is recommended practice (RCSLT), and patients describe their voice as their identity. On **Setup → The patient's own voice**:
1. **Clip:** record 15 seconds (a paragraph to read is shown) or upload an old voice note.
2. **Consent:** the patient's own consent (a nod or a long blink is enough), with the nurse as witness; family decides only if the patient cannot.
3. **Create the voice:** Sarvam Instant Voice Cloning returns a voice that can speak **any** of its languages. A Hindi recording answers the Tamil nurse.
4. **Prepare all answers in this voice:** every phrase is rendered in the nurse's language and **transcribed back with speech recognition**. A take passes only with at most 15% wrong characters and every "not" kept ("I can't breathe" must never become "I can breathe"). A failing take is regenerated, up to 3 times; if none passes, the stock voice says it. Answers made later (for example after changing the nurse's language) go through the same check. All of it is cached on the device for instant, offline playback.
5. **Delete this voice** removes it from Sarvam and its saved answers from the device; if Sarvam can't be reached, it says so and keeps the voice listed.
6. The server only speaks Ankahi's own phrases and replies in a patient's cloned voice; any other text is said in a stock voice.

Tested end to end with real Sarvam calls (`scripts/e2e-voice.mjs`), with the strict check: on the first run 43 of 44 answers passed in the cloned voice (the other was said in the stock voice), on the second 44 of 44.

## 9. The nurse's phone: a whole ward, end-to-end encrypted

On the patient screen, **Pair the nurse's phone** shows a QR code and a link. Give each bed a name on Setup ("Bed 4 · Raju"); it travels with the link and with every message.

**Security:**
- The link carries a random room ID and a 256-bit key **after the `#`**, the part browsers never send to any server.
- Every message is AES-GCM encrypted in the browser and passed through an open-source **ntfy** relay. The relay only ever sees ciphertext under a random topic.
- A hospital can run its own ntfy server (`VITE_ANKAHI_RELAY`).
- Same-device tabs still use `BroadcastChannel`, with no network at all.

**On the phone:**
- Urgent answers and patient calls **vibrate** the phone (Android; iPhones don't let web pages vibrate) and chime, with the bed's name. They stay at the top, most serious first, and sound again every 15 seconds until someone taps **I'm on it**.
- A **Latest answer** card shows how it was given: confirmed by the patient (tap, blinks, whisper) or read from the lips and not confirmed, with the confidence.
- The nurse can **hold to ask out loud** from it, and **hold to reply out loud**: the reply is transcribed, translated and said at the bedside.
- **Answering back:** "I'm on it" on an alert, or a quick reply ("Coming now", "In 2 minutes", "Calling the doctor", "Got it", "Say it again"), or anything typed or dictated. The bedside shows it in large type and says it in the patient's language, in a stock voice (never the patient's own). Typed replies are translated (Sarvam).
- **A ward:** scan each bed's QR code with the same phone. Every bed is its own encrypted room with its own key; the phone keeps one connection per bed, shows a bed bar, sends questions and replies to the bed you pick, and groups the conversation by bed.

Tested end to end (`scripts/e2e-relay.mjs`) with three separate browser profiles (two bedsides, one phone), through the public relay:
- pairing (the link carries the bed name);
- a question from the phone reaching the bedside screen;
- the answer, in Tamil, reaching the phone;
- the nurse's "Coming now" reaching the bedside in Hindi;
- a second bed pairing with the same phone;
- a question to that bed reaching only that bed, and its answer arriving labelled with its name;
- a question sent while that bed's screen was reconnecting still arriving (each device asks the relay for what it missed);
- an urgent answer alarming the phone with the bed's name, "I'm on it" telling the patient help is coming, and the acknowledged alert staying acknowledged after the phone reloads.

## 10. Testing and verification

| Check | Command | Result |
|---|---|---|
| Type check, logic self-test, model equivalence | `npm test` | **554/554** self-test checks: 70 named checks of the logic and texts (safety rules, ranking, segmenter, blinks, negation, whisper variants, learning from confirmed answers, every text in its own script) plus 484 whisper-matching checks (44 phrases × 11 languages). Browser lip encoder = PyTorch (max diff ≈ 2×10⁻⁶); browser features = Python features (≈ 2×10⁻⁷); browser fused reader = Python (probabilities ≈ 10⁻⁵, same first guess on 10/10 held-out clips) |
| Lip reading, live browser with real faces | `npm run e2e -- <assets>` (assets from `ml/make_e2e.py`) | 34 of 36 held-out sentences recognised first try, 35 of 36 in the top three (3 actors × 12 sentences) |
| Teach screen with a camera | `node scripts/e2e-teach.mjs <video.y4m>` | examples captured, 110 features per frame |
| "Try it with your own face" | `node scripts/e2e-try.mjs <video.y4m> <examples.json>` | a visitor's takes saved apart from the patient's; the bedside reads only the visitor's lips, then goes back: 6/6 pass |
| Learning from confirmed answers | `node scripts/e2e-learn.mjs <video.y4m>` | an unsure reading puts up cards; tapping one saves that mouthed take as the patient's example of the answer, taught examples untouched, still there after a reload: 5/5 pass |
| The nurse's voice, both ways, with real speech | `node scripts/e2e-voice-loop.mjs <spoken .wav>` | a question spoken in Tamil on the phone is shown and said at the bedside in Hindi; a spoken reply is said in Hindi: 3/3 pass |
| Encrypted relay, three devices | `node scripts/e2e-relay.mjs` | pair → ask → answer → phone → nurse reply → second bed, targeted question → message during a reconnect → urgent alert → "I'm on it" → reload: 12/12 pass, locally and on the live site |
| Own voice with real Sarvam calls | `node scripts/e2e-voice.mjs <clip.wav>` | two runs: 43/44 and 44/44 answers verified word for word in the cloned voice (the miss was said in the stock voice); voice deleted |
| Sarvam round trip (speech → text) | manual script | 6/6 sentences heard back word for word |
| API protections | `curl` against the server | another site's request → 403; over the rate limit → 429; oversized body → 413 |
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

**Protections:** every `POST` and `DELETE` must come from the app's own pages (or `ALLOWED_ORIGINS`); each route is rate-limited per client and per server instance (429 with `Retry-After`); bodies are capped (JSON 64 KB, speech 3 MB, voice clip 6 MB; `/api/tts` text ≤ 300 characters); errors never echo upstream details.

## 13. Privacy, safety and limitations

**Where data goes**

| Data | Where it goes |
|---|---|
| Camera video, face and lip landmarks | Nowhere: processed in the browser only |
| Taught lip examples | Stored in this browser only, until exported or cleared with **New patient** |
| The nurse's spoken question, a whisper | Sarvam (an Indian company) for speech recognition, through our API in Vercel's Mumbai region (`bom1`); not stored by Ankahi |
| Text to translate or speak | Sarvam (translation, voices); Claude only if `ANTHROPIC_API_KEY` is set (it is not on the live site) |
| The patient's voice clip | Sarvam, to create the cloned voice, with consent; deleted from Sarvam with **Delete this voice** |
| Messages to the nurse's phone | The ntfy relay, AES-GCM encrypted in the browser; the key exists only in the pairing link and QR code |

**Safety rules** (tested in `scripts/selftest.ts`):
1. The nurse's question can raise an answer but never lower an urgent one; if the lips point to an urgent answer, it is offered first and the nurse is alerted before the patient confirms.
2. Ankahi speaks unasked only when the lips and the question agree on a clear answer, never a bare "yes" or "no"; everything else is confirmed with a blink or tap.
3. Urgent alerts and calls repeat on the nurse's phone until someone taps "I'm on it"; after a minute with no answer the bedside screen sounds and asks anyone nearby to call a nurse.
4. Whispered or typed free text that mentions breathing, chest pain, bleeding or help is sent as urgent; the patient's own voice is used only for answers verified word for word.

**Consent:** the patient's voice is created only with the patient's own consent (a nod or long blink), with the nurse as witness. **New patient** clears everything of the previous patient from the device.

**Regulation:** we treat Ankahi as a low-risk assistive communication aid that sits beside the nurse call bell and monitors, never replacing them. SRAVI, with a similar purpose, was certified as a Class I medical device (CE marked, 2021). Before any paid use we will get a regulatory opinion under India's Medical Devices Rules, 2017 and CDSCO's guidance on software; a pilot would run under ethics committee approval with registration in the Clinical Trials Registry of India.

**Limitations:**
- Accuracy on real patients has not been measured; all numbers above are from healthy speakers on video.
- Weak patients, poor light and oxygen masks reduce accuracy; patients with a tube in the mouth use blinks.
- The pre-training data is voiced speech, mostly English; silent Indian-language lip data is the next thing to collect, with consent.
- Eight of the eleven languages are machine-translated and back-checked, not yet reviewed by native speakers.
- The public relay has rate limits; hospitals should run their own. Alerts reach a phone only while the nurse page is open (no push notifications yet).

## 14. How Ankahi meets the finale's judging criteria

**Round 1 (mentors, every team):**

| Criterion | Where to see it |
|---|---|
| **Build depth (50%)**: logic, data and fallbacks beyond the APIs | The **Inside** screen: our lip encoder (trained by us on 41,551 segments from 90 speakers) fused with template matching, in plain TypeScript and checked equal to PyTorch; the question ranker and lips × question fusion; the safety rules; the voice verification loop; the encrypted ward relay with catch-up; 115 of 464 translations fixed by hand; the GRID speaker fix. Every API has a fallback (table on the Inside screen). |
| **Live reliability (20%)**: mentors use it themselves, off-script | "Try it with your own face" (20 s) for any visitor; hand them the nurse phone; live checks on the Inside screen; offline lip reading, phrases and voices; relay catch-up; alerts that repeat until acknowledged; browser tests of every flow (section 10). |
| **Voice-first flow (15%)** | The nurse asks out loud and replies out loud from the phone; the patient answers with silent speech or a whisper; every answer is spoken, in the patient's own voice. Taps and blinks are the fallback, not the flow. |
| **User fit for voice (15%)** | Voiceless patients (laryngectomy, tracheostomy) and their nurses. Voice wins because the nurse's hands are busy, a spoken answer crosses languages and rooms, and it can still be the patient's own voice. |

**Round 2 (jury, top 15), 25% each:** problem and market (section 1; deck slides 2–3), competitive edge and adoption (deck slides 4, 8, 10), technical depth and relevance (sections 3, 7–10; deck slides 5–7), risks and challenges (section 13; deck slide 9).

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
