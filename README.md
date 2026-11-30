# Ankahi · अनकही (the unsaid)

**Mouth the words. Ankahi says them out loud, in your language.**

**Try it live:** https://ankahi-eight.vercel.app (Chrome, allow camera and microphone; open the nurse panel in a second tab).

Ankahi gives a spoken voice back to hospital patients who cannot make a normal sound: people after a laryngectomy (throat cancer), ICU patients with a tracheostomy, and people left with only a weak whisper after surgery or stroke. Their lips and eyes still move. Ankahi listens to the nurse's question, reads the patient's silent lip movements (or whisper, or blinks) and answers aloud in the nurse's language.

Built for the Scaler × Wispr Flow hackathon "India Runs on Voice", theme **Healthcare access**.

## Run it (one command)

```bash
docker compose up --build
```

Open **http://localhost:8080** in Chrome and allow the camera and microphone. No API keys are needed to start.

Port 8080 already in use? Run `ANKAHI_PORT=8090 docker compose up --build` and open http://localhost:8090.

## How it works

1. **The nurse asks out loud**, in Hindi, Tamil, English or a mix (hold-to-ask button, or type or dictate on the nurse panel).
   Ankahi stays quiet until a question is asked. The question opens a 20-second "Watching the lips" window (or press **Patient wants to say something**). Outside that window lip movement is ignored, so it never talks by itself while people chat near the bed.
2. **Ankahi narrows the likely answers** from the question. Claude ranks the phrase list; with no key or no internet, a built-in keyword ranker still understands common Hindi, English and Tamil questions ("Dard kahan hai?" offers body parts, "Thanni venuma?" offers yes/no).
3. **The patient answers however they can**, and Ankahi picks the mode automatically:
   - **Whisper (voice):** hands-free listening detects even a quiet whisper (voice activity detection with an adaptive noise floor), or the patient holds "hold to whisper", or whispers with Wispr Flow into the whisper box. Ankahi transcribes it (Sarvam), matches it to the phrase bank when it means the same thing, and speaks it. Any sentence works.
   - **Silent lips (for patients with no voice at all):** two lip readers run in the browser and are combined:
     - a **word model** (a small neural network trained on 30 speakers of the SLRD laryngectomy lip-reading dataset) reads a grey mouth crop and knows 12 high-need words with no practice: water, help/nurse, doctor, medicine, breath, hot, cold, sleep, fan, clean, stop, family;
     - the patient's **own taught examples** (MediaPipe Face Landmarker mouth movements matched with dynamic time warping) cover any phrase after a one-minute Teach.
   - **Eyes only:** if the lips stay still, options light up one by one and a long blink (0.5 s or more) picks one.
4. **Final score = lip match × how well it answers the question.** Confident answers are spoken immediately. Otherwise the top three are shown for a blink to confirm.
5. **Ankahi speaks the answer in the nurse's language.** Urgent phrases ("I can't breathe") flash a red alert on the nurse panel.

Two long blinks right after an answer mean "that was wrong", and Ankahi offers the next three options.

## Design

Khadi & indigo: undyed-cotton ground, indigo shell, turmeric for focus, madder only for urgent, self-hosted Mukta type (Latin, Devanagari, Tamil). The conversation is drawn as woven threads: indigo for the nurse, turmeric for the patient. A night mode dims the screen for a dark ward. See `DESIGN.md`.

## Screens

| Route | What it is |
|---|---|
| `#/setup` | Languages, voice, camera check, service status, Start button (unlocks browser audio) |
| `#/patient` | The bedside screen: status line, three answer cards, whisper box, hold-to-ask |
| `#/nurse` | Second tab: conversation log, urgent alerts, type or dictate a question, quick categories |
| `#/record` | Teach Ankahi: record silent-mouthing examples, "Teach in 60 seconds", export/import JSON |

The patient screen and nurse panel sync through `BroadcastChannel` (two tabs of the same browser, no server needed).

## API keys (all optional)

Copy `.env.example` to `.env`:

| Variable | Turns on | Without it |
|---|---|---|
| `SARVAM_API_KEY` | Indian-language speech-to-text for the nurse, natural Indian voices | "key not set": type the question; the browser's built-in voice speaks |
| `ANTHROPIC_API_KEY` | Claude ranks likely answers and translates whispers | "key not set": default ranking (urgent and needs first); whispers spoken as typed |

With only a Sarvam key, whispers that are not in the phrase bank are translated by Sarvam (mayura:v1).

**Self-test:** `npx tsx scripts/selftest.ts` checks whisper and Wispr text → phrase matching (all 34 phrases × 3 languages, plus negations such as "paani nahi chahiye"), question → likely answers (romanised and native script), blink timing, and the lip segmenter and matcher.

**What works with no keys and no internet:** lip reading, blink selection, the phrase bank in Hindi, English and Tamil, cached voice audio, and the browser voice. After one visit, a service worker keeps the app working offline. Video never leaves the device.

## Lip model and accuracy

The built-in word model is trained on **SLRD, the Sindhi Lip Reading Dataset**, by Muhammad Ishaque, Zartasha Baloch and Madeha Memon (Mehran University; CC BY 4.0; https://www.kaggle.com/dsv/20234204). It was made for laryngectomy patients, and its words (paani, dawa, madad, doctor, garam…) are everyday Hindustani words that look the same on the lips in Hindi. How we trained it, and the word-to-phrase map: `ml/README.md`.

**Honest accuracy** (speaker-independent; full numbers in `ml/metrics.json`). Choosing one of 15 words from the lips alone, with no question context and no practice:

| Tested on | First guess right | Right word in the top three |
|---|---|---|
| 4 speakers the model never saw (597 clips) | 21% | 46% |
| A real laryngectomy patient, never trained on (15 clips) | 3 of 15 | 9 of 15 |
| Random guessing | 7% | 20% |

That's about three times better than chance from the lips alone, and not yet good enough to speak without checking. So Ankahi does three things:
- it multiplies the lip scores by what answers the nurse's question;
- it shows the top three for the patient to confirm with a blink;
- it lets each patient teach their own phrases.

More Hindi and Tamil training data is the next step.

### Adding your own lip data

1. Volunteers open **Teach**, enter their name, click **Record all phrases × 5** (silent mouthing), then **Export JSON**.
2. Put the exported files in `data/raw/` and run `npm run merge-examples`. This builds `public/starter-examples.json`, which ships with the app so it works for a new patient from the first minute.
3. Run `npm run evaluate` for honest accuracy numbers: **new patient** (only other people's examples) and **after practice** (the person's own examples).
4. In the app, **Teach → Test accuracy** runs a live 10-phrase test on whoever is in front of the camera.

## Develop

```bash
npm install
npm run dev        # Express on :8080 + Vite on :5173 (open http://localhost:5173)
npm run typecheck
npm run build && npm start
```

## Project layout

```
server/            Express: /api/health, /api/stt, /api/tts (Sarvam), /api/rank, /api/translate (Claude)
src/lib/lips.ts    mouth features, segmenter, DTW classifier
src/lib/blink.ts   deliberate-blink detection
src/lib/ranking.ts default ranking, fusion, confidence rule
src/lib/speech.ts  cached audio -> Sarvam voice -> browser voice
src/screens/       Setup, Patient, Nurse, Record
public/phrases.json         34 phrases in Hindi, English, Tamil (short mouth cues)
public/model/               lip word model weights (trained by ml/train.py)
ml/                         dataset preparation and training scripts for the lip model
public/starter-examples.json starter lip examples (collect from volunteers with the Teach screen, then export)
public/mediapipe/           face model (committed) + WASM runtime (copied at build)
```

## Built with Wispr Flow

We built Ankahi by voice: prompts to our coding tools, commit messages and this README were dictated with Wispr Flow. Inside the app, Flow is the whisper input: a patient who can still whisper uses Flow's whisper mode to type into Ankahi, and Ankahi speaks it out loud. Nurses can also dictate questions into the nurse panel with Flow.
