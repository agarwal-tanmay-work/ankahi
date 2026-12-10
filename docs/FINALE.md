# Ankahi · Finale playbook (13 Dec, Scaler campus, Bengaluru)

Shortlisted teams "build and demo in person, in front of Wispr leadership, AI founders and investors". Judges see many teams, briefly. We win on three things:
1. a live demo that works and moves people;
2. proof that it is real (tested numbers, a working product they can try);
3. a clear reason it matters in India.

**Team roles**
- **Tanmay** (presenter): speaks the whole pitch and drives the laptop.
- **Patient**: the teammate who sits facing the camera and mouths silently. The same person both rehearsal days, because Ankahi learns this face.
- **Nurse**: holds the paired phone and asks the questions out loud.

---

## 1. The pitch (3 minutes; demo in the middle)

**0:00 Hook.**
> "Raju had throat cancer. Surgeons removed his voice box. He's awake and thinking clearly, and he will never make a sound again. Today his nurse, who speaks Tamil, holds up a chart, and Raju, who speaks Hindi, points. Pain goes unreported."

**0:20 The problem, in numbers.**
- About **70,000** people in India get cancer of the larynx or hypopharynx every year (35,169 + 35,489, GLOBOCAN 2024, IARC).
- An estimated **2–5 lakh ICU patients a year** are awake on a breathing tube and cannot speak.
- Their nurse often speaks another language: four southern states account for about 46% of India's nurses.
- The only hospital lip-reading product, SRAVI (UK, English only), closed when its maker Liopa went into liquidation in 2024.

**0:45 What Ankahi is.** "Ankahi gives these patients a voice: in their own voice, in the nurse's language."

**0:55 LIVE DEMO (about 90 seconds)**: see section 2.

**2:25 Why it works, and how we know.**
- "Lip reading alone is hard. We do two things nobody else does:
  - the nurse's question narrows the possible answers;
  - two lip readers, fused: an encoder pre-trained on 90 speakers, plus template matching against the patient's own examples. It learns each patient in a minute."
- "On people and phrases it had never seen, with three examples per phrase, it picks the right phrase **91%** of the time first try and **99%** in the top three. Either reader on its own: 88% and 84%."
- "Everything that touches the face runs on the phone or laptop, offline. Alerts to the nurse's phone are end-to-end encrypted."

**2:45 Business and ask.**
- "Free for government hospitals. Private hospitals pay per bed. Next: a pilot with one head-and-neck cancer ward and one ICU."
- "We're looking for hospital and speech-therapy partners."

**2:55 Close.** "Speak: Wispr Flow. Whisper: Wispr Flow. No sound at all: Ankahi."

Rules for the presenter:
- Never claim more than the numbers.
- If a judge asks something we haven't done, say "not yet, here's the plan".

---

## 2. Live demo runbook

### Before you walk on (prep time at the venue, about 20 minutes)
1. Open the app in Chrome on the laptop.
   - **Venue Wi-Fi:** https://ankahi-voice.vercel.app
   - **No internet:** run it locally with `docker compose up` and open http://localhost:8080. The voice and the phone are disabled; everything else works.
2. **Setup:** patient language Hindi, nurse Tamil. Check that the camera says "Face found" and that the lip reading engine shows "Ready".
3. **Teach** (Patient teammate, about 2 minutes):
   - Type the name.
   - Press **Teach in 60 seconds**. That covers yes, no, water, pain, call the nurse and can't breathe, 3 takes each.
   - Then use **Record** in the phrase table for any other demo phrase (for example "I need the bathroom") × 3.
   - Run **Test accuracy** once. If anything misses, record that phrase 2 more times.
4. **Own voice:**
   - On the Setup screen, record the Patient teammate reading the 15-second paragraph aloud, or upload a voice note.
   - Tick consent → **Create the voice** → **Prepare all answers in this voice**. This takes about 3–5 minutes.
5. **Nurse's phone:**
   - On the patient screen, press **Pair the nurse's phone** and scan the QR code with the Nurse's phone.
   - The phone's nurse panel should say "Paired with the bedside screen".
   - Turn the phone's ringer and vibration on.
6. **Stage view:** open the **Stage** tab and put it on the projector. Speakers on, volume about 70%.
7. Run one complete practice turn: ask, mouth, hear the answer.

### On stage (about 90 seconds)
| Step | Who | What happens | Say |
|---|---|---|---|
| 1 | Nurse (phone) | Holds **Hold to ask out loud**: "Aapko kya chahiye?" | "The nurse just asks, out loud, from her phone." |
| 2 | Patient | Mouths **"Paani"** silently, slowly | "He mouths the answer. No sound." |
| 3 | App | Lip contour lights up; "How Ankahi decided" bars; Ankahi says **"எனக்கு தண்ணீர் வேண்டும்"** in the patient's own voice | "Ankahi read his lips on the laptop and answered in Tamil, the nurse's language, in his own voice." |
| 4 | Patient | Raises eyebrows for a second, then mouths **"Saans"** | "He can also start the conversation himself. And if it's urgent…" |
| 5 | Nurse (phone) | The phone buzzes with a red "I can't breathe" alert, with the bed's name | "…the nurse's phone buzzes, end-to-end encrypted." |
| 5b | Nurse (phone) | Taps **I'm on it**; the laptop shows and says **"मदद अभी आ रही है"** (Help is coming now) | "And the loop closes: the patient hears, in Hindi, that help is coming." |
| 6 | Presenter | Clicks **Let the patient choose by blinking**; the Patient holds a long blink on a card | "And if even the lips can't move, he answers with a blink." |

### If something goes wrong (stay calm, it's designed for this)
- **Ankahi shows three cards instead of speaking:** that's the design. Say "when it isn't sure, it asks the patient to confirm with a blink", then blink or tap, or mouth it again slowly: Ankahi keeps reading the lips while the cards are up.
- **It doesn't react to the mouthing:** the answer window may have closed. Press **Patient wants to say something**, then mouth again more slowly.
- **The phone doesn't buzz:** the relay may be blocked by venue Wi-Fi. Open the **Nurse** tab on the laptop instead (same-device mode always works) and use a phone hotspot next time.
- **No internet at all:** lip reading, blinks, phrases and the browser voice still work offline; just skip the own-voice line.
- **Camera trouble:** switch to the Wispr Flow whisper box: "patients who can whisper use Wispr Flow."

---

## 3. Questions judges will ask, with straight answers

**How accurate is it?**
- On a public benchmark of people and phrases our model never saw (MIRACL-VC1), with 3 examples per phrase: **91%** first guess, **99%** in the top three.
- The two readers on their own: the encoder 88%, template matching (Ankahi's previous method) 84%. Fusing them is the gain: they make different mistakes.
- On sentences seen in training but spoken by 21 new actors, in a different emotion from the examples (CREMA-D): 86% first guess.
- The UK's SRAVI reported 75% / 86% with 14 ICU patients (Critical Care 2023).
- And Ankahi never has to be right alone: the nurse's question narrows the options, and unsure answers are confirmed with a blink.

**What did you train on?**
- 41,551 labelled clips of full-face video from 90 speakers in two licensed datasets: GRID (CC BY 4.0) and CREMA-D (ODbL). MIRACL-VC1 is used only for testing.
- The public GRID copy has 13 speakers whose videos and word timings carry different speaker numbers; we found it and pair them by sentence id.

**Is this tested on real patients?**
- Not yet. Our tests use public datasets of real people, run through the real app in a browser, plus a laryngectomy patient's clips from the SLRD dataset.
- A clinical pilot with a speech therapist is the next step.
- We say this openly; we make no clinical claims.

**Silent mouthing is different from normal speech.**
- True, and research shows models trained on voiced speech get worse on silent speech (AV Digits, ICASSP 2018).
- That's why each patient's own examples are recorded silently, the same way they will use it.

**Privacy?**
- Video never leaves the device: face tracking and lip reading run in the browser.
- Alerts to the nurse's phone are AES-GCM encrypted with a key that lives only in the pairing QR code. The relay sees scrambled bytes.
- The patient's voice is created only with ticked consent and can be deleted from the Setup screen.

**What does it cost a hospital?**
- It runs on an existing phone or laptop in Chrome.
- Lip reading is free and offline.
- Cloud voice costs Sarvam's rate, about ₹2–3 per 1,000 characters, and phrases are cached after the first use.
- Compare an electrolarynx (₹10–50k) or an eye-gaze device (₹6–12 lakh).

**Does it scale beyond one bed?**
- Yes: one nurse's phone pairs with every bed on the ward by scanning each bed's QR code. Each bed is its own end-to-end encrypted room; alerts name the bed, and the nurse picks which bed to ask or answer.
- Nothing runs on a GPU server: lip reading is on the bedside device, so a hospital adds beds without adding servers. The relay is open source and can run inside the hospital.

**Which languages?**
- 11, in any patient–nurse pair: Hindi, Bengali, Marathi, Gujarati, Punjabi, Odia, Tamil, Telugu, Kannada, Malayalam and English.
- Hindi, Tamil and English phrases are ours; the other eight are Sarvam translations, each checked by translating back to English. We want native speakers to review them next.
- Lip reading itself is language-free: it learns whatever this patient mouths.

**Who else does this?**
- SRAVI/Liopa was English-only and has closed.
- Voiceitt does atypical speech recognition, in English.
- Whispp converts whispers to voice and is pivoting to phone makers.
- Indian AAC apps such as Avaz and Jellow are tap-only.
- Nobody combines silent lip reading, Indian languages, the nurse's language and the patient's own voice.

**Why Wispr Flow?**
- Flow is how we built it, by voice. It's also the first rung of the ladder: patients who can whisper use Flow's whisper mode.
- Ankahi covers the people Flow can't hear at all.

**What's next?**
- Consented Hindi and Tamil lip data from volunteers (the Teach screen already collects it).
- A pilot.
- A jaw-and-throat muscle-sensor necklace (open-source BioAmp sensors) for patients on oxygen masks.
- More languages through Sarvam.

**Is it a medical device?**
- It's a communication aid that sits next to the nurse call bell, never replacing it.
- Urgent phrases alert the nurse even before they are confirmed.

---

## 4. The night before
- Charge the laptop and phone; pack the charger, an HDMI/USB-C adapter and a small speaker.
- Download the Ankahi page once on the laptop while online, so it works offline.
- Rehearse the 3-minute pitch twice with a timer, demo included.
- Sleep.
