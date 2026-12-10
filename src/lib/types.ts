export type Lang = "hi" | "en" | "ta";
export type Category = "needs" | "answers" | "people" | "feelings" | "body" | "urgent";

export interface Phrase {
  id: string;
  category: Category;
  urgent: boolean;
  mouth: string; // what the patient silently mouths (romanised Hindi)
  hi: string;
  en: string;
  ta: string;
}

/** One recorded utterance: a sequence of mouth-feature frames. */
export interface Example {
  phraseId: string;
  frames: number[][];
  by?: string;
}

export type Scores = Record<string, number>;

export interface Settings {
  patientLang: Lang;
  nurseLang: Lang;
  gender: "female" | "male";
  /** The patient's own cloned voice (Sarvam Instant Voice Cloning), if the family created one. */
  voiceId?: string;
  voiceName?: string;
}

export const LANG_LABEL: Record<Lang, string> = { en: "English", hi: "Hindi · हिन्दी", ta: "Tamil · தமிழ்" };
export const SPEECH_CODE: Record<Lang, string> = { hi: "hi-IN", en: "en-IN", ta: "ta-IN" };
