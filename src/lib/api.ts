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

export const getHealth = () => call<Health>("/api/health", {}, 3000);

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

export const translate = (text: string, to: Lang) =>
  call<{ text: string }>("/api/translate", json({ text, to }), 5000);

export async function ttsAudio(text: string, lang: Lang, gender: string): Promise<Blob> {
  const res = await fetch("/api/tts", { ...json({ text, lang, gender }), signal: AbortSignal.timeout(15000) });
  if (res.status === 503) throw new KeyNotSetError("/api/tts");
  if (!res.ok) throw new Error(`tts failed: ${res.status}`);
  return res.blob();
}
