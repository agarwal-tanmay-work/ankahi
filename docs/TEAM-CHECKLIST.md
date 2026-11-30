# HeisenHertz · Round 2: what to do today (deadline 30 Nov, 11:59 pm IST)

The code, lip model, deck and docs are done and pushed. Four things are left, and only people can do them.

## 1. Sarvam key (done on Tanmay's laptop: it is in `ankahi/.env`)
- Get a key at dashboard.sarvam.ai.
- In the `ankahi` folder, copy `.env.example` to `.env`, open `.env` in Notepad, paste the key after `SARVAM_API_KEY=`, and save.
- **Never** paste the key into chat, GitHub or the video. `.env` is ignored by git.
- Optional: `ANTHROPIC_API_KEY` for smarter answer ranking. Without it, the built-in keyword ranking works.

## 2. Run it and try it (10 minutes)
- On Tanmay's laptop port 8080 is used by another project, so run `$env:ANKAHI_PORT=8090; docker compose up --build` and open http://localhost:8090 in Chrome. (On other machines plain `docker compose up --build` and http://localhost:8080.)
- Setup should say "Face found", "12 words ready" and, with the key, "Ready" for Indian voices.
- Start → Ankahi is quiet. Ask a question on the nurse panel (second window) → the yellow "Watching the lips" bar appears → mouth **Paani** slowly with no sound → it speaks.
- If it misses: sit closer, light your face from the front, mouth more slowly and bigger. The small grey picture under the camera should show your lips filling it.

## 3. Record the video (60–90 minutes)
- Follow `docs/video-script.md`. Keep it under 3:00 and upload to YouTube as **unlisted**.
- Real interactions only. If a take fails, record it again.

## 4. Submit (lead: Tanmay, 10 minutes, before 11 pm to be safe)
- Dashboard → Round 2 → extension of my Round 1 idea → name "Ankahi" → theme Healthcare access → state.
- Fill in the GitHub link https://github.com/agarwal-tanmay-work/ankahi, the YouTube link and the deck `docs/Ankahi-pitch-deck.pdf`.
- Tick the boxes → Submit.
- Watch your email for a minute. If a link check fails, the submission returns to draft: fix it and submit again.

## Optional
- Live link (small bonus): deploy the Docker image to Render or Railway (HTTPS is needed for the camera). Skip it if time is short.

## Saved for the finale (13 Dec)
- Hindi and Tamil lip data from volunteers.
- Muscle-sensor necklace (Upside Down Labs BioAmp).
- The patient's own voice from old voice notes.
- Android app.
- A real-patient test with a speech therapist.
