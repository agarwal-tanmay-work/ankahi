# HeisenHertz · Finale checklist (13 Dec, Scaler campus, Bengaluru)

The pitch, demo runbook and judge Q&A are in [`FINALE.md`](FINALE.md). This is the to-do list, in order. Items marked **must** are what an independent review said would most likely cost us first place if skipped.

**Sunday:** check-in 8:15–8:30 AM, Registration Area, Main Entry Gate 6 (team check-in code: in the welcome email). Each of us brings the event ticket, laptop and charger, government photo ID (digital is fine), headphones with a mic. Round 1 is scored by mentors (build depth 50%, live reliability 20%, voice-first 15%, user fit 15%); the top 15 go to the jury (problem and market, competitive edge, technical depth, risks: 25% each).

## 1. Get the latest version (everyone, 5 minutes)
- Live: https://ankahi-voice.vercel.app (Chrome on the laptop, Chrome on an **Android** phone).
- Or locally: `git pull`, then `docker compose up --build` and open http://localhost:8080 (or `$env:ANKAHI_PORT=8090; docker compose up --build` on Tanmay's laptop).
- On the day, use **only the live address** in the same Chrome profile. Examples, the voice and the pairing are saved per address; switching addresses loses them.

## 2. Real voices from the field (everyone, today) · **must**
Judges will ask "who did you talk to?". An honest "five clinicians, and here's what they said" beats any number.
- Call five people: an ICU or ward nurse, an ENT or head-and-neck surgeon, a speech therapist, or someone who cared for a voiceless patient. Show the live link and ask:
  - how voiceless patients tell you what they need on your ward;
  - what goes wrong, and how often;
  - would you try this on your ward, and who would decide to buy it?
- Write down exact words. With their permission, put **two** quotes in the deck (name, role, hospital). **Only real quotes, never paraphrased into something they didn't say.**
- Ask each one: "Would your hospital be open to a small pilot in January?" One yes goes on the last slide.
- Also ask what a hospital would pay per ICU bed per month; put the honest range in the Q&A answer.

## 3. Silent Hindi accuracy from friends (2 hours in total) · **must**
Today every accuracy number is from English datasets of people speaking aloud. One real silent-Hindi number fixes the biggest hole.
1. 8–10 friends, each on the live site (Setup: Hindi): Teach → type their initials → **Teach in 60 seconds** (6 answers × 3 takes), then press **Record** twice more on each of those 6 rows, so each answer has 5 takes. Silent, slow, the same way each time. About 10 minutes each.
2. Each presses **Export my examples** and sends you the file.
3. Put the files in `data/raw/`, run `npm run merge-examples`, then `npm run evaluate`.
4. Put the "new person" number in FINALE.md §3 and on the evidence slide **as it comes out**, even if it's lower than 91%. A real number beats a pretty one.
5. **No friends available?** The three of us can do the minimum version at the venue during the sprint (15 minutes): each records the same 6 answers × 5 takes in Hindi, silently, then steps 2–4. Judges will ask "what about Hindi?": we found no Hindi lip-reading data we could use (FINALE.md §4), so this number is ours alone.

## 4. Try it with your own face (everyone, 10 minutes)
0. **Everyone, once:** on the start screen press **Try it with your own face (20 s)** and mouth "Paani", "Dard", "Dhanyavaad" twice each; then mouth one on the bedside screen. This is exactly what a mentor will do. Then **End the try**.
1. **Setup:** Hindi → Tamil. Open **System check**: the camera says "Face found" and Lip reading is Ready. Then the **Inside** tab → **Run the live checks**: all six should be green.
2. **Teach** (Patient teammate): type your name in "Whose lips" (the bedside reads only that person's lips) → **Teach in 60 seconds** (yes, no, water, pain, call the nurse, can't breathe). Mouth silently, slowly, the same way each time; keep still a moment before and after.
3. **Test accuracy:** note the result. If a phrase misses, record it 2 more times with **Record** in its row. Also record "Thank you" × 3 for the demo's last line.
4. **Patient** screen → **Patient wants to say something** → mouth "Paani". It should say the Tamil sentence.
5. **It keeps learning:** whenever three cards come up and you pick the right one (blink or tap), that take becomes one more example. Under the camera it says "learned from N confirmed answers". Point this out to mentors.

**If accuracy is poor:** add light in front of the face (the LED light), sit 50–70 cm away, mouth bigger and slower, and record 2 more takes of the confused phrases.

## 5. The patient's own voice (Patient teammate, 5 minutes)
**Setup → The patient's own voice:**
1. **Record 15 seconds:** read the paragraph aloud.
2. **Consent:** tick the box (in a hospital the patient agrees, with the nurse as witness).
3. **Create the voice.**
4. **Prepare all answers in this voice:** about 3–5 minutes; every answer is checked by speech recognition and any answer that doesn't come out right is said in the stock voice instead.
5. **Check:** the patient screen now answers in your own voice.

## 6. The nurse's phone (Nurse teammate, 10 minutes)
1. **Android phone, Chrome.** Settings: auto-lock/screen timeout **off** (or 10 minutes), ringer and media volume **max**, Do Not Disturb **off**.
2. Setup on the laptop: bed name "Bed 4 · Raju".
3. Patient screen → **Pair the nurse's phone** → scan the QR code → the nurse panel says "Paired". Tap **Tap here to turn on alert sounds**.
4. **Hold to ask out loud** in Tamil: the laptop shows and says it in Hindi.
5. Mouth "Saans nahi" on the laptop: the phone alarms and vibrates, and keeps alarming every 15 seconds until you tap **I'm on it**. The laptop then says "मदद अभी आ रही है" (help is coming).
6. Hold **Hold to reply out loud** and say a reply in any language: it is said on the laptop in Hindi. Or type or dictate one (Wispr Flow) into "Anything else to tell the patient".
7. Do all of this on **your own phone hotspot**, laptop and phone both. Never rely on venue Wi-Fi.
8. Optional ward demo: pair a second laptop (or a second Chrome profile) as "Bed 7".

## 7. The 45-second backup video · **must**
- Record the full loop on the demo devices (screen recording plus a phone filming the patient and the nurse phone): question in Tamil → said in Hindi → silent "Paani" → Tamil in his voice → "Saans nahi" → phone alarm → "I'm on it" → "help is coming".
- Keep it on the laptop desktop and on a USB stick. If two things fail in a row on stage, play it and say what it is.

## 8. The deck: things only the team can fill in
- **Team strip** on the last slide: each member's name, one line on their role, photo optional. Right now only Tanmay's name is in the deck; the other two are left as `___` and must be filled in or the strip removed.
- **Quotes** from step 2 (or delete the quote box).
- **Silent-Hindi number** from step 3.
- **Price per bed** range from the calls (or keep "to be validated").
- Then rebuild: `python scripts/build-finale-deck.py`, open `docs/deck-finale.html` in Chrome, print to PDF.

## 9. Rehearse (everyone, twice a day)
- The 2:40 pitch with the demo in the middle, with a timer. Then the 60-second table version three times.
- Practise the failure moves: three cards appear → blink or tap; the phone is silent → Nurse tab on the laptop; two failures → backup video.
- Read the judge Q&A aloud; answer each question in two sentences. Never claim more than the numbers.
- Know these three cold (FINALE.md §4): **Did you train a model, on what data?** **Why not train your own speech, voice and face models?** **Your data is English: what about Hindi?**

## 10. Before you trust the translations
- Hindi, Tamil and English are written by us. The other 8 languages are machine-translated, back-checked and hand-corrected, but no native speaker has reviewed them yet. If you know a native speaker of any of them, send them the phrase list (`public/phrases.json`) and fix what they flag in `scripts/build-i18n.py` (OVERRIDES), then `python scripts/build-i18n.py`.

## Packing list
- Laptop and charger; Android phone and charger; a power bank.
- HDMI / USB-C adapter; small speaker; a small clip-on LED light.
- The backup video on the desktop and on a USB stick.
- A printed copy of FINALE.md.
- Open the live link once on the laptop and phone beforehand.
