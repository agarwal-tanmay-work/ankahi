import type { Lang } from "./types";

/** Unicode block of each language's script (Hindi and Marathi share Devanagari). */
export const SCRIPT: Record<Lang, RegExp> = {
  en: /[A-Za-z]/,
  hi: /[ऀ-ॿ]/,
  mr: /[ऀ-ॿ]/,
  bn: /[ঀ-৿]/,
  pa: /[਀-੿]/,
  gu: /[઀-૿]/,
  od: /[଀-୿]/,
  ta: /[஀-௿]/,
  te: /[ఀ-౿]/,
  kn: /[ಀ-೿]/,
  ml: /[ഀ-ൿ]/,
};

/** True if the text is already written in this language's script (so the reader needs no translation). */
export const writtenIn = (text: string, lang: Lang) => SCRIPT[lang].test(text) && (lang !== "en" || !/[ऀ-෿]/.test(text));
