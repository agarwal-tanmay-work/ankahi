# Ankahi demo video (under 3:00, YouTube unlisted)

**Setup before you press record (10 minutes)**
1. Sarvam key in `.env` (see `docs/TEAM-CHECKLIST.md`), then `docker compose up --build`, open http://localhost:8080 in Chrome, allow camera and microphone.
2. Setup screen: patient **Hindi**, nurse **Tamil**, voice male. Check it says "Face found" and "12 words ready". Click **Start**.
3. Open the nurse panel in a second Chrome window (Setup → Open nurse panel) and place the two windows side by side. Screen size 1440×900 or larger, zoom 100%, day mode.
4. Patient actor: sit 50–70 cm from the webcam, face lit from the front, no hand near the mouth. Check the small grey "What the lip model sees" picture shows your lips filling the box.
5. **Teach first (5 minutes, makes the demo reliable):** Teach screen → type the actor's name → record **Paani, Doctor, Dawa** and **Saans** 5 times each (silent). Real patients do the same on day one.
6. Rehearse once. Mouth words **slowly and clearly, no sound**, one word at a time, and keep the lips still for a second before and after.

**How Ankahi behaves:** it stays quiet until the nurse asks something. A question opens a 20-second "Watching the lips" window. The only thing it ever says out loud is the patient's answer.

| Time | Screen | What you do | Voice-over |
|---|---|---|---|
| 0:00–0:15 | Setup screen | Title: "Ankahi · अनकही · the unsaid" | "After throat cancer surgery, Raju is awake and thinking, but he cannot make a sound. Today he points at a paper chart. Many patients like him can't read it." |
| 0:15–0:30 | Setup → Start | Show Hindi/Tamil, "12 words ready". Click Start. | "Ankahi gives him a voice. One screen faces the bed, the nurse panel is on the side." |
| 0:30–0:55 | Patient + nurse panel | Nurse asks out loud with **Hold to ask a question** (or dictates with Wispr Flow into the nurse panel): "Aapko kya chahiye?" The "Watching the lips" bar turns yellow. | "The nurse just asks. Ankahi hears the question and shows the likely answers." |
| 0:55–1:25 | Patient (camera visible) | Patient silently mouths **"Paani"**. Ankahi speaks the Tamil sentence; the nurse panel shows it. (If it shows three choices instead, the patient blinks long on the right one. That is real behaviour, keep it.) | "No sound at all. Ankahi reads the lips on the device. Our lip model was trained on 30 speakers from a laryngectomy lip-reading dataset, and it learns each patient in a minute. When it is unsure, the patient confirms with a blink. Mouthed in Hindi, spoken in Tamil." |
| 1:25–1:45 | Patient | Nurse asks "Doctor ko bulaun?" or "Dawai chahiye?" Patient mouths **"Doctor"** or **"Dawa"**. | "Doctor, medicine, water, help, breathing, hot, cold: the words patients need most." |
| 1:45–2:05 | Patient | Patient **whispers** "gale mein dard hai" with **Listen hands-free** on (or hold to whisper). Ankahi speaks it in Tamil. | "If the patient can whisper, Ankahi catches even a faint whisper and says it clearly." |
| 2:05–2:25 | Patient | Nurse clicks **Let the patient choose by blinking**. Cards light up one by one; a long blink picks **I can't breathe**. Nurse panel flashes red with a chime. | "If even the lips can't move, a long blink chooses. Urgent needs alert the nurse at once." |
| 2:25–2:45 | Teach screen | Show Teach → "Teach in 60 seconds". | "Any patient can teach Ankahi their own phrases in a minute. On speakers it never saw it already gets the right word in its top three about half the time, and the nurse's question narrows it further." |
| 2:45–3:00 | Code editor / terminal | 5 seconds of dictating a prompt with Wispr Flow; then `docker compose up`. End card. | "We built Ankahi by voice with Wispr Flow. It runs with one command, works offline and needs no API key. Speak: Wispr Flow. No sound: Ankahi." |

**Rules:** under 3:00 (longer uploads are rejected), public or unlisted, YouTube only. Show real interactions only. If a take fails, record it again; never edit in a fake answer.

**If lip reading misses during recording:** mouth more slowly and bigger, move a little closer, add light from the front, and check the grey mouth picture. You can also teach the patient actor's own examples first (Teach → Record all phrases), which makes it personal and more accurate.
