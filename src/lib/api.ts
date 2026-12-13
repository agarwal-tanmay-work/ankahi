import type { Lang, Phrase } from "./types";

export interface Health {
  ok: boolean;
  keys: { sarvam: boolean; llm: boolean };
  llmModel: string;
}

export class KeyNotSetError extends Error {}

async function call<T>(path: string, init: RequestInit, timeoutMs: number): Promise<T> {
  const res = await fetch(path, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  if (res.status === 503) throw new KeyNotSetError(path);
  if (!res.ok) throw new Error(`${path} failed: ${res.status}`);
  return (await res.json()) as T;
}

const json = (body: unknown): RequestInit => ({
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

export const getHealth = () => call<Health>("/api/health", {}, 8000);

export async function transcribe(wav: Blob): Promise<{ transcript: string; language: string | null }> {
  const form = new FormData();
  form.append("audio", wav, "question.wav");
  return call("/api/stt", { method: "POST", body: form }, 20000);
}

export const rank = (question: string, history: string[], phrases: Phrase[]) =>
  call<{ ranking: { id: string; p: number }[] }>(
    "/api/rank",
    json({ question, history, phrases: phrases.map(({ id, en, category }) => ({ id, en, category })) }),
    3500,
  );

export const translate = (text: string, to: Lang, style?: "hinglish") =>
  call<{ text: string }>("/api/translate", json({ text, to, ...(style ? { style } : {}) }), 6000);

export async function ttsAudio(text: string, lang: Lang, gender: string, voiceId?: string, verify = false): Promise<Blob> {
  return (await ttsAudioChecked(text, lang, gender, voiceId, verify)).blob;
}

/** Like ttsAudio, and says whether it came out in the patient's own voice (verified) or a stock voice. */
export async function ttsAudioChecked(text: string, lang: Lang, gender: string, voiceId?: string, verify = false): Promise<{ blob: Blob; own: boolean }> {
  const res = await fetch("/api/tts", { ...json({ text, lang, gender, voiceId, verify }), signal: AbortSignal.timeout(voiceId ? (verify ? 120000 : 35000) : 15000) });
  if (res.status === 503) throw new KeyNotSetError("/api/tts");
  if (!res.ok) throw new Error(`tts failed: ${res.status}`);
  return { blob: await res.blob(), own: res.headers.get("X-Ankahi-Voice") === "own" };
}

/** Creates the patient's own voice from a 10-15 s recording. Consent is required. */
export async function createVoice(audio: Blob, lang: Lang, name: string): Promise<{ voiceId: string; transcript: string }> {
  const form = new FormData();
  form.append("audio", audio, audio.type.includes("wav") ? "voice.wav" : "voice-note");
  form.append("lang", lang);
  form.append("name", name);
  form.append("consent", "yes");
  return call("/api/voice", { method: "POST", body: form }, 70000);
}

export const deleteVoice = (voiceId: string) => call<{ ok: boolean }>(`/api/voice/${voiceId}`, { method: "DELETE" }, 25000);
