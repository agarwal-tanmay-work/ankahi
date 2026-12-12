// Maps a whispered or typed sentence to a phrase in the phrase bank when it
// clearly means the same thing. A match is spoken with the pre-generated
// voice in the nurse's language (instant, offline, no translation call).
import { LANGS, type Phrase } from "./types";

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

/** Best phrase for this text across all languages and romanised Hindi, or null. */
export function matchPhrase(text: string, phrases: Phrase[]): { phrase: Phrase; score: number } | null {
  let best: { phrase: Phrase; score: number } | null = null;
  for (const p of phrases) {
    for (const candidate of [...LANGS.map((l) => p[l]), p.mouth]) {
      const score = similarity(text, candidate);
      if (!best || score > best.score) best = { phrase: p, score };
    }
  }
  if (best && best.score >= MATCH_THRESHOLD) return best;
  return keyWordMatch(text, phrases);
}

// "mujhe paani chahiye", "i need some water": a short sentence that contains a
// phrase's key words. Skipped when the sentence is negated ("paani nahi chahiye").
// Whole words only (after norm() removes apostrophes, "don't" becomes "don t").
const NEGATION = new Set(["nahi", "nahin", "nai", "mat", "not", "don", "dont", "no", "never", "नहीं", "मत", "வேண்டாம்", "இல்லை"]);
const FILLER = new Set(["i", "a", "the", "some", "please", "me", "my", "is", "am", "mujhe", "mera", "meri", "hai", "ho", "chahiye", "enakku", "எனக்கு", "मुझे", "है", "चाहिए"]);

function keyWordMatch(text: string, phrases: Phrase[]): { phrase: Phrase; score: number } | null {
  const t = norm(text);
  const words = t.split(" ");
  if (!t || words.length > 6 || words.some((w) => NEGATION.has(w))) return null;
  const hits: Phrase[] = [];
  for (const p of phrases) {
    if (p.id === "no" || p.id === "dont_know") continue; // these are negative by nature
    const cue = norm(p.mouth);
    const enKey = norm(p.en).split(" ").filter((w) => !FILLER.has(w));
    const cueHit = cue.split(" ").every((w) => words.includes(w));
    const enHit = enKey.length > 0 && enKey.every((w) => words.includes(w));
    if (cueHit || enHit) hits.push(p);
  }
  return hits.length === 1 ? { phrase: hits[0], score: MATCH_THRESHOLD } : null; // ambiguous -> no match
}

/** Words that make any free text urgent (breathing, chest pain, bleeding, choking, help), in all 11 languages. */
const URGENT_WORDS = [
  "saans", "sans ", "साँस", "सांस", "श्वास", "breath", "choking", "choke", "மூச்சு", "ಉಸಿರ", "ఊపిరి", "శ్వాస", "ശ്വാസ", "শ্বাস", "ਸਾਹ", "ଶ୍ୱାସ", "નિશ્વાસ", "શ્વાસ",
  "chest pain", "seene", "सीने", "छाती", "நெஞ்சு", "ಎದೆ", "ఛాతీ", "നെഞ്ച", "বুকে", "ਛਾਤੀ", "ଛାତି", "છાતી",
  "khoon", "खून", "blood", "bleed", "ரத்த", "ರಕ್ತ", "రక్త", "രക്ത", "রক্ত", "ਖੂਨ", "ରକ୍ତ", "લોહી",
  "ghut", "घुट", "madad", "मदद", "bachao", "बचाओ", "help",
];
export function soundsUrgent(text: string): boolean {
  const t = ` ${text.toLowerCase()} `;
  return URGENT_WORDS.some((w) => t.includes(w));
}
