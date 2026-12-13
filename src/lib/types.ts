/** Indian languages Ankahi speaks (the 11 that Sarvam's speech, voice and translation models cover). */
export const LANGS = ["en", "hi", "ta", "ml", "te", "kn", "bn", "mr", "gu", "pa", "od"] as const;
export type Lang = (typeof LANGS)[number];
export type Category = "needs" | "answers" | "people" | "feelings" | "body" | "urgent";

/** A phrase in every language (hi, en and ta written by us; the others by Sarvam translation, checked by back-translation). */
export interface Phrase extends Record<Lang, string> {
  id: string;
  category: Category;
  urgent: boolean;
  mouth: string; // what a Hindi-speaking patient silently mouths (romanised); others mouth the phrase in their language
  /** Calls the nurse ("Help! Call the nurse", suction...): an alert below urgent. */
  call?: boolean;
}

/** One recorded utterance: a sequence of mouth-feature frames. */
export interface Example {
  phraseId: string;
  frames: number[][];
  by?: string;
  /** Not taught on the Teach screen: a lip reading the patient confirmed at the bedside. */
  learned?: boolean;
  /** How it was mouthed when one answer has several ways ("hi": "Paani", "en": "Water"). */
  variant?: string;
}

export type Scores = Record<string, number>;

export interface Settings {
  patientLang: Lang;
  nurseLang: Lang;
  gender: "female" | "male";
  /** Shown on the nurse's phone with every message, e.g. "Bed 4 · Raju". */
  bedName?: string;
  /** The patient's own cloned voice (Sarvam Instant Voice Cloning), if the family created one. */
  voiceId?: string;
  voiceName?: string;
  /** Hindi written and spoken as Hinglish (Roman letters, everyday English words mixed in). */
  patientHinglish?: boolean;
  nurseHinglish?: boolean;
}

export const LANG_LABEL: Record<Lang, string> = {
  en: "English",
  hi: "Hindi · हिन्दी",
  ta: "Tamil · தமிழ்",
  ml: "Malayalam · മലയാളം",
  te: "Telugu · తెలుగు",
  kn: "Kannada · ಕನ್ನಡ",
  bn: "Bengali · বাংলা",
  mr: "Marathi · मराठी",
  gu: "Gujarati · ગુજરાતી",
  pa: "Punjabi · ਪੰਜਾਬੀ",
  od: "Odia · ଓଡ଼ିଆ",
};
/** BCP-47 tags for the browser's own speech (Odia is "or"; Sarvam's API calls it "od-IN"). */
export const SPEECH_CODE: Record<Lang, string> = Object.fromEntries(LANGS.map((l) => [l, l === "od" ? "or-IN" : `${l}-IN`])) as Record<Lang, string>;
