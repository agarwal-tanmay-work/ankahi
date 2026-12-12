// Speaking out loud. Order of preference:
//  1. cached audio for this phrase/language/voice (instant, offline)
//  2. Sarvam text-to-speech via /api/tts (natural Indian voices), then cached
//  3. the browser's built-in speechSynthesis (works with no key, no internet)
import { KeyNotSetError, ttsAudio, ttsAudioChecked } from "./api";
import { loadSettings } from "./settings";
import { getAudio, putAudio } from "./store";
import { SPEECH_CODE, type Lang } from "./types";

let unlocked = false;
let ttsAvailable = true;
let current: HTMLAudioElement | null = null;

/** Browsers block sound until the user taps something. Call this from a click. */
export function unlockAudio() {
  if (unlocked) return;
  unlocked = true;
  const a = new Audio();
  a.src = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=";
  a.play().catch(() => {});
  if ("speechSynthesis" in window) window.speechSynthesis.speak(new SpeechSynthesisUtterance(""));
}

function playBlob(blob: Blob): Promise<void> {
  return new Promise((resolve) => {
    current?.pause();
    const url = URL.createObjectURL(blob);
    const a = new Audio(url);
    current = a;
    a.onended = a.onerror = () => {
      URL.revokeObjectURL(url);
      resolve();
    };
    a.play().catch(() => resolve());
  });
}

function speakBrowser(text: string, lang: Lang, rate = 1): Promise<void> {
  return new Promise((resolve) => {
    if (!("speechSynthesis" in window)) return resolve();
    const synth = window.speechSynthesis;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = SPEECH_CODE[lang];
    const voice = synth.getVoices().find((v) => v.lang.toLowerCase().startsWith(lang));
    if (voice) u.voice = voice;
    u.rate = rate;
    u.onend = u.onerror = () => resolve();
    synth.speak(u);
  });
}

/** Speak text aloud. cacheKey lets fixed phrases be reused without another API call. */
export async function speak(text: string, lang: Lang, gender: string, cacheKey?: string, opts: { ownVoice?: boolean } = {}): Promise<void> {
  // The patient's own (cloned) voice is for the patient's words only, never for the nurse's replies.
  const voiceId = opts.ownVoice === false ? undefined : loadSettings().voiceId;
  const key = cacheKey ? `${cacheKey}:${lang}:${voiceId ?? gender}` : undefined;
  if (key) {
    const cached = await getAudio(key);
    if (cached) return playBlob(cached);
  }
  if (ttsAvailable) {
    try {
      // In the patient's own voice, every take is checked by speech recognition before it is played or kept.
      const blob = await ttsAudio(text, lang, gender, voiceId, !!voiceId);
      if (key) await putAudio(key, blob);
      return playBlob(blob);
    } catch (err) {
      if (err instanceof KeyNotSetError) ttsAvailable = false;
    }
  }
  return speakBrowser(text, lang);
}

/** Quiet prompts to the patient (e.g. "The nurse is asking where it hurts"). */
export function speakSoft(text: string, lang: Lang) {
  return speakBrowser(text, lang, 0.95);
}

// One shared audio engine for alert sounds, resumed on the first tap (phones start it suspended).
let alertCtx: AudioContext | null = null;
const alertAudio = () => {
  alertCtx ??= new AudioContext();
  if (alertCtx.state === "suspended") void alertCtx.resume();
  return alertCtx;
};
if (typeof window !== "undefined") {
  const unlock = () => {
    alertAudio();
    window.removeEventListener("pointerdown", unlock);
  };
  window.addEventListener("pointerdown", unlock);
}
/** True once alert sounds can play (a phone allows sound only after the first tap). */
export const alertSoundOn = () => alertCtx?.state === "running";

/** Alert sounds: "urgent" (three high, loud beeps), "call" (two), "soft" (one gentle tone for an ordinary answer). */
export function chime(kind: "urgent" | "call" | "soft" = "call") {
  const ctx = alertAudio();
  const notes = kind === "urgent" ? [988, 784, 988] : kind === "call" ? [880, 660] : [660];
  const gain = kind === "urgent" ? 0.35 : kind === "call" ? 0.22 : 0.12;
  notes.forEach((f, i) => {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.value = f;
    o.connect(g);
    g.connect(ctx.destination);
    const t = ctx.currentTime + i * 0.22;
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    o.start(t);
    o.stop(t + 0.2);
  });
}

/**
 * Pre-renders phrases in the current voice (the patient's own, if set) and caches them on the
 * device, so bedside playback is instant and keeps working offline. Keys match speak()'s.
 */
export async function prepareAudio(
  items: { key: string; text: string }[],
  lang: Lang,
  gender: string,
  onProgress?: (done: number, total: number) => void,
): Promise<{ failed: number; stock: number }> {
  const voiceId = loadSettings().voiceId;
  let done = 0;
  let failed = 0;
  let stock = 0; // answers that never passed the check in the patient's voice, so a stock voice says them
  for (const it of items) {
    const key = `${it.key}:${lang}:${voiceId ?? gender}`;
    if (!(await getAudio(key))) {
      try {
        const r = await ttsAudioChecked(it.text, lang, gender, voiceId, true);
        if (voiceId && !r.own) stock++;
        await putAudio(key, r.blob);
      } catch {
        failed++;
      }
    }
    onProgress?.(++done, items.length);
  }
  return { failed, stock };
}
