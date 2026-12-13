import type { Settings } from "./types";

const KEY = "ankahi-settings";
// Hindi, English and Hinglish first; the other nine languages are marked "coming soon" on Setup.
const DEFAULTS: Settings = { patientLang: "hi", nurseLang: "en", gender: "male" };

export function loadSettings(): Settings {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || "{}") };
  } catch {
    return DEFAULTS;
  }
}

export function saveSettings(s: Settings) {
  localStorage.setItem(KEY, JSON.stringify(s));
}
