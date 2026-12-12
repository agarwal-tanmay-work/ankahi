# Ankahi · Finale playbook (13 Dec, Scaler campus, Bengaluru)

Shortlisted teams "build and demo in person, in front of Wispr leadership, AI founders and investors". Judges see many teams, briefly, often first at your table. We win on three things:
1. a live, two-language voice loop the room can see and hear;
2. proof that it is real and safe (numbers stated honestly, real clinicians' words, a working product);
3. a clear reason it matters in India, and who pays.

**Team roles**
- **Presenter (Tanmay):** speaks the pitch and drives the laptop.
- **Patient:** sits facing the laptop camera and mouths silently. The same person every rehearsal: Ankahi learns this face.
- **Nurse:** holds the Android phone, stands "at the nurse station" across the stage, asks in Tamil.

**Before Saturday, non-negotiable** (details in [`TEAM-CHECKLIST.md`](TEAM-CHECKLIST.md)):
- Five calls with real clinicians or carers: two quotes you may use (name, role, hospital) and one "we'd be open to a pilot".
- A silent-Hindi number: 8–10 friends × 6 phrases × 5 silent takes, then `npm run evaluate`. Report it as it comes out.
- A 45-second backup video of the full loop, recorded on the demo devices.

---

## 1. The pitch (2:40, demo in the middle)

**0:00 Opener (Patient, in his real voice):** "I'm ___. For the next two minutes, my voice box is gone." Then he goes silent.

**0:10 Hook (Presenter):** "India has a billion voices. Lakhs of them make no sound. Imagine Raju. Surgeons removed his voice box; he will never speak in his own voice again. His nurse speaks Tamil. He speaks Hindi. Today he points at a chart, and the nurse guesses."

**0:30 The problem, one line each:**
- About 70,000 Indians a year get cancer of the larynx or hypopharynx (GLOBOCAN 2024). Many lose their voice for weeks; many for good.
- Every day, thousands of ICU patients are awake but voiceless after a tracheostomy.
- Nearly half of India's registered nurses come from four southern states, so patient and nurse often share no language.
- The UK's lip-reading product read every patient with one generic model, struggled on real patients, and its maker closed in 2024.

**0:45 LIVE DEMO, about 90 seconds:** section 2.

**2:15 Why it works, and how we know (25 s):** "Ankahi never reads cold: it learns each patient from three silent examples, the nurse's question narrows the answer, and when it isn't sure the patient confirms with a blink. On people it never trained on, it picks the right phrase out of ten 91% of the time, in the lab; real patients are what our pilot measures. An urgent answer can never be pushed down by the question, and alerts repeat until a nurse responds. Video never leaves the device."

**2:30 Business and ask (10 s):** "Private hospitals pay per ICU bed per month; government wards free through CSR. We start where voices are lost: head-and-neck cancer centres, where the speech therapist records the patient's voice before surgery. Our ask: introductions to one head-and-neck surgeon and one ICU director in Bengaluru for a January pilot."

**2:40 Close:** "Speak: Wispr Flow. Whisper: Wispr Flow. No sound at all: Ankahi."
- Optional tribute line (checked against Wikipedia, "Wispr"): "Wispr began by building a wearable to type silently; Flow grew out of its software and gave everyone who can speak a faster voice. Ankahi is for the people who can't make a sound." Say it as a tribute, never as "we did what you couldn't", and don't add details beyond this.

**The 60-second table version** (for judges walking past):
1. Patient, real voice: "My voice box is gone." Silent.
2. Nurse asks in Tamil → the laptop says it in Hindi.
3. He mouths "Paani" → Tamil, in his own voice, with English subtitles.
4. 20 seconds: three examples per answer, the question narrows it, a blink confirms, on the device.
5. He mouths "Saans nahi" → the phone alarms → "I'm on it" → the laptop tells him help is coming.
6. "Speak: Flow. Whisper: Flow. No sound: Ankahi."

**Rules for the presenter:**
- Never claim more than the numbers. Say "in the lab" and "out of ten".
- If a judge asks something we haven't done, say "not yet, here's the plan".
- Never say "nobody else does this"; say what is different.

---

## 2. Live demo runbook

### At the venue (about 20 minutes before)
1. **One origin, one profile:** use https://ankahi-voice.vercel.app in the same Chrome profile you rehearsed with. Teach, create the voice, prepare the answers and pair the phone **on this exact address**. Never switch to localhost on the day: taught examples, the voice and the pairing are saved per address.
2. **Your own network:** put the laptop and the phone on your phone hotspot from the start. 500 teams share the venue Wi-Fi.
3. **Light:** clip a small LED light near the laptop camera, facing the patient. Teach under it.
4. **Setup:** patient language Hindi, nurse Tamil, bed name "Bed 4 · Raju".
5. **Teach** (Patient, 2 minutes): Teach → "Teach in 60 seconds" (yes, no, water, pain, call the nurse, can't breathe), then "Thank you" × 3. Mouth slowly, the same way each time. Run "Test accuracy"; re-record any miss twice.
6. **Own voice:** record the Patient reading the paragraph, tick consent, "Create the voice", then "Prepare all answers" (3–5 minutes; every answer is checked).
7. **Nurse phone:** Android, Chrome. Pair from the bedside QR code. Ringer and volume at maximum, auto-lock off, tap the nurse page once (this turns on sound).
8. **Stage view** on the projector, speaker at about 70%.
9. One full rehearsal on stage. If anything freezes, reload: examples, voice and pairing are saved.

### On stage (about 90 seconds)
| # | Who | What happens | Say |
|---|---|---|---|
| 1 | Nurse (phone, across the stage) | Holds "Hold to ask out loud": "உங்களுக்கு என்ன வேண்டும்?" The laptop shows and says **"आपको क्या चाहिए?"** | "She asks in Tamil. He hears it in Hindi." |
| 2 | Patient | Mouths **"Paani"** silently, slowly | "He mouths the answer. No sound." |
| 3 | Laptop | Lip contour; "How Ankahi decided"; it says **"எனக்கு தண்ணீர் வேண்டும்"** in his own voice, English subtitle on screen | "Silent Hindi in, Tamil out, in his own voice." |
| 4 | Patient | Raises his eyebrows, then mouths **"Saans nahi"** | "He can start the conversation himself. And if it's urgent…" |
| 5 | Nurse | The phone alarms (it repeats until answered). She holds it up and walks to the bed, taps **"I'm on it"**: the laptop says **"मदद अभी आ रही है"** | "…the nurse is called, and he hears help is coming, in his language." |
| 6 | Nurse | Dictates a reply with **Wispr Flow** into "Anything else to tell the patient": "Doctor do minute mein aa rahe hain" → the laptop says it in Hindi | "She replies by voice with Wispr Flow." |
| 7 | Patient | Mouths **"Dhanyavaad"** → "நன்றி" in his voice | (pause; let it land) |

### If something goes wrong (it is designed for this)
- **Three cards appear instead of speech:** that's the safety design. Say "when it isn't sure, he confirms", then blink or tap.
- **No reaction to the mouthing:** press "Patient wants to say something" and mouth again, slower.
- **Speech recognition fails in the noise:** the nurse taps a quick question instead ("Do you need something?").
- **The phone is silent:** open the Nurse tab on the laptop (same browser, always works) and carry on.
- **Two failures in a row:** play the backup video and say what it is.

---

## 3. Questions judges will ask, with straight answers

**How accurate is it?**
- In the lab, on people it never trained on (MIRACL-VC1), with 3 examples per phrase: the right phrase **out of 10** first time **91%**, in the top three 99%.
- More choices is harder: on 51 GRID words it is 68%. That is why the nurse's question narrows the list first, and a blink confirms when it is unsure.
- These are healthy speakers on video, speaking aloud. Real patients are what the pilot measures.
- Our silent-Hindi number from friends: ___ (fill in from `npm run evaluate`, whatever it is).

**Is this tested on real patients?**
- Not yet. The one laryngectomy video set we found shows only the mouth, and our reader needs the full face. Measuring real patients is the pilot's job, with a speech therapist, under ethics approval.

**Is it safe? What if it says the wrong thing?**
- An urgent answer the lips point to can never be pushed down by the nurse's question, and the nurse is alerted even before the patient confirms.
- It speaks without asking only when the lips and the question agree and it is clear; never a bare "yes" or "no".
- "Help! Call the nurse" and suction alert the nurse; urgent alerts repeat until someone taps "I'm on it", and sound at the bedside if nobody answers within a minute.
- The patient can undo with two long blinks; the nurse sees "read from lips, not confirmed" with the confidence.

**What about patients with a breathing tube in the mouth?**
- Lip reading is for patients with a tracheostomy and after laryngectomy, whose lips move freely. With a tube in the mouth, the same screen and nurse phone work by blinks.

**Silent mouthing is different from normal speech.**
- True: models trained on voiced speech get worse on silent speech (Petridis et al., ICASSP 2018). That's why each patient's examples are recorded silently, the way they will use it.

**Privacy?**
- Video never leaves the device. Alerts to the nurse's phone are end-to-end encrypted; the key lives only in the pairing QR code.
- The nurse's spoken question and any whisper go to Sarvam (Indian) for speech recognition and translation; the API runs in Vercel's Mumbai region.
- The patient's voice is created only with the patient's own consent and can be deleted; "New patient" clears the device.
- If we ever pool data, it is lip-landmark numbers only, never video, with consent and ethics approval.

**Is it a medical device?**
- We treat it as a low-risk assistive communication aid. SRAVI, with a similar purpose, was certified as a Class I medical device (CE marked, 2021). We will get a regulatory opinion under India's Medical Devices Rules and CDSCO's software guidance before any paid use, and run the pilot under ethics approval with CTRI registration. It never replaces monitors or the call bell.

**Who pays, and how much?**
- The buyer is the nursing superintendent or ICU director of a private hospital: "a call bell that says why".
- Price per ICU bed per month, ₹___ (we are testing the number on our calls). Government wards free through CSR. It runs on an existing phone or tablet; lip reading costs nothing to run.

**Does it scale beyond one bed?**
- One nurse's phone pairs with every bed on a ward, each bed its own encrypted room. Lip reading runs on the bedside device, so beds don't need servers. The relay is open source and can run inside the hospital.

**Which languages?**
- 11, in any patient–nurse pair. Hindi, Tamil and English phrases are ours; the other eight are machine-translated, every one back-checked, 100-plus corrected by hand. Native speakers review them next. Lip reading itself learns whatever this patient mouths.

**Who else does this?**
- SRAVI (UK): one generic model for everyone; 75% in a 14-patient pilot, 22–35% in a later 31-patient study; its maker went into liquidation in 2024.
- EyeControl (Israel): an eye-tracking headset for ventilated ICU patients.
- Netravaad (Amrita, Kochi): eye gestures to speech.
- LiRA (US): a lip-reading startup for voiceless patients.
- Voiceitt (English, needs sound), Whispp (needs a whisper), Avaz and Jellow (tap boards).
- Ankahi's difference: a phone or laptop, 11 Indian languages, lips plus whisper plus eyes, the nurse's own language, the patient's own voice.

**Why Wispr Flow?**
- Flow is how we built Ankahi, by voice, and it is in the loop: patients who can whisper use Flow's whisper mode, and nurses dictate replies with it. Ankahi covers the people Flow can't hear at all.

**What's next?**
- The pilot (one head-and-neck cancer centre, one ICU), silent Indian lip data with consent, a 0–10 pain scale and pictures on the cards, and push alerts to a locked phone.

---

## 4. The night before
- Charge everything; pack chargers, the HDMI/USB-C adapter, a small speaker and the LED light.
- Open the live link once on the laptop and the phone while online.
- Rehearse the 2:40 pitch twice with a timer, and the 60-second version three times.
- Sleep.
