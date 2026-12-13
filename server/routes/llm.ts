import Anthropic from "@anthropic-ai/sdk";
import { Router } from "express";
import { config, keyNotSet, LANG_CODES, LANG_NAMES } from "../config.js";
import { limit } from "../guard.js";

export const llm = Router();

// One shared client. Short timeout and no retries: a bedside answer that
// arrives late is useless, so the client falls back to the default ranking.
const client = config.anthropicKey
  ? new Anthropic({ apiKey: config.anthropicKey, timeout: 3000, maxRetries: 0 })
  : null;

type PhraseIn = { id: string; en: string; category: string };

const RANK_SCHEMA = {
  type: "object",
  properties: {
    ranking: {
      type: "array",
      items: {
        type: "object",
        properties: { id: { type: "string" }, p: { type: "number" } },
        required: ["id", "p"],
        additionalProperties: false,
      },
    },
  },
  required: ["ranking"],
  additionalProperties: false,
} as const;

const TRANSLATE_SCHEMA = {
  type: "object",
  properties: { text: { type: "string" } },
  required: ["text"],
  additionalProperties: false,
} as const;

// Calls Claude with JSON-schema structured output and the server-side
// refusal fallback, then returns the parsed JSON (or null on any problem).
async function askJson(system: string, user: string, schema: { [key: string]: unknown }, maxTokens: number) {
  if (!client) return null;
  const response = await client.beta.messages.create({
    model: config.llmModel,
    max_tokens: maxTokens,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low", format: { type: "json_schema", schema } },
    system,
    messages: [{ role: "user", content: user }],
  });
  if (response.stop_reason === "refusal" || response.stop_reason === "max_tokens") return null;
  for (const block of response.content) {
    if (block.type === "text") {
      try {
        return JSON.parse(block.text);
      } catch {
        return null;
      }
    }
  }
  return null;
}

// POST /api/rank  { question, history: string[], phrases: PhraseIn[] }
// Returns { ranking: [{ id, p }] } - how likely each phrase is as the
// patient's answer to what the nurse just asked.
llm.post("/rank", limit("rank", 60, 10 * 60_000), async (req, res) => {
  if (!client) return res.status(503).json(keyNotSet("Answer ranking"));
  const { question, history, phrases } = req.body ?? {};
  if (typeof question !== "string" || question.length > 300 || !Array.isArray(phrases) || phrases.length > 80) {
    return res.status(400).json({ error: "bad_request" });
  }
  if ((phrases as PhraseIn[]).some((p) => String(p?.id).length > 40 || String(p?.en).length > 120 || String(p?.category).length > 20)) {
    return res.status(400).json({ error: "bad_request" });
  }
  const list = (phrases as PhraseIn[]).map((p) => `${p.id}: ${p.en} (${p.category})`).join("\n");
  const recent = Array.isArray(history) ? history.slice(-3).map((h) => String(h).slice(0, 200)).join("\n") : "";
  try {
    const out = await askJson(
      "You help a voiceless hospital patient answer a nurse. Given the nurse's latest words " +
        "(any Indian language, possibly code-mixed) and a fixed list of phrases the patient can say, " +
        "give every phrase id a probability that it is the patient's reply. Probabilities sum to 1. " +
        "Urgent phrases always keep at least a small probability.",
      `Recent conversation:\n${recent || "(none)"}\n\nNurse just said: ${question}\n\nPhrases:\n${list}`,
      RANK_SCHEMA,
      2000,
    );
    if (!out?.ranking) return res.status(502).json({ error: "rank_failed" });
    res.json(out);
  } catch (err) {
    if (err instanceof Anthropic.APIError) {
      return res.status(502).json({ error: "rank_failed", status: err.status });
    }
    res.status(502).json({ error: "rank_failed" });
  }
});

/** Sarvam translation (mayura:v1, auto-detects the source language). */
async function sarvamTranslate(text: string, to: string, mode?: string): Promise<string | null> {
  if (!config.sarvamKey) return null;
  const r = await fetch("https://api.sarvam.ai/translate", {
    method: "POST",
    headers: { "api-subscription-key": config.sarvamKey, "Content-Type": "application/json" },
    body: JSON.stringify({
      input: text.slice(0, 1000),
      source_language_code: "auto",
      target_language_code: LANG_CODES[to],
      model: process.env.SARVAM_TRANSLATE_MODEL || "mayura:v1",
      ...(mode ? { mode } : {}),
    }),
    signal: AbortSignal.timeout(8000),
  });
  if (!r.ok) return null;
  const data = (await r.json()) as { translated_text?: string };
  return data.translated_text?.trim() || null;
}

/** Words Sarvam's transliteration spells oddly ("मुझे" as "Mane"): given in Roman first, which it keeps. */
const ROMAN_FIX: [RegExp, string][] = [
  [/मुझे/g, "mujhe"], [/मुझको/g, "mujhko"], [/आपको/g, "aapko"], [/आपने/g, "aapne"], [/तुम्हें/g, "tumhe"],
  [/हमें/g, "hume"], [/उन्हें/g, "unhe"], [/मैं/g, "main"], [/में/g, "mein"], [/नहीं/g, "nahi"], [/है/g, "hai"],
];

/** Hinglish in Roman letters: code-mixed Hindi through Sarvam's transliteration (Devanagari to Latin). */
async function toRoman(devanagari: string): Promise<string | null> {
  if (!config.sarvamKey) return null;
  const input = ROMAN_FIX.reduce((t, [re, w]) => t.replace(re, w), devanagari);
  const r = await fetch("https://api.sarvam.ai/transliterate", {
    method: "POST",
    headers: { "api-subscription-key": config.sarvamKey, "Content-Type": "application/json" },
    body: JSON.stringify({ input: input.slice(0, 1000), source_language_code: "hi-IN", target_language_code: "en-IN", spoken_form: false }),
    signal: AbortSignal.timeout(8000),
  });
  if (!r.ok) return null;
  const out = ((await r.json()) as { transliterated_text?: string }).transliterated_text?.trim();
  return out ? out[0].toUpperCase() + out.slice(1) : null;
}

// POST /api/translate  { text, to: one of the 11 language codes }
// Used for whispered free text (not in the phrase bank), the nurse's typed replies, and questions
// the offline ranker cannot read (translated to English first).
// Claude first (if its key is set), then Sarvam translation, so one Sarvam key is enough.
llm.post("/translate", limit("translate", 80, 10 * 60_000), async (req, res) => {
  const { text, to, style } = req.body ?? {};
  if (typeof text !== "string" || !text.trim() || text.length > 500 || !LANG_NAMES[to]) return res.status(400).json({ error: "bad_request" });
  if (!client && !config.sarvamKey) return res.status(503).json(keyNotSet("Translation"));
  // Hinglish: Hindi with the everyday English words kept (Sarvam's code-mixed translation).
  if (style === "hinglish") {
    const t = await sarvamTranslate(text, "hi", "code-mixed").catch(() => null);
    if (!t) return res.status(502).json({ error: "translate_failed" });
    const roman = await toRoman(t).catch(() => null);
    return res.json({ text: roman || t }); // Roman letters if Sarvam can, else the code-mixed Devanagari
  }
  if (client) {
    try {
      const out = await askJson(
        `Translate this message between a hospital patient and their nurse into simple spoken ${LANG_NAMES[to]}, in its native script. ` +
          "Keep it short and natural. Return only the translation.",
        text.slice(0, 1000),
        TRANSLATE_SCHEMA,
        1000,
      );
      if (out?.text) return res.json({ text: out.text });
    } catch {
      /* fall through to Sarvam */
    }
  }
  try {
    const t = await sarvamTranslate(text, to);
    if (t) return res.json({ text: t });
  } catch {
    /* handled below */
  }
  res.status(502).json({ error: "translate_failed" });
});
