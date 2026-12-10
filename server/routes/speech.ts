import { Router } from "express";
import multer from "multer";
import { config, keyNotSet, LANG_CODES } from "../config.js";

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });
export const speech = Router();
const SARVAM = "https://api.sarvam.ai";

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
    const r = await fetch(`${SARVAM}/speech-to-text`, {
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

// Stock voices. Sarvam retires models (bulbul:v2 in Nov 2026, v3 is next), so if the configured
// model fails Ankahi falls back to bulbul:v4-flash, whose voices are language-specific.
const V4_FALLBACK: Record<string, { male: string; female: string }> = {
  hi: { male: "rahul_hi_conversational", female: "ritu_hi_conversation" },
  en: { male: "dev_en_conversational", female: "neha_en_customer" },
  ta: { male: "vijay_ta_narration", female: "gokul_ta_narration" },
};

async function stockVoice(text: string, lang: string, gender: string): Promise<Buffer> {
  const attempts = [
    { model: config.sarvamTtsModel, speaker: gender === "male" ? config.sarvamMaleVoice : config.sarvamFemaleVoice },
    { model: "bulbul:v4-flash", speaker: V4_FALLBACK[lang]?.[gender === "male" ? "male" : "female"] ?? "rahul_hi_conversational" },
  ];
  let last: unknown = null;
  for (const a of attempts) {
    const r = await fetch(`${SARVAM}/text-to-speech`, {
      method: "POST",
      headers: { "api-subscription-key": config.sarvamKey!, "Content-Type": "application/json" },
      body: JSON.stringify({ text: text.slice(0, 500), target_language_code: LANG_CODES[lang], model: a.model, speaker: a.speaker }),
      signal: AbortSignal.timeout(15000),
    });
    const data = (await r.json()) as { audios?: string[] };
    if (r.ok && data.audios?.[0]) return Buffer.from(data.audios[0], "base64");
    last = data;
  }
  throw Object.assign(new Error("tts_failed"), { detail: last });
}

/** Speech in a cloned voice (Sarvam Instant Voice Cloning, beta). Cross-lingual: any voice, any language. */
async function clonedVoice(text: string, lang: string, voiceId: string): Promise<Buffer> {
  const form = new FormData();
  form.append("voice_id", voiceId);
  form.append("text", text.slice(0, 500));
  form.append("language_code", LANG_CODES[lang]);
  form.append("enable_qc", "true");
  const r = await fetch(`${SARVAM}/voices/clone`, {
    method: "POST",
    headers: { "api-subscription-key": config.sarvamKey! },
    body: form,
    signal: AbortSignal.timeout(30000),
  });
  const data = (await r.json()) as { audio?: string; audio_b64?: string };
  const b64 = data.audio_b64 ?? data.audio;
  if (!r.ok || !b64) throw Object.assign(new Error("clone_failed"), { detail: data });
  return Buffer.from(b64, "base64");
}

const norm = (t: string) => t.toLowerCase().normalize("NFC").replace(/[\s.,!?।"'“”‘’()\-:;]/g, "");

/** Character error rate between what was meant and what speech recognition heard. */
export function charErrorRate(heard: string, meant: string): number {
  const a = norm(heard);
  const b = norm(meant);
  if (!b) return a ? 1 : 0;
  const prev = Array.from({ length: a.length + 1 }, (_, i) => i);
  for (let j = 1; j <= b.length; j++) {
    let diag = prev[0];
    prev[0] = j;
    for (let i = 1; i <= a.length; i++) {
      const tmp = prev[i];
      prev[i] = Math.min(prev[i] + 1, prev[i - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = tmp;
    }
  }
  return prev[a.length] / b.length;
}

async function hear(audio: Buffer, lang: string): Promise<string> {
  const form = new FormData();
  form.append("file", new Blob([new Uint8Array(audio)], { type: "audio/wav" }), "check.wav");
  form.append("model", config.sarvamSttModel);
  form.append("language_code", LANG_CODES[lang]);
  const r = await fetch(`${SARVAM}/speech-to-text`, {
    method: "POST",
    headers: { "api-subscription-key": config.sarvamKey! },
    body: form,
    signal: AbortSignal.timeout(20000),
  });
  const data = (await r.json()) as { transcript?: string };
  return data.transcript ?? "";
}

/**
 * Cloned speech, checked: each take is transcribed back and scored; a take that says something
 * else (voice-cloning models occasionally add or drop words) is regenerated, up to 3 times.
 */
async function verifiedClone(text: string, lang: string, voiceId: string): Promise<{ audio: Buffer; cer: number }> {
  let best: { audio: Buffer; cer: number } | null = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    const audio = await clonedVoice(text, lang, voiceId);
    const cer = charErrorRate(await hear(audio, lang).catch(() => ""), text);
    if (!best || cer < best.cer) best = { audio, cer };
    if (cer <= 0.2) break;
  }
  return best!;
}

// POST /api/tts  { text, lang: "hi"|"en"|"ta", gender?: "female"|"male", voiceId?: "svc-...", verify?: true }
// Returns WAV audio. The browser caches it, so each phrase is fetched once.
speech.post("/tts", async (req, res) => {
  if (!config.sarvamKey) return res.status(503).json(keyNotSet("Text-to-speech"));
  const { text, lang, gender, voiceId, verify } = req.body ?? {};
  if (typeof text !== "string" || !text.trim() || !LANG_CODES[lang]) {
    return res.status(400).json({ error: "bad_request" });
  }
  try {
    if (typeof voiceId === "string" && /^svc-[\w-]+$/.test(voiceId)) {
      try {
        if (verify) {
          const { audio, cer } = await verifiedClone(text, lang, voiceId);
          // If no take says the phrase correctly, the stock voice says it instead: never the wrong words.
          if (cer <= 0.4) return res.type("audio/wav").set("X-Ankahi-Voice", "own").set("X-Ankahi-CER", cer.toFixed(2)).send(audio);
        } else {
          return res.type("audio/wav").set("X-Ankahi-Voice", "own").send(await clonedVoice(text, lang, voiceId));
        }
      } catch {
        /* fall back to a stock voice so the patient is never silenced */
      }
    }
    res.type("audio/wav").set("X-Ankahi-Voice", "stock").send(await stockVoice(text, lang, gender));
  } catch (err) {
    res.status(502).json({ error: "tts_failed", detail: (err as { detail?: unknown }).detail ?? String(err) });
  }
});

// POST /api/voice  (multipart: audio=<10-15 s clip>, lang, name, consent=yes)
// Creates the patient's own voice from a short recording (or an old voice note).
speech.post("/voice", upload.single("audio"), async (req, res) => {
  if (!config.sarvamKey) return res.status(503).json(keyNotSet("Own voice"));
  if (!req.file) return res.status(400).json({ error: "no_audio" });
  if (req.body?.consent !== "yes") return res.status(400).json({ error: "consent_required" });
  const lang = LANG_CODES[req.body?.lang] ? req.body.lang : "hi";
  try {
    const form = new FormData();
    const type = req.file.mimetype || "audio/wav";
    form.append("file", new Blob([new Uint8Array(req.file.buffer)], { type }), req.file.originalname || "voice.wav");
    form.append("name", String(req.body?.name || "ankahi-patient").slice(0, 60));
    form.append("language", LANG_CODES[lang]);
    const r = await fetch(`${SARVAM}/voices/create`, {
      method: "POST",
      headers: { "api-subscription-key": config.sarvamKey },
      body: form,
      signal: AbortSignal.timeout(60000),
    });
    const data = (await r.json()) as { data?: { voice_id?: string; reference_text?: string }; voice_id?: string };
    const voiceId = data.data?.voice_id ?? data.voice_id;
    if (!r.ok || !voiceId) return res.status(502).json({ error: "voice_failed", detail: data });
    res.json({ voiceId, transcript: data.data?.reference_text ?? "" });
  } catch (err) {
    res.status(502).json({ error: "voice_failed", detail: String(err) });
  }
});

// DELETE /api/voice/:id  — the family can remove the patient's voice at any time.
speech.delete("/voice/:id", async (req, res) => {
  if (!config.sarvamKey) return res.status(503).json(keyNotSet("Own voice"));
  if (!/^svc-[\w-]+$/.test(req.params.id)) return res.status(400).json({ error: "bad_request" });
  try {
    const r = await fetch(`${SARVAM}/voices/delete/${req.params.id}`, {
      method: "DELETE",
      headers: { "api-subscription-key": config.sarvamKey },
      signal: AbortSignal.timeout(20000),
    });
    res.status(r.ok ? 200 : 502).json({ ok: r.ok });
  } catch (err) {
    res.status(502).json({ error: "delete_failed", detail: String(err) });
  }
});
