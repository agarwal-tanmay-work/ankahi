# Ankahi · Finale playbook (Sunday 13 Dec, Scaler campus, Electronic City)

## 0. The day, and how we are scored

**Logistics:** check-in 8:15–8:30 AM at the Registration Area, Main Entry Gate 6 (vehicles: Gate 7). The team check-in code is in the "Welcome to the finale" email. Bring the event ticket (RSVP email), laptop and charger, government photo ID (a digital copy is fine), and headphones with a mic. Day runs 7:30 AM to 8:00 PM. In person only; teams are locked.

**Schedule:** opening keynote (final deliverables are announced here) → **5-hour build sprint** (mentors give feedback) → **Evaluation round 1** (every team, by mentors) → **Evaluation round 2** (top 15, by the jury) → awards.

| Round 1 · mentors · decides the top 15 | Weight | Where Ankahi earns it |
|---|---|---|
| **Build depth**: "the logic, data and fallbacks you built beyond the APIs" | **50%** | Inside Ankahi screen: our lip encoder and fusion, the question ranker, safety rules, voice verification, encrypted ward relay, translation QA, and a fallback for every API, with live checks |
| **Live reliability**: "mentors use it themselves, off-script" | 20% | Hand them the nurse phone; "Try it with your own face" (20 s); every failure has a graceful path |
| **Voice-first flow**: "how much of the core task runs on voice" | 15% | Nurse asks out loud and replies out loud; the patient answers with silent speech or a whisper; the answer is spoken |
| **User fit for voice**: "a clear user, a real pain point, why voice wins" | 15% | Voiceless patients and their nurses; hands busy, languages differ, his own voice |

| Round 2 · jury · 25% each | Slides |
|---|---|
| Problem and market opportunity | 2, 3 |
| Competitive edge and adoption potential (competition, why voice wins, moat) | 4, 8, 10 |
| Technical depth and relevance ("does the product deliver?") | 5, 6, 7 |
| Risks and challenges | 9 |

**The jury** is investors and operators: Nexus Ventures, PeakXV, Together Fund, Cars24, The Product Folks, Microsoft, Scaler. Speak their language: who pays, how big, why us, what could go wrong.

**Special awards** (over and above the top 15): Best UX, Moonshot, Best Use of Voice. Our lines:
- *Best use of voice:* "Voice at its most useful is giving one back: in his own voice, in the nurse's language."
- *Moonshot:* "Silent speech for every Indian language, learned per person, on a phone."
- *Best UX:* "It works for a patient who can only blink, and a nurse with gloves on."

**Team roles:** Presenter (Tanmay) speaks and drives the laptop. Patient sits facing the camera and mouths silently (the same person all day; Ankahi learns this face). Nurse holds the Android phone. If the nurse doesn't speak Tamil, set the nurse language to theirs: the story is the same ("she speaks X, he speaks Hindi").

---

## 1. Round 1: the mentor walkthrough (about 4 minutes, mentors drive)

Mentors score build depth at 50% and "use it themselves, off-script" at 20%. So: hand over the controls early, then open the hood.

1. **(20 s) Who and why voice.** "Patients after throat cancer surgery or with a tracheostomy are awake but can't make a sound, and in India their nurse often speaks another language. Voice wins here because the nurse's hands are busy, a spoken answer crosses languages, and it can still be the patient's own voice."
2. **(60 s) Hand the mentor the nurse phone.** "Ask him anything, in any language." The Patient mouths the answer; the laptop says it in the mentor's language. Then the Patient mouths "Saans nahi": the phone in the mentor's hand alarms until they tap "I'm on it", and the laptop says help is coming. Ask the mentor to **hold "Reply out loud"** and say something: it is spoken at the bedside in Hindi.
3. **(45 s) "Now you: try it with your own face."** Start screen → **Try it with your own face (20 s)**. They mouth "Paani", "Dard", "Dhanyavaad" twice each; the bedside then reads only their lips. Then they mouth one, silently: Ankahi says it in Tamil. ("End the try" goes back to our patient's lips.)
4. **(90 s) Open the hood: Inside tab → Run the live checks** (about 10 s: server, camera, lip model, encrypted relay round trip, translation, a spoken round trip). Then walk the table: what we built vs the API we call vs the fallback.
   - Our encoder, trained by us on 41,551 segments from 90 speakers; fused with template matching; checked equal to PyTorch in the browser.
   - It keeps learning: when the patient picks the right card, that silent take becomes one more example of the answer ("learned from N confirmed answers" under the camera).
   - The nurse's question changes the lip probabilities, but can never lower an urgent answer. Show the **Stage** view's "How Ankahi decided".
   - Every voice answer is transcribed back before it is played; the relay catches up after a drop; alerts repeat until acknowledged.
   - Data: we found and fixed a speaker mix-up in the public GRID copy (13 of 24 speakers), and corrected 115 of 464 machine translations by hand.
5. **(15 s) Close:** "Everything that decides what the patient meant runs on this laptop; every API has a fallback. The code and every test are on GitHub."

**If they go off-script:** let them. Typed questions, quick questions, whispers, taps and blinks all work for any face. If the lips aren't taught for someone, the bedside says so and offers the 20-second try.

---

## 2. Round 2: the jury pitch (3:00, demo in the middle)

**0:00 Opener (Patient, real voice):** "I'm ___. For the next three minutes, my voice box is gone." Then silence.

**0:10 Problem (25%):** "India has a billion voices. Lakhs of them make no sound. Imagine Raju: surgeons removed his voice box. His nurse speaks Tamil; he speaks Hindi. Today he points at a chart and she guesses. About 70,000 Indians a year get throat cancer, and we estimate 2 to 6 lakh ICU patients a year are awake but voiceless on a breathing tube."

**0:30 Market:** "Hospitals already pay for call bells: that's a ₹450-crore-plus market in India, growing 9 to 15% a year. Ankahi is a call bell that says why. At ₹1,500 per ICU bed per month, India's ICU beds alone are up to ₹170 crore a year, and communication aids are a $2–3 billion market worldwide."

**0:45 LIVE DEMO (75 s):** section 3.

**2:00 Technical depth (20 s):** "Built, not wrapped: our own lip encoder, trained on 41,551 clips, runs in the browser and learns each patient from three silent examples. The nurse's question narrows the answer; when it isn't sure, he confirms with a blink. In the lab, on people it never saw: the right phrase out of ten, 91% of the time."

**2:20 Competitive edge (20 s):** "The UK's SRAVI read everyone with one generic model: 22–35% on real patients, and its maker folded. Others need sound or special hardware. Our moat: silent lip data in Indian languages that nobody has, a place in the ward workflow, and safety built in. Adoption: no new hardware, one QR code per bed, 60 seconds to teach."

**2:40 Risks (15 s):** "Real-patient accuracy is unproven, so our January pilot measures it, with a speech therapist, under ethics approval. A wrong message can't suppress an urgent one, and alerts repeat until a nurse answers. Video never leaves the device."

**2:55 Ask and close:** "Introduce us to one head-and-neck surgeon and one ICU director in Bengaluru. Speak: Wispr Flow. Whisper: Wispr Flow. No sound at all: Ankahi."

**The 60-second version** (anyone walking past): he says "My voice box is gone" → the nurse asks in Tamil, he hears Hindi → he mouths "Paani", it is said in Tamil in his own voice → "Saans nahi" → the phone alarms → "I'm on it" → "help is coming" → "Speak: Flow. Whisper: Flow. No sound: Ankahi."

**Rules:** never claim more than the numbers ("in the lab", "out of ten", "our estimate", "to be validated"). If asked about something we haven't done: "not yet, here's the plan". Never say "nobody else does this"; say what is different.

---

## 3. Live demo runbook

### At the table (first 30 minutes of the sprint)
1. **One address, one profile:** https://ankahi-voice.vercel.app in the Chrome profile you rehearsed with. Examples, the voice and the pairing are saved per address: never switch to localhost on the day.
2. **Own network:** laptop and phone on your phone hotspot. Venue Wi-Fi is shared by every team.
3. **Inside → Run the live checks.** All six green before anything else. A slow relay means: move to the hotspot.
4. **Light:** a small LED light near the camera, facing the Patient.
5. **Setup:** patient Hindi, nurse Tamil, bed "Bed 4 · Raju". On Teach, set "Whose lips" to the Patient's name.
6. **Teach** (Patient): "Teach in 60 seconds", then "Thank you" × 3. "Test accuracy"; re-record any miss twice.
7. **Own voice:** record the paragraph, consent, "Create the voice", "Prepare all answers" (3–5 minutes, every answer checked).
8. **Nurse phone:** Android, Chrome; pair from the bedside QR code; auto-lock off, volume up; tap "Tap here to turn on alert sounds".
9. **Stage view** on the projector. Rehearse once. If anything freezes, reload: everything is saved.

### On stage (about 75 seconds)
| # | Who | What happens | Say |
|---|---|---|---|
| 1 | Nurse (phone, across the stage) | Holds "Hold to ask out loud": "உங்களுக்கு என்ன வேண்டும்?" The laptop shows and says **"आपको क्या चाहिए?"** | "She asks in Tamil. He hears it in Hindi." |
| 2 | Patient | Mouths **"Paani"**, silently, slowly | "He mouths the answer. No sound." |
| 3 | Laptop | "How Ankahi decided"; it says **"எனக்கு தண்ணீர் வேண்டும்"** in his own voice, English subtitle on screen | "Silent Hindi in, Tamil out, in his own voice." |
| 4 | Patient | Raises his eyebrows, then mouths **"Saans nahi"** | "He can start the conversation himself. And if it's urgent…" |
| 5 | Nurse | The phone alarms until answered; she taps **"I'm on it"**: the laptop says **"मदद अभी आ रही है"** | "…the nurse is called, and he hears help is coming." |
| 6 | Nurse | Holds **"Hold to reply out loud"**: "Doctor two minutes-la varuvaanga" → said at the bedside in Hindi | "She answers by voice, too." |
| 7 | Patient | Mouths **"Dhanyavaad"** → "நன்றி" in his voice | (pause; let it land) |

### If something goes wrong (it is designed for this)
- **Three cards instead of speech:** the safety design. "When it isn't sure, he confirms", then blink or tap.
- **No reaction:** "Patient wants to say something", mouth again, slower.
- **Speech recognition fails in the noise:** a quick question instead ("Do you need something?").
- **Phone silent:** the Nurse tab on the laptop (same browser, no network needed).
- **Two failures in a row:** the backup video.

---

## 4. Questions, with straight answers

**How accurate is it?** In the lab, on people it never trained on (MIRACL-VC1), 3 examples per phrase: the right phrase out of 10 first time 91%, top three 99%. Out of 51 GRID words: 68%. Healthy speakers on video, speaking aloud. Our silent-Hindi number from friends: ___ (from `npm run evaluate`, whatever it is). Real patients: the pilot.

**Did you train a model? On what data?** Yes. Our lip-signature encoder is trained by us in PyTorch on 41,551 clips of full-face video from 90 people:
- **GRID** (CC BY 4.0): 20 speakers, single words and word pairs.
- **CREMA-D** (ODbL): 70 actors, 12 sentences in different emotions.
- **MIRACL-VC1** is used only to test, never to train. That's where the 91% comes from: people and phrases the model never saw.

At the bedside it learns each patient from three silent takes per answer, plus every answer they confirm. That learning is not retraining: we match against the patient's own examples, on the device.

**Why didn't you train your own speech recognition, voices, translation or face tracking?** Because ours would be worse, and the patient would pay for it.
- Sarvam's speech models are trained on far more Indian speech than a team could collect, and Google's face tracker on a large labelled set of faces. Retraining them in a hackathon would give a weaker product.
- We built our own model where no API exists, which is silent lip reading. Around every API we call, we put our own checks and a fallback:
  - every cloned-voice answer is transcribed back before it's played;
  - questions are understood on the device;
  - if any service is down, the app falls back to the browser's own voice and to typing.
- Claude is optional and is off on the live site.

**Your training data is English. What about Hindi?** Three parts:
1. **What the model learns is lip movement, not English words.** Each patient teaches their own answers in their own language (three silent takes), and every answer they confirm becomes another example. So it adapts to his Hindi, not to "a Hindi speaker".
2. **We looked for Hindi data and couldn't find any we could use.** We searched Zenodo, Figshare, Hugging Face, Mendeley Data and the papers:
   - The one Hindi set we found (vVISWa: Hindi, Marathi and English words, 10 speakers) isn't publicly downloadable.
   - The big Bengali set (LipBengal) is 62 GB behind a sign-up.
   - LRW and LRS2 are BBC, non-commercial only.
3. **Building the first consented silent-lip dataset in Hindi and Tamil is the pilot, and that dataset becomes our moat.** We'd store landmark numbers, never video.

**Tested on real patients?** Not yet. The one laryngectomy video set we found shows only the mouth; our reader needs the full face. The pilot measures it, with a speech therapist, under ethics approval.

**What if it says the wrong thing?** Urgent answers are never pushed down by the question and alert before confirmation; it speaks unasked only when lips and question agree, never a bare yes or no; alerts repeat until "I'm on it"; the bedside calls for help after a minute; two long blinks undo.

**Breathing tube in the mouth?** Lip reading is for tracheostomy and after laryngectomy. With a tube in the mouth, the same screen works by blinks.

**How big can this get?** India first: up to ~95,000 ICU beds (2020 estimate), ~60% private; at ₹1,500 per bed per month (to validate) that is up to ~₹170 crore a year, before step-down wards and home use. Hospitals already spend on nurse-call systems (≈ $53–58M a year in India, growing 9–15% a year). Worldwide, communication aids are ≈ $2–3B a year. Silent speech in any language is the expansion.

**Why now?** A browser can now run face tracking and our lip encoder in real time on an ordinary laptop or phone; Indian-language speech AI (Sarvam) became good enough in the last two years; every nurse already carries a phone; the DPDP Act makes "video never leaves the device" a selling point.

**Your moat, if Google or Apple do this?** Their tools need sound (Project Relate) or typing (Personal Voice). Ours: silent lip data in Indian languages that nobody has (landmark numbers, never video, with consent); the ward workflow (voice banked before surgery, every bed paired to the nurses' phones); safety and regulatory groundwork.

**Who pays? How do you sell?** The nursing superintendent or ICU director of a private hospital, per ICU bed per month; government wards free through CSR. Start in head-and-neck cancer centres, where voice loss is scheduled and the speech therapist sees the patient before surgery; one chain pilot → chain-wide.

**What would you do with the prize money?** The pilot: ethics and CTRI registration, a speech therapist's time, two bedside tablets, and a consented silent-lip dataset in Hindi and Tamil.

**Privacy?** Video never leaves the device; alerts are end-to-end encrypted (key only in the QR code); the nurse's spoken question and any whisper go to Sarvam (Indian) via our API in Vercel's Mumbai region; the voice needs the patient's consent and can be deleted; "New patient" wipes the device.

**Medical device?** A low-risk assistive communication aid; SRAVI, similar in purpose, was certified as a Class I medical device (CE marked, 2021). A regulatory opinion under India's Medical Devices Rules and CDSCO's software guidance before any paid use; it never replaces monitors or the call bell.

**Who else?** SRAVI (UK): one model for all, 75% in a 14-patient pilot, 22–35% in a 31-patient study, maker in liquidation 2024. LiRA (US): phone lip reading, English. EyeControl: eye-tracking headset for ventilated patients. Netravaad (Amrita, Kochi): eye signs to speech, ₹1.65 lakh. Voiceitt and Whispp need sound; Avaz and Jellow are tap boards.

**Why Wispr Flow?** We built Ankahi by voice with Flow, and Flow is in the loop: patients who can whisper use its whisper mode; nurses dictate with it. Ankahi covers the people Flow can't hear at all.

**What's next?** The January pilot; silent Indian lip data with consent; a 0–10 pain scale and pictures on the cards; push alerts to a locked phone.

---

## 5. The 5-hour sprint plan

| Time | Do |
|---|---|
| 0:00–0:30 | Table setup (section 3): hotspot, Inside live checks, teach the Patient, prepare the voice, pair the phone |
| 0:30–3:30 | Work in mentor feedback. Small, safe changes only; `npm test` before every push. Keep a list of what each mentor said |
| 3:30–4:15 | Record the 45-second backup video on the demo devices. Rebuild the deck if numbers changed (`python scripts/build-finale-deck.py "34 of 36"`) |
| 4:15–5:00 | Rehearse the Round 1 walkthrough twice and the Round 2 pitch twice, with a timer. Push the final commit; check the final deliverables announced at the keynote |

## 6. The night before
- Charge everything; pack chargers, the HDMI/USB-C adapter, a small speaker, the LED light and a power bank.
- Open the live link once on the laptop and the phone.
- Rehearse the 3-minute pitch twice and the 60-second version three times. Then sleep.
