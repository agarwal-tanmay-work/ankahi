// All secrets come from environment variables. Nothing here is required:
// without keys the app still starts and the features that need them answer
// with { error: "key_not_set" } so the UI can show "key not set".
export const config = {
  port: Number(process.env.PORT ?? 8080),
  sarvamKey: process.env.SARVAM_API_KEY?.trim() || "",
  sarvamSttModel: process.env.SARVAM_STT_MODEL || "saarika:v2.5",
  // bulbul:v3 speakers (v2 was retired in Nov 2026). Change in .env if Sarvam renames them.
  sarvamMaleVoice: process.env.SARVAM_MALE_VOICE ?? "rahul",
  sarvamFemaleVoice: process.env.SARVAM_FEMALE_VOICE ?? "priya",
  sarvamTtsModel: process.env.SARVAM_TTS_MODEL || "bulbul:v3",
  anthropicKey: process.env.ANTHROPIC_API_KEY?.trim() || "",
  llmModel: process.env.ANKAHI_LLM_MODEL || "claude-opus-5-5",
};

export const LANG_NAMES: Record<string, string> = {
  en: "English", hi: "Hindi", ta: "Tamil", ml: "Malayalam", te: "Telugu", kn: "Kannada",
  bn: "Bengali", mr: "Marathi", gu: "Gujarati", pa: "Punjabi", od: "Odia",
};
/** Sarvam language codes (speech-to-text, voices, translation all cover these 11). */
export const LANG_CODES: Record<string, string> = Object.fromEntries(Object.keys(LANG_NAMES).map((l) => [l, `${l}-IN`]));

export const keyNotSet = (feature: string) => ({
  error: "key_not_set",
  message: `${feature} needs an API key that is not set on this server.`,
});
