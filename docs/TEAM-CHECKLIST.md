# HeisenHertz · Finale checklist (13 Dec, Scaler campus, Bengaluru)

The full pitch, demo runbook and judge Q&A are in [`FINALE.md`](FINALE.md). This is the to-do list, in order.

## 1. Get the latest version (everyone, 5 minutes)
- Live: https://ankahi-voice.vercel.app (use Chrome).
- Or locally: `git pull`, then `docker compose up --build` and open http://localhost:8080 (or `$env:ANKAHI_PORT=8090; docker compose up --build` on Tanmay's laptop).

## 2. Try it with your own face (Patient teammate, 10 minutes, the most important step)
1. **Setup:** Hindi → Tamil. Check that the camera says "Face found" and that "Lip reading engine" shows **Ready**.
2. **Teach:** type your name → **Teach in 60 seconds**. Mouth silently, slowly, the same way each time, and keep still for a moment before and after.
3. **Test accuracy:** note the result (for example "first guess 9/10"). If a phrase misses, record it 2 more times with **Record** in the table.
4. **Patient** screen → **Patient wants to say something** → mouth "Paani". It should say the Tamil sentence.

**If accuracy is poor:** add light in front of the face, sit 50–70 cm away, mouth bigger and slower, and record 2 more takes of the confused phrases.

## 3. The patient's own voice (Patient teammate, 5 minutes)
**Setup → The patient's own voice:**
1. **Record 15 seconds:** read the paragraph aloud.
2. **Consent:** tick the box.
3. **Create the voice.**
4. **Prepare all answers in this voice:** about 3–5 minutes; every answer is checked automatically.
5. **Check:** the patient screen now answers in your own voice.

## 4. The nurse's phone (Nurse teammate, 5 minutes)
1. On the patient screen, **Pair the nurse's phone** → scan the QR code with your phone camera → the nurse panel opens and says "Paired".
2. Turn the ringer and vibration on. **Hold to ask out loud** on the phone: the question appears on the laptop.
3. Mouth "Saans" on the laptop: the phone buzzes with the urgent alert.
4. Tap **I'm on it** on the phone: the laptop shows and says "मदद अभी आ रही है" (help is coming). Try the other quick replies too.
5. Test on a **phone hotspot** too; venue Wi-Fi sometimes blocks things.
6. Before pairing, give the laptop a bed name on Setup (for example "Bed 4 · Raju"); it appears on the phone's alerts. To show the ward, pair a second laptop or tab profile as "Bed 7".

## 5. Rehearse (everyone, twice a day)
- Follow `FINALE.md`: a 3-minute pitch with the live demo in the middle. Time it.
- Practise the failure moves: three cards appear → blink or tap; the phone is silent → Nurse tab on the laptop.
- Read the judge Q&A aloud and answer each question in two sentences.

## 6. Real voices from the field (optional, very valuable)
- If anyone knows a nurse, ENT doctor, speech therapist or someone who has cared for a laryngectomy or ICU patient, call them today. Show the live link and ask:
  - how do voiceless patients communicate on your ward;
  - what goes wrong;
  - would you use this?
- With their permission, quote them in the pitch: "Sister X, ICU nurse at Y: …". **Only real quotes.**

## 7. Hindi lip data (optional, if time)
1. Ask 5–10 friends to Teach (**Record all phrases × 5**, about 15 minutes each, silent).
2. Each person presses **Export my examples**.
3. Put the files in `data/raw/` and run `npm run merge-examples`, then `npm run evaluate`.
4. The numbers it prints are real Hindi results: "after practice" and "new patient". Add them to the pitch.

## Packing list
- Laptop and charger.
- Phone and charger.
- HDMI / USB-C adapter.
- Small speaker.
- A printed copy of FINALE.md.
- Open the live link once on the laptop beforehand so it is cached for offline use.
