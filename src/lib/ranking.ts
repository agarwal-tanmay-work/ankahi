import type { Phrase, Scores } from "./types";

const CATEGORY_WEIGHT: Record<Phrase["category"], number> = {
  urgent: 3,
  needs: 2,
  people: 1.5,
  feelings: 1,
  answers: 1,
  body: 0.5,
};

/** Used when there is no question, no Claude key, or the ranking call fails. */
export function defaultRanking(phrases: Phrase[]): Scores {
  const raw: Scores = {};
  for (const p of phrases) raw[p.id] = CATEGORY_WEIGHT[p.category];
  return normalise(raw);
}

export function normalise(s: Scores): Scores {
  const total = Object.values(s).reduce((a, b) => a + b, 0) || 1;
  const out: Scores = {};
  for (const [k, v] of Object.entries(s)) out[k] = v / total;
  return out;
}

/** Turns the LLM's [{id, p}] into scores; unknown or missing ids get a small floor. */
export function fromRanking(list: { id: string; p: number }[], phrases: Phrase[]): Scores {
  const out: Scores = {};
  for (const p of phrases) out[p.id] = 0.005;
  for (const r of list) if (r.id in out && Number.isFinite(r.p)) out[r.id] = Math.max(out[r.id], r.p);
  for (const p of phrases) if (p.urgent) out[p.id] = Math.max(out[p.id], 0.02);
  return normalise(out);
}

/** final = lip x context, over phrases that have lip scores. The question can raise an urgent
 *  phrase but never lower it: an emergency is, by definition, the answer nobody asked for. */
export function fuse(lip: Scores, context: Scores, urgent?: ReadonlySet<string>): Scores {
  const top = Math.max(0.005, ...Object.values(context));
  const out: Scores = {};
  for (const [id, p] of Object.entries(lip)) out[id] = p * (urgent?.has(id) ? top : (context[id] ?? 0.005));
  return normalise(out);
}

export function topN(s: Scores, n: number, skip: string[] = []): string[] {
  return Object.entries(s)
    .filter(([id]) => !skip.includes(id))
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([id]) => id);
}

export const DECIDE = { speakAbove: 0.85, leadBy: 0.2, urgentLip: 0.25 };

/** True when the top phrase is confident enough to speak without confirmation. */
export function isConfident(s: Scores): boolean {
  const vals = Object.values(s).sort((a, b) => b - a);
  return vals.length > 0 && vals[0] > DECIDE.speakAbove && vals[0] - (vals[1] ?? 0) >= DECIDE.leadBy;
}

/** Speak without asking only when the lips on their own and the lips x question agree on the
 *  same answer, it is clear, and it is not a bare "yes" or "no" (those always get a confirmation). */
export function mayAutoSpeak(lip: Scores, fused: Scores): boolean {
  const top = topN(fused, 1)[0];
  return !!top && topN(lip, 1)[0] === top && isConfident(fused) && top !== "yes" && top !== "no";
}

/** Urgent tripwire: an urgent phrase the lips point to (their top two, or at least 25%), whatever
 *  the question says. The nurse is alerted and that card is offered first. */
export function urgentFromLips(lip: Scores, urgent: ReadonlySet<string>): string | undefined {
  const top2 = topN(lip, 2);
  return [...urgent]
    .filter((id) => id in lip)
    .sort((a, b) => (lip[b] ?? 0) - (lip[a] ?? 0))
    .find((id) => top2.includes(id) || (lip[id] ?? 0) >= DECIDE.urgentLip);
}

/** Short replies to "Do you need something?" besides a need itself. A need is the likely answer, but
 *  "No", "I am okay", "Thank you" or "Yes" must stay among the choices, so the lips decide. */
const NEEDS_REPLIES = ["no", "yes", "okay", "thanks"];
/** Their weight as a share of one need's: needs still come first, but a clear "No" is never buried. */
const REPLY_SHARE = 0.8;

/** The nurse tapped a quick question ("Do you need something?", "Where does it hurt?"...): that group
 *  of answers is raised; urgent answers keep double weight. */
export function categoryRanking(cat: Phrase["category"], phrases: Phrase[]): Scores {
  const out: Scores = {};
  for (const p of phrases) out[p.id] = (p.category === cat ? 5 : 1) * (p.urgent ? 2 : 1);
  if (cat === "needs") for (const id of NEEDS_REPLIES) if (id in out) out[id] = 5 * REPLY_SHARE;
  return normalise(out);
}

// ---- offline fallback: understand common questions without any API key ----
// Romanised Hindi/Tamil, English and native script. Not perfect, but it means
// "Dard kahan hai?" offers body parts even when Claude is not configured.
const CATEGORY_WORDS: Partial<Record<Phrase["category"], string[]>> = {
  body: ["kahan", "kahaan", "kidhar", "where", "which part", "enge", "engey", "कहाँ", "कहां", "किधर", "எங்கே", "எங்க"],
  people: ["kaun", "kisko", "kise", "who", "whom", "call", "bulau", "bulaun", "yaar", "யார்", "कौन", "किसको", "किसे"],
  feelings: ["kaise", "kaisa", "kaisi", "how are", "how do you feel", "feeling", "eppadi", "எப்படி", "कैसे", "कैसा", "कैसी"],
  needs: ["chahiye", "need", "want", "venuma", "vendum", "venum", "कुछ", "चाहिए", "வேணுமா", "வேண்டுமா", "வேண்டும்"],
};
const ITEM_WORDS: Record<string, string[]> = {
  water: ["paani", "pani", "water", "thanni", "tanni", "தண்ணீர்", "தண்ணி", "पानी"],
  pain: ["dard", "pain", "hurt", "vali", "வலி", "दर्द"],
  bathroom: ["bathroom", "toilet", "washroom", "बाथरूम", "டாய்லெட்"],
  cold: ["thand", "thanda", "cold", "kulir", "ठंड", "குளிர்"],
  hot: ["garmi", "garam", "hot", "warm", "गर्मी", "சூடு"],
  sleep: ["sona", "sleep", "thoonga", "सोना", "தூங்க"],
  hungry: ["khana", "bhookh", "food", "hungry", "eat", "saapadu", "खाना", "भूख", "சாப்பாடு"],
  call_doctor: ["doctor", "डॉक्टर", "டாக்டர்"],
  call_nurse: ["nurse", "madad", "help", "नर्स", "मदद", "நர்ஸ்", "உதவி"],
  medicine: ["dawa", "dawai", "medicine", "tablet", "marundhu", "mathirai", "दवा", "दवाई", "மருந்து", "மாத்திரை"],
  fan: ["pankha", "fan", "पंखा", "ஃபேன்"],
  clean: ["saaf", "clean", "साफ", "சுத்தம்"],
  turn: ["karvat", "turn", "position", "करवट"],
  suction: ["suction", "सक्शन"],
};
// "How bad is the pain?" asks for a level: answer with the pain scale, not yes/no.
const PAIN_LEVEL_WORDS = ["kitna dard", "dard kitna", "how bad", "how much pain", "pain score", "कितना दर्द", "दर्द कितना", "எவ்வளவு வலி", "evvalavu vali"];
const PAIN_LEVELS = ["pain_mild", "pain_moderate", "severe_pain"];
const YES_NO = ["kya", "do you", "are you", "is it", "is there", "can you", "venuma", "vendumaa", "irukka", "क्या", "வேணுமா", "இருக்கா"];

/** True if the offline keyword lists (Hindi, Tamil, English) recognise anything in the question. */
export function understands(question: string): boolean {
  const q = ` ${question.toLowerCase()} `;
  const lists = [...Object.values(CATEGORY_WORDS), ...Object.values(ITEM_WORDS), PAIN_LEVEL_WORDS, YES_NO];
  return lists.some((words) => (words ?? []).some((w) => q.includes(w.toLowerCase())));
}

export function keywordRanking(question: string, phrases: Phrase[]): Scores {
  const q = ` ${question.toLowerCase()} `;
  const has = (words: string[]) => words.some((w) => q.includes(w.toLowerCase()));
  // A "where / who / how" question asks for a category; otherwise a named item
  // ("Thanni venuma?") makes it a yes/no question about that item.
  const wh = has(CATEGORY_WORDS.body!) || has(CATEGORY_WORDS.people!) || has(CATEGORY_WORDS.feelings!);
  const base = defaultRanking(phrases);
  if (has(PAIN_LEVEL_WORDS)) {
    // The three levels weigh the same: the question must not push towards "severe" (or "mild").
    const top = Math.max(...Object.values(base));
    const levels: Scores = {};
    for (const p of phrases) levels[p.id] = PAIN_LEVELS.includes(p.id) ? 60 * top : base[p.id];
    return normalise(levels);
  }
  const out: Scores = {};
  // A named item ("doctor", "paani") beats the general "need/want" category boost.
  const items = new Set(wh ? [] : phrases.filter((p) => ITEM_WORDS[p.id] && has(ITEM_WORDS[p.id])).map((p) => p.id));
  const matchedItem = items.size > 0;
  for (const p of phrases) {
    let s = base[p.id];
    if (has(CATEGORY_WORDS[p.category] ?? []) && !(matchedItem && p.category === "needs")) s *= 10;
    if (items.has(p.id)) s *= 40;
    out[p.id] = s;
  }
  // "Kya" is both "what" and the yes/no marker in Hindi: "Aapko kya chahiye?" (what do you need?)
  // names no item, so it asks for a need, not yes or no. "Kya aapko paani chahiye?" names one.
  const needsAsked = has(CATEGORY_WORDS.needs ?? []);
  if (!wh && needsAsked && !matchedItem) {
    const need = Math.max(...phrases.filter((p) => p.category === "needs").map((p) => out[p.id] ?? 0));
    for (const id of NEEDS_REPLIES) if (id in out) out[id] = Math.max(out[id], REPLY_SHARE * need);
  }
  if (!wh && (matchedItem || (has(YES_NO) && !needsAsked))) {
    const top = Math.max(...Object.values(out));
    // Yes and no weigh the same as the named item: the lips decide, never a leading question.
    if ("yes" in out) out.yes = top;
    if ("no" in out) out.no = top;
  }
  return normalise(out);
}
