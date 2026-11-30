# Round 2 submission: copy each field into the dashboard

Deadline: **30 Nov, 11:59 pm IST.** Submit by 11 pm to leave time for the automatic link check, which emails you if anything fails. Only the team lead (Tanmay) submits; it counts for the whole team. Submissions are final.

| Field | What to enter |
|---|---|
| Basis | **An extension of my Round 1 idea** |
| Name | **Ankahi** |
| Theme | **Healthcare access** |
| Code on GitHub | https://github.com/agarwal-tanmay-work/ankahi |
| YouTube demo | *(your unlisted YouTube link, under 3:00)* |
| Pitch deck (PDF) | `docs/Ankahi-pitch-deck.pdf` (11 pages, about 150 KB) |
| Live link (optional) | https://ankahi-eight.vercel.app |

## The demo video (made with Teaser)

The file is `C:\Users\priya\ankahi-video\Ankahi-demo.mp4` (2:28, 1080p, 62 MB).
- Teaser filmed the live app in a real browser and wrote the voice-over from the footage. We then corrected every line for accuracy.
- That browser has no camera, so the camera panel says "Camera unavailable". A title card shows the lip model with its tested numbers instead.

To upload: YouTube → Create → Upload video → visibility **Unlisted** → copy the link.

- **Title:** Ankahi · अनकही: a voice for patients who cannot speak (Scaler × Wispr Flow, Healthcare access)
- **Description:**
  > Ankahi gives a spoken voice back to hospital patients in India who cannot make a sound: after throat cancer surgery, on an ICU breathing tube, or with only a whisper.
  >
  > The nurse asks out loud in Hindi, Tamil or English. The patient whispers (Wispr Flow), silently mouths (on-device lip reading) or blinks. Ankahi speaks the answer in the nurse's language with natural Indian voices (Sarvam AI).
  >
  > Live: https://ankahi-eight.vercel.app
  > Code: https://github.com/agarwal-tanmay-work/ankahi
  >
  > Lip model trained on SLRD, the Sindhi Lip Reading Dataset (CC BY 4.0; Ishaque, Baloch and Memon, Mehran University). Team HeisenHertz.

## Who has this problem in India today, and what makes it hard?

> Hospital patients in India who are awake but cannot make a sound:
> - 35,169 people a year get laryngeal cancer (GLOBOCAN 2024), and many lose their voice box.
> - An estimated 2–5.5 lakh ICU patients a year are alert on a breathing tube or tracheostomy.
> - Others are left with only a whisper after surgery or stroke.
>
> Today they write on paper (many are too weak or never learned to write), point at picture boards, or the nurse guesses, so pain and needs go unreported. India makes it worse: the patient often speaks Hindi or Bhojpuri while the nurse speaks Tamil or Marathi, so even written notes fail.

## What changes for these users if your product works at scale?

> Every voiceless patient gets their voice back on day one, with no special hardware: any laptop or tablet with a camera.
> - The nurse simply asks out loud.
> - The patient whispers, silently mouths, or blinks.
> - Ankahi speaks the answer in the nurse's language within seconds, and urgent needs like "I can't breathe" alert the nurse at once.
>
> Pain gets reported, fear goes down, and nurses stop guessing. Because it runs offline and free in a browser, it can reach government ICUs and cancer wards across India, and later go home with the patient after discharge.

## A short note on how you used Wispr Flow to build

> We built Ankahi by voice. We dictated our prompts to the coding tool, our commit messages, the README and these answers with Wispr Flow, in English and Hinglish.
>
> Inside the product, Flow is part of the answer ladder:
> - Nurses dictate questions into the nurse panel with Flow.
> - Patients who can still whisper use Flow's whisper mode to type into Ankahi, which speaks it aloud.
> - For patients with no sound at all, Ankahi reads the lips.
>
> Speak: Wispr Flow. Whisper: Wispr Flow. No sound: Ankahi.

## Before you press Submit
- [ ] The YouTube video is **unlisted or public** (not private), under 3:00, and opens in an incognito window.
- [ ] The GitHub repo opens in an incognito window (it's public).
- [ ] The live link opens and shows the Setup screen. Keep it running until results on **2 Dec**.
- [ ] Tick all the confirmation boxes, then Submit. Watch your email for a minute.

## How each rubric line is covered

| Rubric | Weight | Where judges see it |
|---|---|---|
| Voice-first experience | 30% | The nurse asks by voice (Sarvam speech-to-text, Hindi/Tamil/English, auto-detected). The patient answers by whisper (hands-free voice detection, Wispr Flow) or by silent "voice" (lip reading). The answer is spoken aloud in natural Indian voices. Nobody fills a form. |
| India relevance | 25% | Hindi, Tamil and English; cross-language (mouthed in Hindi, spoken in Tamil); code-mixed questions; Indian voices; numbers from GLOBOCAN and Indian ICU studies; built to run free and offline for government hospitals. |
| Working product | 25% | Docker one-command start with no keys; live link; 138 automated checks pass (`npx tsx scripts/selftest.ts`); Sarvam round trip tested 6/6; the lip model is evaluated on unseen speakers with honest numbers. |
| Originality | 20% | Silent speech in Indian languages for voiceless patients; lip scores multiplied by the nurse's question; one app that goes from whisper to lips to blinks; our own lip model trained on a laryngectomy dataset and run in plain TypeScript in the browser. |
