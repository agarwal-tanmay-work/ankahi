import type { Settings } from "./types";

const KEY = "ankahi-settings";
const DEFAULTS: Settings = { patientLang: "hi", nurseLang: "ta", gender: "male" };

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
