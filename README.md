# Ankahi · अनकही (the unsaid)

**A voice for hospital patients who cannot make a sound.**
- The nurse asks out loud, in her language.
- The patient mouths the answer silently, whispers or blinks.
- Ankahi says the answer out loud in the nurse's language, in the patient's own voice, and the nurse's phone gets it too.

[![CI](https://github.com/agarwal-tanmay-work/ankahi/actions/workflows/ci.yml/badge.svg)](https://github.com/agarwal-tanmay-work/ankahi/actions/workflows/ci.yml)

| | |
|---|---|
| **Try it live** | https://ankahi-voice.vercel.app (Chrome on a laptop; allow the camera and microphone) |
| **Run it yourself** | `docker compose up --build`, then open http://localhost:8080. **No API keys needed.** |
| **Look inside** | https://ankahi-voice.vercel.app/#/inside: what we built, what we call, the fallback for each, and live checks anyone can run |
| **Finale deck** | [`docs/Ankahi-finale-deck.pdf`](docs/Ankahi-finale-deck.pdf) (11 slides) · Round 2 deck: [`docs/Ankahi-pitch-deck.pdf`](docs/Ankahi-pitch-deck.pdf) |
| **Hackathon** | Scaler × Wispr Flow "India Runs on Voice" · Theme: **Healthcare access** · Team **HeisenHertz** |

> **In one paragraph.** After throat-cancer surgery or on a breathing tube, many patients are awake and thinking clearly but cannot make a sound, and in India their nurse often speaks a different language. Ankahi turns a laptop or tablet at the bedside into their voice. It reads the patient's silently mouthed answer from the lips with a model **we trained ourselves**, which learns each patient from three silent examples per answer and keeps learning from every answer they confirm. It uses the nurse's question to narrow the likely answers, and says the answer out loud in any of 11 Indian languages, in the patient's own cloned voice, checked word for word before it is played. Urgent needs ("I can't breathe") alarm the nurse's phone, end-to-end encrypted, until someone answers. The video never leaves the device.

<p align="center">
  <img src="docs/img/readme-start.jpg" alt="Ankahi's start screen: Start the bedside screen, Try it with your own face, Be the nurse, and three reasons voice wins" width="470">
  &nbsp;
  <img src="docs/img/readme-nurse.jpg" alt="The nurse's phone: hold to ask out loud, type or dictate, quick questions, replies to the patient" width="218">
</p>

---

## Ankahi in one minute

- **Who it is for:**
  - patients who can't make a sound: after a laryngectomy, with a tracheostomy, in the ICU, or with only a whisper;
  - the nurses and families who are trying to understand them.
- **What it does:**
  - **The nurse asks** out loud from her own phone.
  - **The patient answers** however they can: silent lips, a whisper, a long blink or raised eyebrows.
  - **Ankahi speaks** the answer in the nurse's language and the patient's own voice, and alerts the nurse's phone when it's urgent.
- **What we built, beyond the APIs:**
  - our own lip-reading model, trained by us on 41,551 video segments from 90 people, running in the browser and proven equal to PyTorch;
  - fusion of what the lips said with what the question asked;
  - safety rules, each with a test;
  - a word-by-word check of the cloned voice;
  - an end-to-end encrypted ward relay that catches up after a dropped connection;
  - 11 languages, with 115 machine translations fixed by hand;
  - a fallback for every API.
- **Proof that it works:**

  | Result | What it means |
  |---|---|
  | **91%** | right answer out of 10, first guess, on people the model never saw (lab video, 3 examples each) |
  | **34 / 36** | held-out sentences read right first time, live in a real browser through a fake camera |
  | **87 / 88** | answers came out word for word in a cloned voice |
  | **12 / 12** | steps of the three-device relay test, also on the live site |
  | **673 / 673** | self-test checks |

  CI is green on every recent push.
- **What we haven't proven yet** ([details](#16-limitations-stated-plainly)):
  - All accuracy numbers come from healthy speakers on video. Real patients are what our pilot will measure.
  - We found no Hindi lip-reading data we could legally use, so each patient's own examples carry the language.

---

## The finale build (13 Dec 2026): one simple screen

Everything below still exists, but the patient now sees just **one screen** with three buttons. It opens at [ankahi-voice.vercel.app](https://ankahi-voice.vercel.app) (`#/talk`).

| Button | What happens |
|---|---|
| **Lips** | The nurse's phone is told at once that the patient wants to say something. The patient mouths one of the lip words silently; Ankahi shows its best 3 guesses as cards; a tap says the answer out loud and sends it to the nurse's phone. |
| **Mic** (centre) | The patient says or whispers **anything** in Hindi, English or Hinglish. Sarvam turns it into text, translates it, and speaks it in the nurse's language. |
| **Nurse's phone** | Shows a QR code. The nurse scans it once; that phone (`#/alerts`) then chimes and vibrates for every answer. Urgent answers repeat every 15 seconds until the nurse taps **I'm on it**. |

**What changed, and what is true about it:**

- **No training by the patient.** The lips read from a ready-made library shipped with the app (`public/starter-examples.json`): **5 important answers that look different on the lips** — *dry mouth, washroom, pain, can't breathe, nurse* — recorded **10 times each** by our teammate Madhu (48 usable takes) on the recorder at `#/collect`. Read against her own other takes (each take left out in turn, `scripts/check-library.ts`), the right answer came **first 77%** of the time and was **on the 3 cards 98%** of the time. That is one person reading her own lips; a stranger's lips will score lower, and we have not measured that yet. When a patient confirms an answer, Ankahi keeps that take (at most 4 per answer) and reads that patient better from then on.
- **Why only 5 lip words.** With all 54 answers and 2 takes each, the lips were right first only 24% of the time. Fewer, more distinct words recorded many times is what makes the demo dependable. Every other answer is one tap away (**"None of these: show all"**) or simply said or whispered into the mic.
- **54 answers** (10 added: blanket, light, itchy, dizzy, can't sleep, go home, phone, glasses, time, wet), written by us in Hindi, Tamil and English and translated with Sarvam into the other languages, then back-translated and fixed by hand where needed. Older sections below that say 44 describe the earlier build and the tests run on it.
- **Hindi, English and Hinglish.** The finale build offers these three for both the patient and the nurse (`#/settings`). Hinglish uses Sarvam Mayura's code-mixed translation followed by Sarvam transliteration into Roman letters (for example *"Kya aapko water chahiye?"*), spoken by the Hindi voice. The other eight languages are marked *coming soon* in the settings.
- **Look.** Layered Indian motifs (a scalloped flower, an arch, a jharokha diamond, a temple) drawn as SVG in blue, green, pink and orange (`src/components/Motif.tsx`); each moment has its colour, and the camera sits inside an arch. Type: Plus Jakarta Sans, with Mukta for Indian scripts.
- **Tested.** `npm test` 673/673; browser tests with a fake camera and microphone: `e2e-library` 5/5 (also on the live site), `e2e-simple` 6/6, `e2e-simple-phone` 3/3 (pairing through the encrypted relay), `e2e-hinglish` 3/3.

## For judges: where each criterion is answered

**Round 1 (mentors; decides the top 15)**

| Criterion | Weight | What to look at | Check it yourself in a minute |
|---|---|---|---|
| **Build depth**: "the logic, data and fallbacks you built beyond the APIs" | 50% | [§6 Lip-reading engine](#6-the-lip-reading-engine), [§7 Understanding the question](#7-understanding-the-nurses-question), [§8 Safety](#8-safety-by-design), [§9 Own voice](#9-the-patients-own-voice), [§10 Ward relay](#10-the-nurses-phone-and-the-ward), [§12 Fallbacks](#12-offline-first-and-a-fallback-for-everything), [§13 Data](#13-data-what-we-trained-on-what-we-tested-on-what-we-fixed) | Open **Inside** (`#/inside`) and press **Run the live checks**. Then read the "What we built, and what we call" table. |
| **Live reliability**: "mentors use it themselves, off-script" | 20% | [§4 Try it yourself](#4-try-it-yourself-in-three-minutes), [§12 Fallbacks](#12-offline-first-and-a-fallback-for-everything), [§17 Testing](#17-testing-and-verification) | Open the site: tap the **mic** and say anything in Hindi, English or Hinglish; it is said in the nurse's language. Tap **Lips** and mouth *dry mouth*, *washroom*, *pain*, *can't breathe* or *nurse*; tap the right card. See [the finale build](#the-finale-build-13-dec-2026-one-simple-screen). |
| **Voice-first flow**: "how much of the core task runs on voice" | 15% | [§3 What Ankahi does](#3-what-ankahi-does) | The nurse asks and replies **out loud** from her phone. The patient answers with **silent speech or a whisper**. Every answer is **spoken**. |
| **User fit for voice**: "a clear user, a real pain point, why voice wins" | 15% | [§1 The problem](#1-the-problem), [§2 Users, and why voice wins](#2-the-users-and-why-voice-wins) | The start screen's "Why voice" panel. |

**Round 2 (jury; top 15; 25% each)**

| Criterion | README | Deck |
|---|---|---|
| Problem and market opportunity | [§1](#1-the-problem), [§21](#21-market-and-business-model) | slides 2–3 |
| Competitive edge and adoption potential | [§2](#2-the-users-and-why-voice-wins), [§22](#22-competition-and-our-edge), [§21](#21-market-and-business-model) | slides 4, 8, 10 |
| Technical depth and relevance | [§5](#5-architecture) to [§17](#17-testing-and-verification) | slides 5–7 |
| Risks and challenges | [§16](#16-limitations-stated-plainly), [§23](#23-risks-and-how-we-handle-them) | slide 9 |

---

## Contents

0. [The finale build: one simple screen](#the-finale-build-13-dec-2026-one-simple-screen)
1. [The problem](#1-the-problem)
2. [The users, and why voice wins](#2-the-users-and-why-voice-wins)
3. [What Ankahi does](#3-what-ankahi-does)
4. [Try it yourself in three minutes](#4-try-it-yourself-in-three-minutes)
5. [Architecture](#5-architecture)
6. [The lip-reading engine](#6-the-lip-reading-engine)
7. [Understanding the nurse's question](#7-understanding-the-nurses-question)
8. [Safety by design](#8-safety-by-design)
9. [The patient's own voice](#9-the-patients-own-voice)
10. [The nurse's phone, and the ward](#10-the-nurses-phone-and-the-ward)
11. [Eleven languages](#11-eleven-languages)
12. [Offline first, and a fallback for everything](#12-offline-first-and-a-fallback-for-everything)
13. [Data: what we trained on, what we tested on, what we fixed](#13-data-what-we-trained-on-what-we-tested-on-what-we-fixed)
14. [Honest accuracy](#14-honest-accuracy)
15. [Inside Ankahi: the screen that opens the hood](#15-inside-ankahi-the-screen-that-opens-the-hood)
16. [Limitations, stated plainly](#16-limitations-stated-plainly)
17. [Testing and verification](#17-testing-and-verification)
18. [Run it, configure it, deploy it](#18-run-it-configure-it-deploy-it)
19. [HTTP API and its protections](#19-http-api-and-its-protections)
20. [Privacy and security](#20-privacy-and-security)
21. [Market and business model](#21-market-and-business-model)
22. [Competition, and our edge](#22-competition-and-our-edge)
23. [Risks, and how we handle them](#23-risks-and-how-we-handle-them)
24. [What's next](#24-whats-next)
25. [Project layout](#25-project-layout)
26. [Built by voice with Wispr Flow](#26-built-by-voice-with-wispr-flow)
27. [Credits, licences and references](#27-credits-licences-and-references)

---

## 1. The problem

**Many hospital patients in India are awake and thinking clearly, but cannot make a sound.**

- **After throat cancer surgery.**
  - India records **35,169** new larynx cancers and **35,489** new hypopharynx cancers a year, both sexes ([GLOBOCAN 2024 India fact sheet](https://gco.iarc.who.int/media/globocan/factsheets/populations/356-india-fact-sheet.pdf), IARC).
  - About **1.35 lakh** people are living within five years of one of those diagnoses (82,184 + 52,392, the same fact sheet's five-year prevalence).
  - A laryngectomy removes the voice box: the lips and jaw still move, but no voice comes out.
- **In the ICU, on a breathing tube.**
  - India has an estimated 30,000–95,000 ICU beds ([Kapoor et al. 2020](https://www.medrxiv.org/content/10.1101/2020.06.16.20132787v1); a 2021 study estimated about 30,000).
  - In 132 Indian ICUs, the median stay was **6 days** and **24%** of patients were on a ventilator ([INDICAPS-II, 2021](https://pmc.ncbi.nlm.nih.gov/articles/PMC8645819)).
  - **54%** of ventilated patients were awake and alert enough to communicate (Happ et al., *Heart & Lung* 2015).
  - At 75% bed occupancy, that is roughly **1.8–5.6 lakh** alert, voiceless ICU patients a year. This is our estimate; the arithmetic is in [§21](#21-market-and-business-model).
  - Patients with a **tracheostomy** can mouth words. With a tube in the mouth the lips can't move freely, so those patients answer with **blinks**, on the same screen.
- **After surgery or a stroke,** some people have only a whisper. Slurred speech affects 20–42% of stroke survivors (*BMC Neurology* 2022).

**What happens today:**
- Patients point at charts, or try to write (many are too weak, or can't read).
- Some use an electrolarynx (₹10,000–50,000).
- Often the nurse simply guesses.

Being unable to speak ranks among the most distressing parts of an ICU stay, alongside thirst, breathlessness and pain (Brambilla et al., *Nursing in Critical Care* 2025).

**India adds two gaps:**
- **Language.** Kerala, Karnataka, Andhra Pradesh and Tamil Nadu account for nearly half of India's registered hospital nursing workforce ([South First, on a Rajya Sabha reply of July 2026](https://thesouthfirst.com/health/south-india-leads-indias-nursing-workforce-as-national-ratio-remains-below-who-benchmark/)). Nurses work far from home, so the patient and the nurse often share no language.
- **Time.** Only **9.7%** of Indian ICUs keep one nurse per patient ([ININ-2018, Kashyap et al. 2020](https://pmc.ncbi.nlm.nih.gov/articles/PMC7298589)). A nurse can't sit and decode a chart for every question.

**The one hospital lip-reading product didn't learn the patient.** SRAVI (UK, English only) read every patient with one generic model.
- It scored 75% in a 14-patient pilot (Musalia et al., *Critical Care* 2023).
- In a 31-patient study its two versions scored **21.8%** and **34.6%**, and a larger trial was judged "not currently feasible" (NHS Health Research Authority summary).
- Its maker, Liopa, went into liquidation in 2024.

**Ankahi never reads a patient cold: it learns each patient first.**

## 2. The users, and why voice wins

**The people** (illustrative, drawn from the situations above):

| Who | Their day | What they need |
|---|---|---|
| **Raju**, 58, after a laryngectomy, speaks Hindi | Awake, frightened, can't call out; his hands are weak and he can't read well | To say "I can't breathe", "water", "pain in my throat", and to be heard as himself |
| **Lakshmi**, ICU nurse, speaks Tamil and English | Gloves on, three patients, a line in one hand; she doesn't speak Hindi | To ask a question from across the room and understand the answer at once, in her language; to know immediately when it's urgent |
| **The family** | Visiting hours; worried | To hear him, in his own voice |

**Why voice wins here**, the "Why voice" panel on the start screen:
1. **The nurse's hands are busy.** Gloves on, a line in one hand: she asks out loud, from anywhere in the room, from her own phone. A tablet of buttons needs her eyes and hands at the bedside.
2. **An answer you hear crosses languages.** Mouthed in Hindi, heard in Tamil, across the room. There's no chart to read and nothing to point at.
3. **It's still his own voice.** It's cloned from 15 seconds recorded before surgery, so the patient is heard as himself, not as a machine.

**The answer ladder.** Ankahi works with whatever voice a patient has left, and always answers out loud:

| The patient can… | Ankahi uses | Where |
|---|---|---|
| speak quietly or whisper | hands-free whisper detection, hold-to-whisper, or **Wispr Flow's whisper mode** typing into the whisper box | `src/lib/vad.ts`, `src/lib/match.ts` |
| move the lips, with no sound | **on-device lip reading** that learns this patient | `src/lib/lipreader.ts` |
| only move the eyes | answers light up one by one; a **half-second blink** picks one (ordinary blinks are ignored) | `src/lib/blink.ts` |
| raise the eyebrows | "I want to say something": opens the answer window and tells the nurse | `src/screens/Patient.tsx` |

## 3. What Ankahi does

One screen faces the bed: a laptop or tablet. The nurse uses her own phone (or a second tab).

```mermaid
flowchart LR
    N["Nurse asks out loud<br/>(her phone or the bedside)"] -->|"speech-to-text (Sarvam)"| Q[Question]
    Q -->|"on-device ranker (Claude optional)"| C[Likely answers]
    subgraph P[The patient answers]
      L[Silent lips] -->|"MediaPipe → our features → our encoder + template matching<br/>against this patient's own examples"| A[Lip scores]
      W["Whisper / Wispr Flow"] -->|"speech-to-text + phrase match"| A2[Answer]
      B["Long blink / eyebrows"] --> A2
    end
    C --> F{"lips × question:<br/>clear and agreeing?"}
    A --> F
    F -->|yes| S["Spoken in the nurse's language,<br/>in the patient's own voice"]
    F -->|no| T["Top three as cards:<br/>blink or tap to confirm"] --> S
    A2 --> S
    S --> R["Nurse's phone<br/>(end-to-end encrypted)"]
```

**Step by step:**
1. **The nurse asks** in any of 11 languages, code-mixed is fine ("Dard kahan ho raha hai?"). She can:
   - hold "Hold to ask out loud" on her phone or on the bedside screen;
   - type, or dictate with Wispr Flow;
   - tap a **quick question** ("How bad is the pain?", "Where does it hurt?", "Who should I call?"…). Quick questions work offline.
2. **The question is shown and said at the bedside in the patient's language,** and the likely answers move to the top. "Where does it hurt?" brings up head, throat and chest; "How bad is the pain?" brings up a little, quite a lot and very bad.
3. **The patient answers** with silent lips, a whisper, a blink or a tap. Ankahi reads the lips only during a **20-second answer window** after a question (or after the patient raises their eyebrows), so chatting near the bed never makes it speak.
4. **If the reading is clear and agrees with the question,** Ankahi says it at once. Otherwise it shows the top three answers as cards; a long blink or a tap picks one, or the patient can mouth it again.
5. **Ankahi speaks the answer** in the nurse's language, in the patient's own voice if one was made: mouthed in Hindi, heard in Tamil.
6. **The nurse's phone gets every answer.** Each answer is marked either "confirmed by the patient" or "read from the lips, not confirmed", with how sure the reading was.
7. **Urgent answers alarm the phone at once,** even before the patient confirms them. They repeat every 15 seconds until someone taps **I'm on it**, and the patient then hears "help is coming".
8. **The nurse replies out loud** ("Hold to reply out loud"), or taps a quick reply ("Coming now", "In 2 minutes", "Calling the doctor", "Got it", "Say it again"). The reply is spoken at the bedside in the patient's language.

**More behaviour, with the exact values from the code:**

| Behaviour | Value | Code |
|---|---|---|
| Lips are read only in the answer window | 20 s after a question or a patient call | `ANSWER_WINDOW_MS`, `Patient.tsx` |
| Patient starts the conversation | eyebrows raised (`browInnerUp` > 0.55) for 1 s while idle | `BROW_UP`, `BROW_HOLD_MS` |
| A blink that selects | eyes closed for ≥ 0.5 s (normal blinks are shorter) | `BLINK.longMs`, `blink.ts` |
| "That was wrong" (undo) | two long blinks within 2 s, within 10 s of an answer; the nurse's phone is told and the next best answers are offered | `UNDO_WINDOW_MS`, `BLINK.doubleWindowMs` |
| Scanning the cards | each card lights for 2 s, for up to 3 rounds | `SCAN_MS`, `SCAN_ROUNDS` |
| Twitches ignored | under 0.2 s of lip movement | `TUNING.minMotionMs`, `lips.ts` |
| Face lost | after 3 s: "Face not visible. Move the screen or add light." | `NO_FACE_MS` |
| Urgent alert unanswered | after 60 s the bedside itself sounds and asks anyone nearby to call a nurse | `ESCALATE_MS` |
| Phone alerts repeat | every 15 s until "I'm on it" | `REPEAT_MS`, `Nurse.tsx` |
| Whisper box (Wispr Flow) | spoken 1.2 s after typing pauses | `WHISPER_PAUSE_MS` |
| The screen stays on | Screen Wake Lock while the bedside is open | `wakelock.ts` |

**The 44 answers**, in six groups (`public/phrases.json`):

| Group | Answers |
|---|---|
| **Urgent** (5, alert at once) | I can't breathe · The pain is very bad · My chest hurts · I am bleeding · Something is wrong with my tube |
| **Needs** (16) | I need water · I am in pain · I need suction · I need the bathroom · Please turn me over · I feel cold · I feel hot · Raise the bed · I want to sleep · I am hungry · I need my medicine · Please turn on the fan · Please clean me · My mouth is dry · I can't swallow my saliva · I need to pass urine |
| **Where it hurts** (8) | In my head · throat · chest · stomach · back · hand · leg · neck |
| **People** (3) | Help! Call the nurse · Call my family · Call the doctor |
| **Feelings** (5) | I am scared · I am okay · Thank you · I feel like vomiting · Will my voice come back? |
| **Answers** (7) | Yes · No · I don't know · Please say that again · Stop, that is enough · A little pain · Quite a lot of pain |

Four calls ("Help! Call the nurse", "Call the doctor", "I need suction", "I can't swallow my saliva") alert the phone one level below urgent. Anything outside the 44 can be whispered or typed (Wispr Flow), and is translated.

## 4. Try it yourself in three minutes

**On the live site, in Chrome:** https://ankahi-voice.vercel.app

1. **Try it with your own face (20 s).**
   - On the start screen, press **Try it with your own face**.
   - Mouth the three answers it shows, silently, twice each ("Paani", "Dard", "Dhanyavaad" when the patient's language is Hindi).
   - The bedside opens, reading **only your lips**: mouth one of the three and Ankahi says it out loud in the nurse's language.
   - **End the try** goes back to the patient's lips. Your takes are kept apart from the patient's, so a visitor never spoils the patient's examples.
2. **Be the nurse.** Open the nurse panel in a second tab, or on your phone: **Pair the nurse's phone** on the bedside screen, then scan the QR code.
   - Hold **Hold to ask out loud** and ask in any language: the bedside shows the question and says it in the patient's language.
   - Answer by tapping a card, or by mouthing it.
3. **Make it urgent.** Tap or mouth "I can't breathe".
   - The phone alarms and vibrates (Android) until you tap **I'm on it**.
   - The bedside then says "help is coming" in the patient's language.
4. **Open the hood.** The **Inside** tab → **Run the live checks**: server and keys, camera and microphone, the lip model, an encrypted relay round trip, a translation, and a spoken round trip. Each check shows its result and timing.

**When something goes wrong, there is a way through:**
- **Three cards instead of speech?** That's the safety design: when Ankahi isn't sure, the patient confirms with a blink or tap.
- **Not reading your lips?** Face the camera with light on your face, 50–70 cm away, and mouth slowly.
- **No speech recognition?** Type the question, or tap a quick question (these work offline).
- **Phone silent?** The nurse tab on the same laptop needs no network at all.

## 5. Architecture

**Three pieces:**
- **The browser does almost everything:**
  - face tracking (MediaPipe, WebAssembly);
  - our lip features, segmenter, encoder and template matching, in plain TypeScript;
  - blink and eyebrow detection, whisper detection, the question ranker and the safety rules;
  - end-to-end encryption, and the offline cache.
- **A small Express API** holds the Sarvam and Claude keys server-side. The same code runs as one Vercel function (`api/index.ts`) or as the Docker server (`server/index.ts`).
- **An ntfy relay** (open source) carries encrypted messages to the nurse's phone. It only ever sees ciphertext.

```mermaid
flowchart TB
    subgraph Browser["Bedside browser (laptop / tablet)"]
      CAM[Camera] --> MP["MediaPipe Face Landmarker<br/>(WASM, on device)"]
      MP --> FEAT["110 features per frame<br/>lipfeat.ts"]
      FEAT --> SEG["Segmenter<br/>lips.ts"]
      SEG --> READ["Encoder + DTW, fused<br/>lipencoder.ts · lipreader.ts"]
      MP --> BLINK["Blinks, eyebrows<br/>blink.ts"]
      MIC[Microphone] --> VAD["Whisper detection<br/>vad.ts"]
      READ --> DECIDE["Lips × question,<br/>safety rules<br/>ranking.ts"]
      DECIDE --> SPEAK["Speak: cache → own voice →<br/>stock voice → browser voice<br/>speech.ts"]
      IDB[("IndexedDB:<br/>examples, audio")] --- READ
      SW["Service worker:<br/>offline app + models"]
    end
    subgraph API["Express API (Vercel bom1 or Docker)"]
      STT["/api/stt"]
      TTS["/api/tts (+ voice check)"]
      VOICE["/api/voice"]
      TR["/api/translate"]
      RANK["/api/rank"]
    end
    subgraph Ext["Third parties"]
      SARVAM["Sarvam AI<br/>saarika · bulbul · mayura · voice cloning"]
      CLAUDE["Claude (optional)"]
      NTFY["ntfy relay<br/>(sees ciphertext only)"]
    end
    VAD --> STT
    SPEAK --> TTS
    STT --> SARVAM
    TTS --> SARVAM
    VOICE --> SARVAM
    TR --> SARVAM
    TR -.-> CLAUDE
    RANK -.-> CLAUDE
    DECIDE <-->|"AES-GCM"| NTFY
    NTFY <-->|"AES-GCM"| PHONE["Nurse's phone<br/>#/nurse"]
```

**What runs where:**

| Runs on the device | Runs on our server | Third-party APIs |
|---|---|---|
| Face tracking, lip features, segmenter, encoder, template matching, fusion, safety rules, blinks, eyebrows, whisper detection, question ranker, phrase matching, encryption, examples and audio cache | Key-holding proxy, origin check, rate limits, the cloned-voice check (transcribe back, compare), the rule that a cloned voice only says the phrase bank | Sarvam (speech-to-text, voices, translation, voice cloning), Claude (optional, off on the live site), ntfy (relay) |

**One silent answer, from camera to the nurse's phone:**

```mermaid
sequenceDiagram
    participant Nurse as Nurse's phone
    participant Relay as ntfy relay
    participant Bed as Bedside browser
    participant API as Ankahi API
    participant Sarvam
    Nurse->>API: hold-to-ask audio (16 kHz WAV)
    API->>Sarvam: speech-to-text (saarika:v2.5)
    Sarvam-->>API: Paani chahiye?
    API-->>Nurse: transcript
    Nurse->>Relay: question (AES-GCM)
    Relay->>Bed: question (AES-GCM)
    Bed->>Bed: rank answers for the question, open the 20 s answer window
    Bed->>Bed: camera → MediaPipe → features → segment → encoder + DTW → × question
    Bed->>Bed: clear and agreeing, so speak (otherwise show three cards)
    Bed->>Bed: play the cached own-voice audio (verified when it was prepared)
    Bed->>Relay: answer, confirmed or not, and confidence (AES-GCM)
    Relay->>Nurse: answer (if urgent, an alarm until someone taps I am on it)
```

**The stack:**
- **Frontend:** React 19, TypeScript and Vite.
- **Backend:** Express 5 on Node 22.
- **Libraries:** MediaPipe Tasks Vision, idb-keyval, qrcode-generator and lucide-react.
- **Training:** PyTorch on a CPU. Browser inference runs with no ML runtime: the encoder is about 200 lines of TypeScript (`src/lib/lipencoder.ts`).

## 6. The lip-reading engine

This is the part no API offers: reading silently mouthed answers, in any language, for one specific person. Everything in this section is our own code, and it runs in the browser.

### 6.1 Features: 110 numbers per video frame

Computed identically in the browser (`src/lib/lipfeat.ts`) and in training (`ml/lipfeat.py`); `npm run check:feat` compares them on a fixture (max difference 2.4 × 10⁻⁷).

- **43 landmarks** from MediaPipe Face Landmarker: 20 on the outer lip, 20 on the inner lip, 3 on the chin.
- **An eye-aligned frame.** The landmarks are re-expressed relative to the eyes:
  - the origin is the midpoint between the outer eye corners (landmarks 33 and 263);
  - the x axis runs along the eye line, and the unit is the distance between the eyes.

  Head roll, position in the frame and distance from the camera drop out. That's 86 coordinates.
- **24 mouth blendshapes** from MediaPipe (`jawOpen` plus 23 `mouth*` shapes).
- **Per segment** (one mouthed answer), the frames are prepared like this:
  1. resampled to 24 frames;
  2. the segment's mean lip shape is subtracted, which removes the speaker's resting mouth shape;
  3. the result is standardised with the training mean and standard deviation;
  4. frame-to-frame differences are appended. The encoder's input is 24 × 220.

### 6.2 The segmenter: finding where a mouthed answer starts and ends

A live camera never says "the phrase starts now". `src/lib/lips.ts` (`Segmenter`) decides from the lip motion itself. The motion is the mean absolute change of the 86 coordinates per frame, the same measure as `ml/lipdata.py`.

| Rule | Value | Why |
|---|---|---|
| "Moving" | motion > 0.0035 | Calibrated on GRID: median motion is 0.0013 in silences and 0.0048 in speech |
| Armed | the face has been still for 0.3 s | After stillness, the next movement can start a segment. Talking that never pauses never arms it |
| Start | 3 moving frames; holds shorter than 0.15 s don't reset the count | People hold a lip shape as they start a word |
| End | 0.55 s of stillness | Long enough to bridge a pause inside a phrase |
| Too short | under 0.2 s of movement, or under 6 frames | 99% of deliberate single words in MIRACL-VC1 move the lips for at least 0.267 s |
| Too long | 4 s | |
| Trim | the movement plus 2 still frames each side | The same as the taught examples (`Record.tsx`) and training (`trim_still`) |

**Replay check.** `ml/replay_segmenter.py` replays held-out CREMA-D takes through a port of this logic and reads the first segment with the fused reader, as the bedside would. Each take is padded with 2 s of stillness before and 3 s after, plus tracker jitter. On 756 takes from 21 unseen actors (angry, disgusted and fearful deliveries):

| Start rule | At 30 fps: segment found / first segment read right | At 15 fps |
|---|---|---|
| **Ankahi's rule (armed + hold-tolerant)** | **98.4% / 85.7%** | **100% / 85.4%** |
| Hold-tolerant only | 84.8% / 73.0% | 85.8% / 73.1% |
| The earlier rule | 72.0% / 62.7% | 68.5% / 58.6% |

That replay is how the start rule was chosen.

### 6.3 The encoder: a lip signature we trained ourselves

`ml/train_encoder.py` (PyTorch) produces the model; `src/lib/lipencoder.ts` runs it in the browser.

- **Architecture:**
  - three 1-D temporal convolutions (220→128, kernel 5; 128→128, kernel 5; 128→128, kernel 3), each with BatchNorm and ReLU, and dropout 0.15 after the first two;
  - mean and max pooling over time (256 numbers);
  - a linear layer to a **128-number signature**, L2-normalised.
- **Size:** **305,152 parameters** (BatchNorm folded into the convolutions at export). That's `public/model/lipenc.bin`, 1.2 MB of float32.
- **Loss:** CosFace, a cosine-margin softmax (s = 20, m = 0.3). Signatures of the same phrase cluster together, whoever says it.
- **Training data:** 41,551 segments in 216 classes, from 90 speakers (details in [§13](#13-data-what-we-trained-on-what-we-tested-on-what-we-fixed)).
  - **GRID:** single words and word pairs, cut with the official word timings.
  - **CREMA-D:** 12 sentences, in several emotions.
- **Optimisation:**
  - 4,000 steps of class-balanced batches (192);
  - AdamW (learning rate 2 × 10⁻³, weight decay 10⁻³), one-cycle schedule;
  - about 15 minutes on a laptop CPU.
- **Augmentation:**
  - random segment boundaries, up to 15% off each end;
  - rotation ±4° and scale ±6%;
  - blendshape gain ×0.85–1.15;
  - Gaussian noise (σ 0.03).
- **The browser equals PyTorch.** `npm run check:enc` runs the TypeScript encoder on a fixture saved at export and compares it with PyTorch: maximum difference **2.9 × 10⁻⁶**.

### 6.4 Template matching (DTW)

Dynamic time warping aligns the new segment frame by frame with each taught example. It uses the same standardised features, a Sakoe–Chiba band of 10 frames, and a length-normalised cost. A phrase's distance is the mean of its **3 closest** examples, and the probabilities are softmax(−(d − min) / (0.1 × median d)). DTW is very precise when the patient repeats an answer the way they taught it.

### 6.5 Fusion, and knowing when it isn't sure

- **Encoder probabilities:**
  - Each answer has a prototype: the mean signature of its examples, with the patient's own examples counting double.
  - Probability = softmax(cosine to each prototype / 0.06).
- **Fused probability:** **0.5 × encoder + 0.5 × DTW** (`src/lib/lipreader.ts`).
  - The two make different mistakes. When one is unsure its probabilities are flat, and the other decides.
  - The 50/50 weight was fixed before this model was tested. On the first model, a sweep of 90 alternatives (weights, temperatures, product instead of average) found none more than half a point better.
- **Equivalence check:** `npm run check:fused` compares the browser's fused probabilities with Python's on real held-out clips. Maximum difference 9.2 × 10⁻⁷; the same first guess on 10/10.
- **"Unsure" threshold.** If the best cosine to any taught answer is **below 0.65**, the segment probably isn't a taught answer. It's then offered as cards, never spoken. The threshold was calibrated on MIRACL-VC1, with taught answers against untaught ones, from the same people:

  | Threshold | Taught answers accepted | Untaught answers rejected |
  |---|---|---|
  | 0.55 | 95.1% | 68.4% |
  | 0.60 | 89.1% | 81.1% |
  | **0.65 (used)** | **81.6%** | **92.7%** |
  | 0.70 | 69.8% | 96.9% |

### 6.6 Learning each patient, and keeping on learning

- **Teach in 60 seconds** (`#/record`):
  - the patient mouths 6 key answers (yes, no, water, pain, call the nurse, I can't breathe), 3 silent takes each;
  - any other answer can be taught too, with 3–5 takes;
  - takes are 2.5 s each, after a countdown;
  - **Test accuracy** then quizzes the patient on 10 random taught answers and shows the top three for each.
- **Learning from every confirmed answer** (new in the finale build):
  1. When a reading is unsure, the bedside shows cards.
  2. The patient picks the right one: a long blink, a tap, or a group under "Something else".
  3. That silent take is saved as one more example of that answer, for that person, on the device. The next reading uses it.

  The rules (`withLearned` in `src/lib/people.ts`):
  - at most **4 learned examples per answer and person**, and the oldest drops out, so one wrong pick soon fades;
  - only a take read within the last minute is ever labelled;
  - taught examples and other people's examples are never touched;
  - learned examples never count as "taught" when choosing whose examples to read with.

  The bedside shows "learned from N confirmed answers". `scripts/e2e-learn.mjs` checks this end to end, locally and on the live site.
- **Whose lips.**
  - One device can hold several people's examples: the patient's, or a visitor's from the 20-second try.
  - Reading one face against another person's examples costs accuracy, so the bedside reads **one person at a time** (`examplesFor`).
  - A guest's examples never stand in for the patient's.
- **Why this approach suits Indian languages.** The encoder learns what lip movement looks like, not English words. The patient's own examples carry the language, so the answers can be in Hindi, Tamil, Bengali or a mix.

### 6.7 Cold start

Before anything has been taught, a small CNN on grey mouth crops can offer hints, never spoken without confirmation, for 12 of its words. It was trained on the Sindhi Lip Reading Dataset (SLRD, CC BY 4.0: 30 speakers, 15 laryngectomy-relevant words).

On 4 unseen speakers it gets 21% first guess and 46% top three (chance: 7% and 20%). On SLRD's one real laryngectomy patient: 3 of 15 first guess, 9 of 15 top three (`ml/metrics.json`). It steps aside as soon as anything is taught.

## 7. Understanding the nurse's question

**The key idea: the nurse's question does half the work.** Lip reading alone is hard, but after "Where does it hurt?" only a few answers make sense.

**The on-device ranker** (`keywordRanking`, `src/lib/ranking.ts`) needs no network. It understands romanised Hindi and Tamil, English, and native script, code-mixed:

| Question type | Example | Effect |
|---|---|---|
| Where / which body part | "Dard kahan hai?", "எங்கே வலி?" | Body answers ×10 |
| Who | "Kisko bulaun?" | People ×10 |
| How do you feel | "Kaisa lag raha hai?" | Feelings ×10 |
| A need | "Kya chahiye?", "Need anything?" | Needs ×10 |
| A named item | "Paani chahiye?", "Doctor ko bulaun?" | That item ×40; **yes and no weigh the same as the item**, so the lips decide, never a leading question |
| Pain level | "Dard kitna hai?" | The three levels get equal weight, so the question never pushes towards "severe" or "mild" |

Questions in the other eight languages are first translated to English (Sarvam). If `ANTHROPIC_API_KEY` is set, Claude can rank free-form questions (3-second timeout, no retries). The key is not set on the live site.

**Fusion with the lips:** final = lips × question, over the answers the lips scored.

**When Ankahi speaks by itself** (`mayAutoSpeak`), only when all of these hold:
1. the lips alone and lips × question agree on the same first answer;
2. that answer is above **0.85** and ahead of the next by **0.2**;
3. the segment is close to a taught answer (cosine ≥ 0.65);
4. the answer is not a bare "yes" or "no" (those are always confirmed).

Otherwise the top three are shown as cards, and the patient confirms.

## 8. Safety by design

Each rule lives in code and has a self-test in `scripts/selftest.ts` (`npm run selftest`).

| # | Rule | How it works | Code |
|---|---|---|---|
| 1 | **The question can never lower an urgent answer** | In fusion, an urgent answer is multiplied by the question's *top* weight, not its own. "An emergency is, by definition, the answer nobody asked for." | `fuse` |
| 2 | **Urgent alerts go out before confirmation** | If an urgent answer is in the lips' top two, or above 25%, it's offered first and the nurse is alerted at once. If the patient then picks something else, the alert is withdrawn on the phone. | `urgentFromLips` |
| 3 | **Nothing is spoken unasked unless lips and question agree and it's clear** | The four conditions in [§7](#7-understanding-the-nurses-question) | `mayAutoSpeak` |
| 4 | **Never a bare "yes" or "no" without confirmation** | They always go to cards | `mayAutoSpeak` |
| 5 | **Alerts repeat until someone answers** | Every 15 s on the phone until "I'm on it"; after 60 s the bedside itself sounds | `Nurse.tsx`, `Patient.tsx` |
| 6 | **Free text about breathing, chest pain, bleeding or help is urgent** | Whispers and typed text are screened in 11 languages ("saans nahi aa rahi", "chest pain", "khoon"…) | `soundsUrgent` |
| 7 | **The patient's own voice never says the wrong words** | Every take is transcribed back and must keep every "not" ([§9](#9-the-patients-own-voice)) | `server/routes/speech.ts` |
| 8 | **The cloned voice can only say Ankahi's own phrases** | The server checks the text against the phrase bank; anything else is said in a stock voice | `CLONE_OK` |
| 9 | **Undo** | Two long blinks within 10 s of an answer: the phone is told "that was wrong" | `Patient.tsx` |
| 10 | **Quiet by default** | Lips are read only in the answer window | `ANSWER_WINDOW_MS` |

## 9. The patient's own voice

Voice and message banking before a laryngectomy is recommended practice (Royal College of Speech and Language Therapists), and patients describe their voice as their identity. On **Setup → The patient's own voice** (`src/components/OwnVoice.tsx`):

1. **The clip.** Record 15 seconds (a paragraph to read is shown, in the patient's language) or upload an old voice note.
2. **Consent.** The patient's own consent (a nod or a long blink is enough), with the nurse as witness; the family decides only if the patient cannot. The server refuses to create a voice without `consent=yes`.
3. **Create the voice.** Sarvam instant voice cloning returns a voice that can speak any of its languages: a Hindi recording answers the Tamil nurse.
4. **Prepare all answers in this voice.** Every answer is rendered in the nurse's language, and every take is **transcribed back** with speech recognition (`verifiedClone`):
   - a take passes only with **at most 15% wrong characters** and **every negation kept** (नहीं, nahi, not, can't, இல்லை… in all 11 languages);
   - "I can't breathe" must never become "I can breathe";
   - a failing take is regenerated, up to 3 times; if none passes, a stock voice says that answer instead;
   - the audio is cached on the device, for instant, offline playback.
5. **Delete this voice** removes it from Sarvam and its answers from the device. If Sarvam can't be reached, the app says so and keeps the voice listed, so nothing is silently left behind.

**Tested with real Sarvam calls** (`scripts/e2e-voice.mjs`), with the strict check: 43 of 44 answers passed in the cloned voice on the first run (the other was said in the stock voice), and 44 of 44 on the second. That's 87 of 88.

**Order of voices for any answer** (`src/lib/speech.ts`):
1. cached audio;
2. the patient's own voice (only for phrase-bank answers, verified);
3. a stock Indian voice (Sarvam `bulbul:v3`, falling back to `bulbul:v4-flash` if that model fails);
4. the browser's own speech synthesis.

The nurse's replies are always said in a stock voice of the other gender, so they never sound like the patient.

## 10. The nurse's phone, and the ward

**Pairing.**
- **Pair the nurse's phone** on the bedside shows a QR code and a link.
- The link carries a random **128-bit room ID** and a **256-bit key**, after the `#`. That part of a URL is never sent to any server.
- The bed's name ("Bed 4 · Raju", set on Setup) travels with the link and with every message.

**Encryption and transport** (`src/lib/channel.ts`):
- Every message is **AES-GCM** encrypted in the browser (Web Crypto, a fresh 96-bit IV per message).
- It goes through an open-source **ntfy** relay under a random topic name. The relay only ever sees ciphertext.
- A hospital can run its own ntfy server (`VITE_ANKAHI_RELAY`).
- Tabs in the same browser use `BroadcastChannel`, with no network at all.

**Reliability.** These rules came from a real failure we found and fixed: a question sent while the bedside was reconnecting used to be lost.
- **Catch-up:** every subscription asks the relay for the last 30 s, and polls once when it opens.
- **Reconnect:** with backoff up to 15 s; the status shows an error after 3 failures in a row.
- **No duplicates:** every message has a unique id, and the last 300 ids seen are kept across reloads (sessionStorage).

**On the phone** (`#/nurse`):
- **Urgent answers and patient calls** vibrate the phone and chime, with the bed's name.
  - Android only: iPhones don't let web pages vibrate.
  - They stay at the top, most serious first, and sound again every 15 s until someone taps **I'm on it**.
- **Latest answer** shows how each answer was given: confirmed by the patient (tap, blinks, whisper), or read from the lips and not confirmed, with the confidence.
- **Hold to ask out loud** and **Hold to reply out loud**: transcribed, translated if needed, and said at the bedside.
- **Quick questions** ("How bad is the pain?", the answer groups) work offline.
- **Quick replies:** "Coming now", "In 2 minutes", "Calling the doctor", "Got it", "Say it again". Each is prepared in all 11 languages.
- **A ward on one phone.**
  - Scan each bed's QR code. Every bed is its own encrypted room with its own key.
  - The phone keeps one connection per bed and shows a bed bar.
  - Questions and replies go to the bed you pick, and the conversation is grouped by bed.

**Tested end to end** (`scripts/e2e-relay.mjs`, 12 steps, three separate browser profiles: two bedsides and one phone, through the public relay). The test covers:
- pairing;
- a question from the phone;
- the answer, in Tamil, on the phone;
- the nurse's reply in Hindi at the bedside;
- a second bed;
- a question to that bed only;
- **a question sent while that bed was reconnecting** (the relay was held back for 4 s);
- an urgent alert, "I'm on it" and "help is coming";
- an acknowledged alert that stays acknowledged after the phone reloads.

**12/12, locally and on the live site.**

## 11. Eleven languages

- **Languages:** English, Hindi, Tamil, Malayalam, Telugu, Kannada, Bengali, Marathi, Gujarati, Punjabi and Odia, for the patient and the nurse, in **any pair**.
- **Where the text comes from:**
  - **Hindi, Tamil and English** are written by us.
  - **The other eight** come from Sarvam translation, made at build time (`scripts/build-i18n.py`), so they ship with the app and work offline.
- **We checked every machine translation** by translating it back to English, then corrected **115 of the 464** by hand. For example:
  - "back" (the body part) had become "behind me";
  - "call the doctor" had become "phone the doctor";
  - the pain levels were blurred together.
- **A self-test checks every patient-facing text is in its own script.** No Latin fallback, and no letters from another Indian script; machine translation did that twice.
- **484 whisper-matching checks** confirm that each of the 44 answers, written in each of the 11 languages, matches back to itself.
- **Not yet done:** native speakers have not yet reviewed the eight machine-translated languages ([§16](#16-limitations-stated-plainly)).

## 12. Offline first, and a fallback for everything

After one visit, the service worker (`public/sw.js`) serves the app, the face model, both lip models and the phrase bank from cache. Lip reading, blinks, eyebrows, the phrase bank, quick questions, cached voices and the same-browser nurse tab all work with **no internet**.

| If this fails | Ankahi does this |
|---|---|
| **No API keys at all** (a fresh clone) | The app starts and works. The browser's voice speaks; questions are typed or tapped; lips, blinks, ranking and safety rules all run on the device |
| **Sarvam speech-to-text** | The nurse types or taps a quick question; the patient's whisper box takes Wispr Flow typing |
| **Sarvam voices** | Cached audio → `bulbul:v4-flash` → the browser's speech synthesis |
| **The cloned voice fails its check** | A stock voice says that answer; never the wrong words in the patient's voice |
| **Translation** | Claude first if configured, then Sarvam; if both fail, a typed reply is shown and said as typed, and a whisper is said as whispered |
| **Claude** (optional) | The on-device ranker; if it can't understand the question, the default order, urgent answers first |
| **The relay** | Catch-up and reconnect; the same-browser nurse tab needs no network; an unanswered urgent alert sounds at the bedside after a minute |
| **The lip reader is unsure** | Three cards for a long blink or a tap |
| **The face is lost** | "Face not visible" after 3 s; blinks and taps still work |
| **The camera or microphone is blocked** | A help screen (`#/permissions`) shows how to allow them; everything else keeps working |
| **The encoder model can't load** | Template matching (DTW) alone |

## 13. Data: what we trained on, what we tested on, what we fixed

**Training data** (full-face video, multi-speaker, licensed):

| Dataset | Licence | People | Used for |
|---|---|---|---|
| **GRID audio-visual corpus** (Cooke et al. 2006) | CC BY 4.0 | 24 speakers: **20 for training, 4 held out** | Single words and word pairs, cut with the official word timings. 200 videos per speaker: the first 100 in each archive plus 100 spread over the other sentence types, so all 51 words appear |
| **CREMA-D** (Cao et al. 2014) | ODbL 1.0 + DbCL 1.0 | 91 actors: **70 for training, 21 held out** | 12 fixed sentences, several emotions |
| **MIRACL-VC1** (Rekik et al. 2014) | Research use | 15 speakers | **Testing only, never trained on.** 10 words and 10 phrases, 10 repetitions each |

**What we fixed in the data:**
- **GRID's speaker mix-up.** In the public Zenodo copy, 13 of the 24 speakers' video archives and word-timing folders carry different speaker numbers:
  - s5/s6, s14/s15, s18/s19 and s22/s23 are swapped;
  - s10–s13 are rotated;
  - the s20 videos match the s21 timings.

  Every GRID speaker has their own random set of 1,000 sentences, so `grid_alignment_owner` (`ml/lipdata.py`) pairs each archive with the timing folder whose sentence ids match. Before this fix, those speakers produced no training segments at all.
- **GRID's alphabetical archives.** The first 100 videos of every archive are all "bin …" sentences, covering 46 of the 51 words. We fetch 100 more, spread over the other sentence types, with HTTP range requests into the remote zip (`ml/fetch_grid_partial.py`).
- **115 of 464 translations** corrected by hand ([§11](#11-eleven-languages)).

**Why there's no Hindi in training.**
- The encoder needs **full-face** video, because its features are aligned to the eyes.
- It also needs a licence that allows a product.

We searched Zenodo, Figshare, Hugging Face, Mendeley Data and the papers (December 2026):

| Dataset | Language | What we found |
|---|---|---|
| LRW, LRS2 (BBC) | English | Non-commercial research only, under an agreement with the BBC |
| LRS3 (TED) | English | Non-commercial (CC BY-NC-ND) |
| vVISWa | Hindi, Marathi, English (10 speakers) | Not publicly downloadable |
| MARC (Zero-AVSR, 2025) | 82 languages, Hindi included | Assembled from LRS3, MuAViC, VoxCeleb2 and AVSpeech, under their licences |
| LipBengal | Bengali (150 speakers) | 62 GB, behind a sign-up |
| ID-LR | Indonesian (230 words) | CC BY 4.0, but the archive is password-protected (we checked) |
| LRRo | Romanian | CC BY 4.0, but only 64 × 64 mouth crops (we downloaded it) |
| SLRD | Sindhi | Mouth crops only; used for the cold-start model |
| Kannada set (Mendeley, 2026), LRW-B (Bangla) | Kannada, Bangla | CC BY 4.0; possible test sets. Downloads need a browser by hand |

**What this means:**
- There's no Hindi lip-reading data we could download and use.
- So the language comes from each patient: three silent takes per answer, plus every answer they confirm.
- A consented silent-lip dataset in Hindi and Tamil, stored as landmark numbers and never video, is our pilot's job.
- To test any new language, `ml/extract_tree.py` extracts features from any speaker/class video collection, and `ml/eval_language.py` scores the encoder on it with the same protocol as training. Checked: it reproduces our MIRACL-VC1 numbers.

## 14. Honest accuracy

**Protocol.** Every number is on **people never used in training** (`ml/encoder_metrics.json`, written by `ml/train_encoder.py`). The encoder, DTW and the fused reader are scored on **identical** query tasks (up to 400 per condition).
- **"Same person enrolled"** is the bedside situation: the patient teaches k takes of each answer, and their other takes are read.
- **CREMA-D and GRID rows test new speakers** saying sentences and words that were also in the training vocabulary, spoken by other people.
- **MIRACL-VC1 tests new speakers and new phrases.** That matches a patient's own answers.

| Test | Examples per answer | **Ankahi (fused)**: first guess / top three | Encoder only | Template matching (DTW) only |
|---|---|---|---|---|
| MIRACL-VC1, **unseen phrases**, same person | 1 | 81% / 94% | 74% / 88% | 73% / 91% |
| MIRACL-VC1, **unseen phrases**, same person | **3** | **91% / 99%** | 88% / 98% | 84% / 96% |
| MIRACL-VC1, **unseen phrases**, same person | 5 | 92% / 99% | 89% / 98% | 90% / 99% |
| MIRACL-VC1, **unseen words**, same person | 3 | 91% / 99% | 90% / 98% | 82% / 95% |
| MIRACL-VC1 phrases, **other people's examples only** | 3 | 51% / 83% | 49% / 77% | 36% / 71% |
| CREMA-D, 12 sentences, 21 unseen actors, same person (different emotions) | 3 | 86% / 95% | 86% / 95% | 28% / 52% |
| GRID, 51 words, 4 unseen speakers, same person | 3 | 68% / 84% | 67% / 84% | 47% / 66% |

**How to read this:**
- **Learning the person matters most.** With the same person's examples, out of 10 answers: 91%. With only other people's: 51%. That's why Ankahi learns each patient, and why SRAVI's one-model-for-all approach struggled.
- **Fusion helps on new phrases.** The fused reader beats both methods alone on MIRACL-VC1. Where DTW is weak (CREMA-D, when the examples were in a different emotion), fusion equals the encoder rather than beating it.
- **More answers is harder.** With 51 GRID words to choose from, it's 68% first guess. The question narrows the choices in practice ([§7](#7-understanding-the-nurses-question)).

**Live, in a real browser** (`npm run e2e`):
- **Setup:** held-out CREMA-D actors' videos play through a fake camera in Microsoft Edge. The app's own code does everything else: MediaPipe, features, segmenter, the fused reader and the fusion with the question.
- **Examples and queries:** each actor's other recordings are the examples; their angry take of each sentence is the query.
- **Result:** **34 of 36** sentences read right first time, and **35 of 36** in the top three (3 actors × 12).
- **Re-checked after the safety and learning changes:** on one actor, 11 of 12 first time and 12 of 12 in the top three.

**For reference, not comparison:** SRAVI reported 75% first guess and 86% top three on 14 ICU tracheostomy patients, then 21.8% and 34.6% in a 31-patient study. Those are real patients; ours are lab video.

## 15. Inside Ankahi: the screen that opens the hood

`#/inside` (`src/screens/Inside.tsx`) is there for mentors and judges. 
![Inside Ankahi after pressing "Run the live checks": all six checks pass, with their timings](docs/img/readme-inside.jpg)

*Above: the local build. The relay round trip took 1.2 s, "Paani chahiye?" was translated into Tamil in 1.8 s, and the spoken round trip came back a 100% match.*

The screen shows:

- **Run the live checks.** Six checks, each with its timing:
  1. the server and which keys are set;
  2. camera and microphone;
  3. the lip model, and whose examples are loaded;
  4. **an encrypted relay round trip**: a random token through a fresh topic and back;
  5. **a translation** ("Paani chahiye?" into the nurse's language);
  6. **a spoken round trip**: our voice says "मुझे पानी चाहिए", the audio is decoded, resampled to 16 kHz and sent to speech recognition, and the transcript is compared with the original.
- **What we built, and what we call.** For each layer: what's ours, the API or library used, and what happens if it fails.
- **How one silent answer is decided:** face → segment → read → fuse → decide → speak → learn.
- **Measured, not claimed:** the evidence numbers above.
- **The data, and why not Hindi (yet).**

## 16. Limitations, stated plainly

- **No clinical study yet.** Every accuracy number is from healthy speakers on video, speaking aloud. Patients mouth silently, and models trained on voiced speech lose accuracy on silent speech (Petridis et al., ICASSP 2018). That's why each patient's own examples are recorded silently.
- **No Hindi training data** ([§13](#13-data-what-we-trained-on-what-we-tested-on-what-we-fixed)). Each patient's examples carry their language. We haven't yet measured accuracy on silent Hindi from many people.
- **Some patients are harder:** weak patients, poor light, oxygen masks and facial swelling. Patients with a tube in the mouth answer with blinks.
- **The live browser test** uses held-out actors, but its 12 sentences also occur in training, spoken by other people. MIRACL-VC1 is the measure for new phrases.
- **Eight languages are machine-translated.** They are back-checked and hand-corrected, but not yet reviewed by native speakers.
- **Alerts reach a phone only while the nurse page is open.** There are no push notifications to a locked phone yet. The public ntfy relay has rate limits, so hospitals should run their own.
- **iPhones can't vibrate from a web page.** Android can.

## 17. Testing and verification

| Check | Command | Result |
|---|---|---|
| Type check, logic self-test, model equivalence | `npm test` | **673/673** self-test checks: 79 named checks of the logic and texts (safety rules, ranking, segmenter, blinks, negation, whisper variants, whose lips, learning from confirmed answers, every text in its own script) plus 484 whisper-matching checks (44 answers × 11 languages). Browser encoder = PyTorch (max difference 2.9 × 10⁻⁶); browser features = Python (2.4 × 10⁻⁷); browser fused reader = Python (9.2 × 10⁻⁷, same first guess 10/10); cold-start model = PyTorch (2.4 × 10⁻⁶) |
| Lip reading, live browser, real faces | `npm run e2e -- <assets>` (assets from `ml/make_e2e.py`) | 34 of 36 held-out sentences right first time, 35 of 36 in the top three |
| Teach screen with a camera | `node scripts/e2e-teach.mjs <video.y4m>` | examples captured, 110 features per frame |
| "Try it with your own face" | `node scripts/e2e-try.mjs <video.y4m> <examples.json>` | the visitor's takes are saved apart from the patient's; the bedside reads only the visitor's lips, then goes back: 6/6 |
| Learning from confirmed answers | `node scripts/e2e-learn.mjs <video.y4m> [url]` | an unsure reading puts up cards; tapping one saves that take as the patient's example; taught examples untouched; still there after a reload: 5/5, locally and on the live site |
| The nurse's voice, both ways | `node scripts/e2e-voice-loop.mjs <spoken .wav>` | a question spoken in Tamil on the phone is shown and said at the bedside in Hindi; a spoken reply is said in Hindi: 3/3, locally and on the live site |
| Encrypted relay, three devices | `node scripts/e2e-relay.mjs [url]` | 12/12, locally and on the live site (including a message sent during a reconnect) |
| Own voice with real Sarvam calls | `node scripts/e2e-voice.mjs <clip.wav>` | 43/44 and 44/44 answers verified word for word in the cloned voice; voice deleted afterwards |
| API protections | `curl` against the server | another site's request → 403; a 70 KB body → 413; speech text over 300 characters → 400; the 61st call in 10 minutes → 429 with `Retry-After` |
| Fresh clone, no `.env`, `docker compose up` | CI (`.github/workflows/ci.yml`) | type check, self-tests, equivalence checks, build, then the Docker image must come up and serve the app with **no keys**. Green on every recent push |

**The end-to-end tests use a real browser.** Microsoft Edge with Chrome's fake media devices plays real face videos (`.y4m`) as the camera and real speech (`.wav`) as the microphone. The app's own code runs unmodified.

## 18. Run it, configure it, deploy it

**One command, no keys:**

```bash
git clone https://github.com/agarwal-tanmay-work/ankahi
cd ankahi
docker compose up --build
```

Open **http://localhost:8080**, allow the camera and microphone, press **Start the bedside screen**, then open the nurse panel in a second tab (or pair a phone from the bedside).
- **Port busy?** `ANKAHI_PORT=8090 docker compose up --build` (PowerShell: `$env:ANKAHI_PORT=8090; docker compose up --build`).
- **No `.env` needed.** Without keys, the browser's own voice speaks and questions are typed or tapped; everything on the device works.

**Development** (Node 22 or later):

```bash
npm install
npm run dev      # API on :8080 + Vite on :5173
npm test         # type check + self-test + model equivalence checks
npm run build    # static app (dist/) + server (dist-server/)
```

**Configuration** (copy `.env.example` to `.env`; every key is optional):

| Variable | Turns on | Without it |
|---|---|---|
| `SARVAM_API_KEY` | Speech-to-text (`saarika:v2.5`), Indian voices (`bulbul:v3`, falling back to `bulbul:v4-flash`), translation (`mayura:v1`), **the patient's own voice** (instant voice cloning) | Type or tap questions; the Wispr Flow whisper box works; the browser voice speaks |
| `ANTHROPIC_API_KEY` | Claude ranks free-form questions and can translate (`ANKAHI_LLM_MODEL`, default `claude-opus-5-5`). Not set on the live site | The on-device ranker; other languages are translated to English first (Sarvam) |
| `SARVAM_STT_MODEL`, `SARVAM_TTS_MODEL`, `SARVAM_MALE_VOICE`, `SARVAM_FEMALE_VOICE`, `SARVAM_TRANSLATE_MODEL` | Override the Sarvam models and voices | The defaults above |
| `ALLOWED_ORIGINS` | Other sites allowed to call the API (comma-separated) | Only the app's own pages can call it |
| `VITE_ANKAHI_RELAY` (build time) | Your own ntfy server for the nurse's phone | The public `ntfy.sh` relay (end-to-end encrypted) |
| `PORT` | The server's port | 8080 |

**Deployment:**
- **Live site:** Vercel (`vercel.json`). The static app, plus one serverless function for `/api/*` in the **Mumbai region (`bom1`)**.
- **Hospitals:** the Docker image (`Dockerfile`, Node 22, runs as a non-root user) can run on a hospital's own server, with its own ntfy relay.

## 19. HTTP API and its protections

| Method | Path | Body | Returns |
|---|---|---|---|
| GET | `/api/health` | none | `{ ok, keys: { sarvam, llm }, llmModel }` |
| POST | `/api/stt` | multipart `audio` (16 kHz WAV) | `{ transcript, language }` |
| POST | `/api/tts` | `{ text, lang, gender, voiceId?, verify? }` | `audio/wav`; header `X-Ankahi-Voice: own` or `stock` (and `X-Ankahi-CER` when verified) |
| POST | `/api/voice` | multipart `audio`, `lang`, `name`, `consent=yes` | `{ voiceId, transcript }` |
| DELETE | `/api/voice/:id` | none | `{ ok }` |
| POST | `/api/rank` | `{ question, history, phrases }` | `{ ranking: [{ id, p }] }` |
| POST | `/api/translate` | `{ text, to }` | `{ text }` (Claude if configured, else Sarvam) |

Without `SARVAM_API_KEY`, the speech and voice routes answer `503 key_not_set`, and the UI says so.

**Protections** (`server/guard.ts`, `server/app.ts`), all checked with `curl`:
- **Same origin only.** Every `POST` and `DELETE` must come from the app's own pages (by `Origin`, or `Sec-Fetch-Site: same-origin`), or from `ALLOWED_ORIGINS`. Requests with no origin are accepted only from the machine itself. Anything else gets **403**.
- **Rate limits per client:**
  - speech-to-text 60 and voices 200 per 10 minutes;
  - ranking 60 and translation 80 per 10 minutes;
  - voice creation 6 and voice deletion 20 per hour.

  On top of that, a ceiling of **2,000 paid calls per hour per server instance**. Over a limit: **429** with `Retry-After`.
- **Size caps:**
  - JSON 64 KB (**413**);
  - speech audio 3 MB, a voice clip 6 MB;
  - text to speak ≤ 300 characters, text to translate ≤ 500 characters;
  - a question to rank ≤ 300 characters and ≤ 80 answers.
- **Errors** never echo upstream details. Upstream calls have timeouts.

## 20. Privacy and security

| Data | Where it goes |
|---|---|
| Camera video, face and lip landmarks | **Nowhere.** Processed in the browser only |
| Taught and learned lip examples | This browser only (IndexedDB), until exported or cleared with **New patient** |
| The nurse's spoken question, a whisper | Sarvam (an Indian company) for speech recognition, through our API in Vercel's Mumbai region; not stored by Ankahi |
| Text to translate or speak | Sarvam; Claude only if `ANTHROPIC_API_KEY` is set (it isn't on the live site) |
| The patient's voice clip | Sarvam, to create the cloned voice, with consent; deleted from Sarvam with **Delete this voice** |
| Messages to the nurse's phone | The ntfy relay, AES-GCM encrypted in the browser; the key exists only in the pairing link and QR code |

- **New patient** clears everything of the previous patient from the device: lip examples, the own voice, cached answers, the bed name and the pairing.
- **The DPDP Act angle.** "Video never leaves the device" is a property of the design, not a setting.
- **Regulation.** We treat Ankahi as a low-risk assistive communication aid that sits beside the nurse call bell and the monitors, and never replaces them.
  - SRAVI, which had a similar purpose, was certified as a Class I medical device (CE marked, 2021).
  - Before any paid use, we will get a regulatory opinion under India's Medical Devices Rules, 2017 and CDSCO's guidance on software.
  - The pilot will run under ethics committee approval, registered with the Clinical Trials Registry of India.

## 21. Market and business model

**The users, sized** (our estimate, from public figures):

| Step | Figure | Source |
|---|---|---|
| ICU beds in India | 30,000–95,000 | [Kapoor et al. 2020](https://www.medrxiv.org/content/10.1101/2020.06.16.20132787v1) (model: 94,961, of which 59,262 private) and a 2021 estimate of about 30,000 |
| ICU admissions a year | ≈ 13.7–43.3 lakh | at 75% occupancy and a 6-day median stay: beds × 0.75 × 365 / 6 |
| On a ventilator | ≈ 3.3–10.4 lakh | 24% ([INDICAPS-II](https://pmc.ncbi.nlm.nih.gov/articles/PMC8645819)) |
| **Alert, but voiceless** | **≈ 1.8–5.6 lakh a year** | 54% can communicate (Happ et al. 2015) |
| Plus: new larynx and hypopharynx cancers | 70,658 a year | [GLOBOCAN 2024](https://gco.iarc.who.int/media/globocan/factsheets/populations/356-india-fact-sheet.pdf) |

**Who pays.** The nursing superintendent or ICU director of a private hospital, buying "a call bell that says why".
- **Price:** per ICU bed per month, on hardware the ward already has. Our working number is ₹1,500, **to be validated in the pilot**.
- **Size at that price:**
  - India's private ICU beds alone (≈ 59,000) come to about ₹107 crore a year;
  - all ≈ 95,000 come to about ₹171 crore a year.
- **Government wards:** free, funded by CSR.

**Budgets that exist today:**
- **India's nurse-call systems:** about **US$53–58 million a year**, forecast to grow **9–15% a year**:
  - MarketsandMarkets: $57.8M in 2024, 9.1% a year to 2029;
  - Mordor Intelligence: $52.9M in 2025, 15% a year to 2030.

  Ankahi replaces "a bell" with "a bell that says why".
- **Communication aids worldwide (AAC):** about **US$2–3 billion in 2024**, depending on what is counted:
  - The Business Research Company: $2.09B, growing 11.7% a year;
  - Verified Market Research: $2.31B;
  - Data Horizzon Research: $3.1B, growing 12.8% a year.

**How we start:**
- **Start where voices are lost on a schedule:** head-and-neck cancer centres. The speech therapist sees the patient before surgery, so the voice is banked and the patient is taught before the operation.
- **Then expand:**
  - one hospital's ICU → the chain;
  - step-down wards, then home use after discharge.

**Adoption is designed in:**
- no new hardware;
- one QR code per bed;
- 60 seconds to teach;
- the nurse's own phone;
- free for government wards.

## 22. Competition, and our edge

| Product | What it does | Gap |
|---|---|---|
| **SRAVI** (Liopa, UK) | Hospital lip reading with one model for all | English; 21.8% and 34.6% in a 31-patient study; maker in liquidation in 2024 |
| **LiRA** (US) | Phone lip reading for voiceless patients | English; in development |
| **EyeControl** | Eye-tracking headset for ventilated ICU patients | Dedicated hardware |
| **Netravaad** (Amrita, Kochi) | Eye signs to speech, with a USB camera | ₹1.65 lakh; eyes only |
| **Voiceitt, Whispp** | Atypical speech, or whisper, to voice | Need some sound |
| **Google Project Relate, Apple Personal Voice** | Recognition of atypical speech; a typed-text voice | Need sound, or typing |
| **Avaz, Jellow** | Tap-based picture boards | Tap only; not the patient's own voice |

**Our edge:**
- **We learn the patient.** The table in [§14](#14-honest-accuracy) shows why: 91% with the person's own examples against 51% without, out of 10.
- **Silent, Indian, on hardware the ward already has.** Silent lips, 11 Indian languages, the patient's own voice, the nurse's own phone.
- **Built into the ward workflow.** The voice is banked before surgery; every bed is paired to the nurses' phones; replies come back by voice.
- **Our moat as we grow:**
  - consented silent lip landmarks in Indian languages, as numbers and never video. We found no such dataset published anywhere ([§13](#13-data-what-we-trained-on-what-we-tested-on-what-we-fixed));
  - safety rules and verification built in, a step ahead on regulation.

## 23. Risks, and how we handle them

| Risk | How we handle it |
|---|---|
| Accuracy on real patients, and in Hindi, is unproven | Ankahi learns each patient in their own language, and from every confirmed answer; the question narrows the choices; "unsure" means a blink to confirm. The pilot measures it |
| A wrong message harms a patient | Urgent never suppressed; no unasked yes or no; alerts repeat until answered; the bedside calls for help after a minute. Each rule is tested ([§8](#8-safety-by-design)) |
| Regulation | A low-risk communication aid beside the call bell; regulatory opinion before paid use; ethics approval and CTRI registration for the pilot |
| Privacy (DPDP Act) | Video never leaves the device; end-to-end encryption; consent for the voice; New patient wipes the device |
| Hospital Wi-Fi and outages | Lip reading, blinks, phrases and cached voices work offline; the same-browser nurse tab; the relay catches up after a drop |
| Vendor cost or outage (Sarvam) | Answers cached after first use; stock and browser voice fallbacks; open Indian speech models as plan B |
| Voice-clone misuse | The patient's own consent; the server speaks only Ankahi's phrases in a cloned voice; delete at any time |
| Busy nurses won't adopt | Their own phone, alerts named by bed, replies by voice; the pilot measures nurse time saved |

## 24. What's next

- **A clinical pilot** in one head-and-neck cancer centre and one ICU:
  - 30 voiceless patients for 4 weeks, against paper boards, with a speech therapist;
  - under ethics committee approval, registered with CTRI;
  - targets: a need understood in **under 10 s**, and **80%** right first time or after one confirmation.
- **Silent Indian lip data from consented volunteers** through the Teach screen, as landmark numbers only, never video.
- **Push alerts to a locked phone;** a 0–10 pain scale and picture cards.
- **A muscle-sensor necklace** (open-source BioAmp) for patients under an oxygen mask.

## 25. Project layout

```
src/
  screens/
    Setup.tsx          start screen: try it, languages, bed name, own voice, system check, New patient
    Patient.tsx        the bedside screen (and #/stage for a projector): answer window, lips, blinks,
                       whisper, fusion, safety rules, speaking, learning from confirmed answers
    Nurse.tsx          the nurse's phone: hold to ask / reply out loud, quick questions, alerts, ward
    Record.tsx         Teach: try with your own face, teach in 60 s, whose lips, test, export/import
    Inside.tsx         Inside Ankahi: built vs called vs fallback, live checks, evidence, data
    PermissionHelp.tsx how to allow the camera and microphone
  lib/
    lipfeat.ts         110 features per frame (identical to ml/lipfeat.py)
    lips.ts            segmenter and DTW
    lipencoder.ts      the lip encoder in plain TypeScript + few-shot prototypes
    lipreader.ts       encoder + DTW fused; the "unsure" threshold
    lipword.ts         cold-start word model (SLRD)
    people.ts          whose lips; learning from confirmed answers
    ranking.ts         question → likely answers; lips × question; when to speak; urgent tripwire
    match.ts           whisper/typed text → phrase; urgent words in 11 languages
    blink.ts           long blink, double blink
    vad.ts             hands-free whisper detection (adaptive noise floor)
    speech.ts          cached audio → own voice → stock voice → browser voice
    channel.ts         BroadcastChannel + AES-GCM relay (ntfy), rooms, catch-up, de-duplication
    face.ts, useFace.ts  MediaPipe Face Landmarker; lip contour and mouth crop
    i18n.ts            patient-facing words in 11 languages (generated)
    store.ts           IndexedDB: examples and audio, on the device only
  components/          OwnVoice (cloning UI), PairNurse (QR), Weave (conversation), Brand
server/
  app.ts, index.ts     Express API (also api/index.ts on Vercel)
  guard.ts             same-origin check and rate limits
  routes/speech.ts     speech-to-text, voices (+ fallback), voice cloning, the cloned-voice check
  routes/llm.ts        ranking (Claude, optional), translation (Claude → Sarvam)
  phrase-texts.ts      the only texts a cloned voice may say (generated)
ml/                    data fetching, feature extraction, encoder training and evaluation (see ml/README.md)
scripts/               self-test, model/feature equivalence checks, end-to-end browser tests, deck builder
public/
  model/               lipenc.* (our encoder), lipword.* (cold-start model)
  phrases.json         44 answers × 11 languages
  sw.js                offline cache
docs/                  finale playbook, team checklist, decks
```

## 26. Built by voice with Wispr Flow

We dictated our prompts and notes for this project with Wispr Flow, and Flow is part of the product's answer ladder:
- patients who can whisper use **Flow's whisper mode** to type into Ankahi's whisper box, which speaks it once they pause;
- nurses dictate questions and replies with Flow;
- for patients with no sound at all, Ankahi reads the lips.

**Speak: Wispr Flow. Whisper: Wispr Flow. No sound: Ankahi.**

## 27. Credits, licences and references

**Data:**
- **GRID audio-visual corpus:** Cooke, Barker, Cunningham, Shao (2006), CC BY 4.0, doi:10.5281/zenodo.3625687.
- **CREMA-D:** Cao, Cooper, Keutmann, Gur, Nenkova, Verma (2014), ODbL 1.0 + DbCL 1.0.
- **MIRACL-VC1:** Rekik, Ben-Hamadou, Mahdi (2014), research use, evaluation only.
- **SLRD, Sindhi Lip Reading Dataset:** Ishaque, Baloch, Memon (Mehran University), CC BY 4.0. Used for the cold-start model.

**Software and services:**
- Google MediaPipe (Apache 2.0);
- ntfy (open source);
- Sarvam AI (speech, voices, translation, voice cloning);
- Anthropic Claude (optional ranking and translation);
- React, Vite, Express;
- Mukta fonts (SIL OFL).

**References:**
- GLOBOCAN 2024, India fact sheet, IARC Global Cancer Observatory.
- Kapoor G. et al. (2020), *State-wise estimates of current hospital beds, ICU beds and ventilators in India*, medRxiv.
- INDICAPS-II (2021), the second Indian intensive care case-mix and practice patterns study.
- Happ M.B. et al. (2015), mechanically ventilated ICU patients who meet communication criteria, *Heart & Lung*.
- Kashyap R. et al. (2020), Critical care practice in India: the ININ-2018 survey, *World Journal of Critical Care Medicine*.
- Musalia M. et al. (2023), SRAVI lip reading in ICU tracheostomy patients, *Critical Care*; NHS Health Research Authority summary of the 31-patient study.
- Petridis S. et al. (2018), *Visual-only recognition of normal, whispered and silent speech*, ICASSP.
- Brambilla et al. (2025), *Nursing in Critical Care*.
- Market estimates: MarketsandMarkets and Mordor Intelligence (India nurse-call systems); The Business Research Company, Verified Market Research and Data Horizzon Research (AAC devices).

Team **HeisenHertz** · Scaler × Wispr Flow "India Runs on Voice", 2026.
