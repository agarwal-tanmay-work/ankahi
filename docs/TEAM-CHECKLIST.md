# HeisenHertz · Round 2 checklist (submit by 29 Nov, deadline 30 Nov 11:59 pm IST)

## 1. Keys (each person keeps them in their own `.env`, never in GitHub, never in chat)
- [ ] **Sarvam AI key** → `SARVAM_API_KEY` (dashboard.sarvam.ai). Turns on: nurse speech, patient whisper, Indian voices. Needed for the video.
- [ ] **Anthropic key** (optional) → `ANTHROPIC_API_KEY` (console.anthropic.com). Turns on smart ranking for any question. Without it, the offline keyword ranking still handles common questions.
- [ ] Check the Sarvam model names in `.env.example` (`saarika:v2.5`, `bulbul:v2`) against Sarvam's current docs; change them in `.env` if Sarvam renamed them.

## 2. Real-device test (laptop with webcam + mic, Chrome)
- [ ] `docker compose up --build` → http://localhost:8080 (port busy? `ANKAHI_PORT=8090 docker compose up --build`).
- [ ] Setup: camera check says "Face found".
- [ ] Nurse: hold to ask → question appears, cards change.
- [ ] Whisper: hold to whisper and hands-free listening both transcribe a whisper.
- [ ] Wispr Flow: whisper into the whisper box → Ankahi speaks it.
- [ ] Lips: after Teach, mouthing a taught phrase is recognised (or offered in the top three).
- [ ] Blinks: a half-second blink selects the lit card; a normal blink does not.
- [ ] Nurse panel (second tab): answers and urgent alert + sound arrive.
- [ ] Tuning if needed: lip movement threshold `TUNING.motionStart` in `src/lib/lips.ts`; whisper sensitivity `VAD.floorMultiplier` / `minThreshold` in `src/lib/vad.ts`; blink length `BLINK.longMs` in `src/lib/blink.ts`.

## 3. Lip data (the only training data Ankahi has)
- [ ] 10–15 volunteers, about 15 minutes each, with consent ("your mouth-movement numbers, no video, are used to train Ankahi").
- [ ] Each: Teach → type name → "Record all phrases × 5" → silent mouthing, no sound → Export my examples.
- [ ] Vary: glasses, beards, lighting, laptop and phone cameras, leaning back like a patient in bed.
- [ ] Put all exported files in `data/raw/` → `npm run merge-examples` → `npm run evaluate` → paste the numbers into the deck (slide 6) and the video.
- [ ] Rebuild (`docker compose up --build`) so the starter examples ship inside the app.

## 4. GitHub (public)
- [ ] Create a public repo (e.g. `ankahi`), push the `ankahi` folder. Check `.env` is NOT in it.
- [ ] Someone outside the team: download the repo as ZIP → `docker compose up --build` → main screen opens. This is the pass/fail gate.

## 5. Video
- [ ] Follow `docs/video-script.md`, under 3:00, upload to YouTube as **unlisted**.

## 6. Deck
- [ ] Fill the accuracy TODO in `docs/deck.html` (slide 6). Repo link on slide 11 is filled in.
- [ ] Re-export the PDF (open `docs/deck.html` in Chrome → Print → Save as PDF, background graphics on) or ask Claude to regenerate `docs/Ankahi-pitch-deck.pdf`. Max 30 pages, 10 MB.

## 7. Optional live link (small bonus)
- [ ] Deploy the Docker image to an HTTPS host (Render or Railway). The camera only works on HTTPS. Must stay up until 2 Dec and show the same app as the repo.

## 8. Submit (lead: Tanmay)
- [ ] Dashboard → Round 2 → An extension of my Round 1 idea → name "Ankahi" → theme Healthcare access → state → GitHub link → YouTube link → deck PDF → live link (optional) → tick all four boxes → Submit.
- [ ] Watch for the email within a minute: if a check fails, the submission returns to draft; fix and resubmit.

## Saved for the finale (13 Dec)
Muscle-sensor necklace (Upside Down Labs BioAmp), the patient's own voice from old voice notes, a trained model on a bigger dataset, more languages, Android app, real-patient test with a speech therapist.
