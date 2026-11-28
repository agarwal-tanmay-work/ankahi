// Maps a whispered or typed sentence to a phrase in the phrase bank when it
// clearly means the same thing. A match is spoken with the pre-generated
// voice in the nurse's language (instant, offline, no translation call).
import type { Phrase } from "./types";

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFC")
    .replace(/[.,!?।"'“”‘’()\-:;]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = tmp;
    }
  }
  return prev[b.length];
}

/** 0..1, where 1 means the same text. */
export function similarity(a: string, b: string): number {
  const x = norm(a);
  const y = norm(b);
  if (!x || !y) return 0;
  return 1 - levenshtein(x, y) / Math.max(x.length, y.length);
}

export const MATCH_THRESHOLD = 0.75;

/** Best phrase for this text across Hindi, English, Tamil and romanised Hindi, or null. */
export function matchPhrase(text: string, phrases: Phrase[]): { phrase: Phrase; score: number } | null {
  let best: { phrase: Phrase; score: number } | null = null;
  for (const p of phrases) {
    for (const candidate of [p.hi, p.en, p.ta, p.mouth]) {
      const score = similarity(text, candidate);
      if (!best || score > best.score) best = { phrase: p, score };
    }
  }
  return best && best.score >= MATCH_THRESHOLD ? best : null;
}
