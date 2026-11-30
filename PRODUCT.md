# Product
<!-- impeccable:product-schema 1 -->

## Platform
web

## Users
- **Voiceless patients** (equal priority): people after a laryngectomy for throat cancer, ICU patients with a tracheostomy, and people left with only a weak whisper after surgery or stroke. Awake, often weak, many cannot read or write, lying in a hospital bed. They face a tablet or laptop on a stand.
- **Nurses, doctors and family** (equal priority): standing at the bedside or at a station, asking questions out loud and reading answers and urgent alerts at a glance.
- **Hackathon judges**: see the product mostly through a 3-minute demo video recorded on a laptop (1280-1440 px), and may run it themselves from Docker.

## Product Purpose
Ankahi ("the unsaid") gives a spoken voice back to patients who cannot make a normal sound. The nurse asks out loud; the patient answers by whispering, by silently mouthing, or with long blinks; Ankahi speaks the answer aloud in the nurse's language. Success: a voiceless patient's need is understood within seconds, without writing, reading or guessing.

## Positioning
It works with whatever speech a patient has left (a whisper, the movement of speech, or only the eyes), narrows likely answers using the nurse's spoken question, and speaks across Indian languages (mouth in Hindi, heard in Tamil). Built for India's languages and low-cost tablets, offline-capable.

## Operating Context
- Hospital wards and ICUs; dim light at night; noise; patients lying back at an angle.
- One device faces the patient (patient screen); the nurse panel runs in a second tab of the same browser.
- Built for the Scaler x Wispr Flow hackathon "India Runs on Voice", theme Healthcare access. Built by voice with Wispr Flow.

## Capabilities and Constraints
- Screens: Setup, Patient, Nurse, Teach (record lip examples, accuracy test), camera/mic help.
- Inputs: nurse voice (hold to ask, Sarvam speech-to-text), patient whisper (hands-free voice detection, hold to whisper, Wispr Flow box), silent lip reading (MediaPipe, on-device), long-blink selection.
- Output: spoken phrase in the nurse's language (Sarvam voice, cached; browser voice fallback). 34-phrase bank in Hindi, English, Tamil. Urgent phrases alert the nurse panel.
- Must start with `docker compose up` and show its main screen with no API keys; key-dependent features show "key not set". Video never leaves the device.
- English-first interface: all UI copy in English; phrase cards show English as the headline with the patient's own language beneath.

## Brand Commitments
- Name: Ankahi, with the Devanagari अनकही and the gloss "the unsaid".
- Must not feel like: a generic blue-and-white hospital template, a playful or gimmicky toy, a developer dashboard or tech demo, or anything hard to read from a bed.

## Evidence on Hand
- No real patient testimonials, hospital partners, or measured accuracy numbers yet. Do not invent them in the UI.
- Accuracy numbers come only from `npm run evaluate` or the in-app accuracy test.

## Product Principles
1. Voice first: every exchange is spoken; screens support the voice, never replace it.
2. Legible from a bed: one primary thing per screen, large type, high contrast.
3. Never block the patient: every failure has a fallback mode (whisper, lips, blinks).
4. Confirm before speaking when unsure; urgent needs always reach the nurse.
5. Calm under stress: the interface lowers anxiety in an ICU, never adds to it.

## Accessibility & Inclusion
- Patients may be weak, low-literacy, and far from the screen: very large targets and text, strong contrast (WCAG AA minimum, AAA for patient-facing text), no reliance on colour alone, reduced-motion support.
- Mixed scripts on one screen: Latin, Devanagari and Tamil must all render well.
