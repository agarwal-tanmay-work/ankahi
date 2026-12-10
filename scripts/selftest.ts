// Self-test for the logic that turns words, lips and blinks into answers.
// Run: npx tsx scripts/selftest.ts   (exits 1 if anything fails)
import { readFileSync } from "node:fs";
import { BlinkDetector } from "../src/lib/blink";
import { classify, Segmenter } from "../src/lib/lips";
import { matchPhrase } from "../src/lib/match";
import { CATEGORY_LABEL, ELSE_LABEL, READ_ALOUD, REPLIES } from "../src/lib/i18n";
import { fuse, isConfident, keywordRanking, topN, understands } from "../src/lib/ranking";
import { LANGS, type Lang, type Phrase } from "../src/lib/types";

const phrases: Phrase[] = JSON.parse(readFileSync("public/phrases.json", "utf8"));
let pass = 0;
let fail = 0;
const check = (name: string, ok: boolean, detail = "") => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
};

// 0. Every patient-facing text exists in all 11 languages, in that language's own script
//    (so a missing translation can never silently fall back to English).
const SCRIPT: Record<Lang, RegExp> = {
  en: /[A-Za-z]/, hi: /[\u0900-\u097F]/, mr: /[\u0900-\u097F]/, bn: /[\u0980-\u09FF]/, pa: /[\u0A00-\u0A7F]/,
  gu: /[\u0A80-\u0AFF]/, od: /[\u0B00-\u0B7F]/, ta: /[\u0B80-\u0BFF]/, te: /[\u0C00-\u0C7F]/, kn: /[\u0C80-\u0CFF]/,
  ml: /[\u0D00-\u0D7F]/,
};
const texts: [string, Record<Lang, string>][] = [
  ...phrases.map((p) => [`phrase ${p.id}`, p] as [string, Record<Lang, string>]),
  ["else label", ELSE_LABEL],
  ...Object.entries(CATEGORY_LABEL).map(([c, t]) => [`category ${c}`, t] as [string, Record<Lang, string>]),
  ...REPLIES.map((r) => [`reply ${r.id}`, r.text] as [string, Record<Lang, string>]),
  ["read-aloud paragraph", READ_ALOUD],
];
// ...and no letters from another Indian script mixed in (machine translation did that twice).
const INDIC = /[\u0900-\u0DFF]/g;
const pure = (l: Lang, text: string) => (text.match(INDIC) ?? []).every((ch) => SCRIPT[l].test(ch) || /[\u0964\u0965]/.test(ch));
let scriptOk = 0;
for (const [name, t] of texts) {
  for (const l of LANGS) {
    if (t[l]?.trim() && SCRIPT[l].test(t[l]) && pure(l, t[l])) scriptOk++;
    else check(`${name} in ${l}`, false, JSON.stringify(t[l] ?? null));
  }
}
check("every phrase, label and reply in all 11 languages, each in its own script", scriptOk === texts.length * LANGS.length, `${scriptOk}/${texts.length * LANGS.length}`);
check("the offline ranker knows a Hindi question", understands("Paani chahiye?"));
check("a Malayalam question is sent for translation first", !understands("നിങ്ങൾക്ക് വെള്ളം വേണോ?"));

// 1. Whisper / Wispr Flow text -> phrase (every phrase in every language, plus real-world variants)
for (const p of phrases) {
  for (const lang of LANGS) {
    const m = matchPhrase(p[lang], phrases);
    if (m?.phrase.id !== p.id) check(`match ${p.id}/${lang}`, false, `got ${m?.phrase.id}`);
    else pass++;
  }
}
const variants: [string, string | null][] = [
  ["मुझे पानी चाहिए।", "water"], // Sarvam adds the danda
  ["I need water.", "water"],
  ["i need some water", "water"],
  ["mujhe paani chahiye", "water"],
  ["Paani", "water"],
  ["எனக்கு தண்ணீர் வேண்டும்.", "water"],
  ["Haan", "yes"],
  ["हाँ", "yes"],
  ["Nahin", "no"],
  ["I can't breathe!", "cant_breathe"],
  ["Call the doctor", "call_doctor"],
  ["paani nahi chahiye", null], // negated: must NOT say "I need water"
  ["I don't need water", null],
  ["mujhe dard ho raha hai", "pain"],
  ["doctor", "call_doctor"],
  ["dawa", "medicine"],
  ["please call the nurse", "call_nurse"],
  ["the weather is nice today", null], // free text must not be forced onto a phrase
  ["मुझे गले में दर्द है", null], // goes to translation instead
];
for (const [text, want] of variants) {
  const got = matchPhrase(text, phrases)?.phrase.id ?? null;
  check(`whisper "${text}" -> ${want}`, got === want, `got ${got}`);
}

// 2. Nurse's question -> likely answers (offline keyword ranking; Sarvam returns native script)
const questions: [string, string[]][] = [
  ["Dard kahan ho raha hai?", ["head", "throat", "chest"]],
  ["दर्द कहाँ हो रहा है?", ["head", "throat", "chest"]],
  ["क्या आपको पानी चाहिए?", ["yes", "no", "water"]],
  ["Thanni venuma?", ["yes", "no", "water"]],
  ["தண்ணீர் வேணுமா?", ["yes", "no", "water"]],
  ["Kisko bulau?", ["call_nurse", "call_family", "call_doctor"]],
  ["Dawai chahiye?", ["yes", "no", "medicine"]],
  ["Do you need the doctor?", ["yes", "no", "call_doctor"]],
  ["Dard kitna hai?", ["pain_mild", "pain_moderate", "severe_pain"]],
  ["How bad is the pain?", ["pain_mild", "pain_moderate", "severe_pain"]],
];
for (const [q, want] of questions) {
  const got = topN(keywordRanking(q, phrases), 3);
  check(`question "${q}"`, want.every((w) => got.includes(w)), `top3 ${got.join(", ")}`);
}

// 3. Blinks: normal blink ignored, 0.6 s blink selects, two long blinks = undo
{
  const open = { eyeBlinkLeft: 0.05, eyeBlinkRight: 0.05 };
  const shut = { eyeBlinkLeft: 0.9, eyeBlinkRight: 0.9 };
  const run = (pattern: [Record<string, number>, number][]) => {
    const b = new BlinkDetector();
    const events: string[] = [];
    let t = 0;
    for (const [state, ms] of pattern)
      for (let i = 0; i < ms; i += 33) {
        const e = b.push(state, (t += 33));
        if (e) events.push(e);
      }
    return events;
  };
  check("normal 200 ms blink ignored", run([[open, 500], [shut, 200], [open, 500]]).length === 0);
  check("one eye closed ignored", run([[open, 300], [{ eyeBlinkLeft: 0.9, eyeBlinkRight: 0.1 }, 900], [open, 300]]).length === 0);
  check("0.6 s blink selects once", run([[open, 300], [shut, 600], [open, 300]]).join() === "long");
  check("eyes kept shut 3 s selects only once", run([[open, 300], [shut, 3000], [open, 300]]).join() === "long");
  check("two long blinks within 2 s = undo", run([[open, 300], [shut, 600], [open, 400], [shut, 600], [open, 300]]).join() === "long,double");
}

// 4. Lip segmenter + DTW + fusion on synthetic mouth movements
{
  const dims = 30;
  const shape = (k: number, n: number) =>
    Array.from({ length: n }, (_, i) => Array.from({ length: dims }, (_, d) => 0.5 * Math.sin((i / n) * Math.PI) * Math.cos(k * d + i * 0.1 * k)));
  const still = () => Array.from({ length: dims }, () => 0);
  const seg = new Segmenter();
  let t = 0;
  let out: number[][] | null = null;
  for (let i = 0; i < 20; i++) seg.push(still(), (t += 33)); // rest
  for (const f of shape(1, 25)) out = seg.push(f, (t += 33)) ?? out; // mouth a word
  for (let i = 0; i < 25 && !out; i++) out = seg.push(still(), (t += 33)); // rest -> segment ends
  check("segmenter finds the mouthed word", !!out && out.length >= 20, `frames ${out?.length}`);
  // 25 frames of movement + 2 still frames either side; the 550 ms of stillness that ends it is dropped
  check("segment keeps only the movement", !!out && out.length <= 30, `frames ${out?.length}`);
  // a twitch (about 100 ms of movement) before or instead of a word is not read as an answer
  const twitch = new Segmenter();
  let tw: number[][] | null = null;
  let tt = 0;
  for (let i = 0; i < 20; i++) twitch.push(still(), (tt += 33));
  for (const f of shape(2, 25).slice(10, 13)) tw = twitch.push(f, (tt += 33)) ?? tw;
  for (let i = 0; i < 30; i++) tw = twitch.push(still(), (tt += 33)) ?? tw;
  check("a twitch is not read as a word", tw === null, `frames ${tw?.length}`);
  // lips start, hold a shape for 200 ms, then mouth the phrase: still one segment (the old start rule missed these)
  const hold = new Segmenter();
  let hs: number[][] | null = null;
  let th = 0;
  const word = shape(3, 30);
  for (let i = 0; i < 20; i++) hold.push(still(), (th += 33));
  for (const f of word.slice(1, 3)) hs = hold.push(f, (th += 33)) ?? hs;
  for (let i = 0; i < 6; i++) hs = hold.push(word[2], (th += 33)) ?? hs;
  for (const f of word.slice(3)) hs = hold.push(f, (th += 33)) ?? hs;
  for (let i = 0; i < 25 && !hs; i++) hs = hold.push(still(), (th += 33));
  check("a pause as the lips start does not lose the phrase", !!hs && hs.length >= 25, `frames ${hs?.length}`);
  // talking that never pauses does not start a segment mid-sentence
  const talk = new Segmenter();
  let ts: number[][] | null = null;
  let tk = 0;
  for (const f of [...shape(4, 40), ...shape(5, 40)]) ts = talk.push(f, (tk += 33)) ?? ts;
  check("continuous talking does not start a segment", ts === null, `frames ${ts?.length}`);
  const examples = [1, 2, 3].flatMap((k) => [0, 1, 2].map(() => ({ phraseId: ["water", "yes", "pain"][k - 1], frames: shape(k, 22 + Math.round(Math.random() * 6)) })));
  const lip = classify(out ?? [], examples);
  check("DTW picks the right phrase", topN(lip, 1)[0] === "water", JSON.stringify(Object.fromEntries(Object.entries(lip).map(([k, v]) => [k, v.toFixed(2)]))));
  const ctx = keywordRanking("Paani chahiye?", phrases);
  check("lips x question is confident", isConfident(fuse(lip, ctx)));
  // talking with no answer window: nothing should come out of a single still frame stream
  const quiet = new Segmenter();
  let any = false;
  for (let i = 0; i < 100; i++) any = !!quiet.push(still(), i * 33) || any;
  check("still face never produces a segment", !any);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
