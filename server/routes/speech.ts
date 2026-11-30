import { Router } from "express";
import multer from "multer";
import { config, keyNotSet, LANG_CODES } from "../config.js";

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });
export const speech = Router();

// POST /api/stt  (multipart: audio=<16 kHz mono WAV>)
// Sends the nurse's spoken question to Sarvam speech-to-text with automatic
// language detection, so Hindi, Tamil, English and code-mixed speech all work.
speech.post("/stt", upload.single("audio"), async (req, res) => {
  if (!config.sarvamKey) return res.status(503).json(keyNotSet("Speech-to-text"));
  if (!req.file) return res.status(400).json({ error: "no_audio" });
  try {
    const form = new FormData();
    form.append("file", new Blob([new Uint8Array(req.file.buffer)], { type: "audio/wav" }), "question.wav");
    form.append("model", config.sarvamSttModel);
    form.append("language_code", "unknown");
    const r = await fetch("https://api.sarvam.ai/speech-to-text", {
      method: "POST",
      headers: { "api-subscription-key": config.sarvamKey },
      body: form,
      signal: AbortSignal.timeout(15000),
    });
    const data = (await r.json()) as { transcript?: string; language_code?: string };
    if (!r.ok) return res.status(502).json({ error: "stt_failed", detail: data });
    res.json({ transcript: data.transcript ?? "", language: data.language_code ?? null });
  } catch (err) {
    res.status(502).json({ error: "stt_failed", detail: String(err) });
  }
});

// POST /api/tts  { text, lang: "hi"|"en"|"ta", gender?: "female"|"male" }
// Returns WAV audio. The browser caches it, so each phrase is fetched once.
speech.post("/tts", async (req, res) => {
  if (!config.sarvamKey) return res.status(503).json(keyNotSet("Text-to-speech"));
  const { text, lang, gender } = req.body ?? {};
  if (typeof text !== "string" || !text.trim() || !LANG_CODES[lang]) {
    return res.status(400).json({ error: "bad_request" });
  }
  try {
    const r = await fetch("https://api.sarvam.ai/text-to-speech", {
      method: "POST",
      headers: { "api-subscription-key": config.sarvamKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        text: text.slice(0, 500),
        target_language_code: LANG_CODES[lang],
        model: config.sarvamTtsModel,
        speaker: gender === "male" ? config.sarvamMaleVoice : config.sarvamFemaleVoice,
      }),
      signal: AbortSignal.timeout(15000),
    });
    const data = (await r.json()) as { audios?: string[] };
    if (!r.ok || !data.audios?.[0]) return res.status(502).json({ error: "tts_failed", detail: data });
    res.type("audio/wav").send(Buffer.from(data.audios[0], "base64"));
  } catch (err) {
    res.status(502).json({ error: "tts_failed", detail: String(err) });
  }
});
