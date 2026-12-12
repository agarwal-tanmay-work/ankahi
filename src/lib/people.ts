// Whose lips the bedside reads. One device can hold several people's taught examples (the patient,
// a visitor trying Ankahi for 20 seconds): reading one face against another person's examples
// costs accuracy, so the bedside reads one person at a time.
import type { Example } from "./types";

/** Examples taught in "Try it with your own face" are saved under this name. */
export const GUEST = "Guest";

/** The answers a guest teaches: chosen because their lip shapes differ the most
 *  ("Paani" closes the lips, "Dard" never does, "Dhanyavaad" is long and has a "v"). */
export const GUEST_PHRASES = ["water", "pain", "thanks"];

const owner = (x: Example) => x.by ?? "";

/** The examples to read `who` with: theirs if they taught at least two phrases, otherwise
 *  everyone's except a guest's (a guest's examples never stand in for the patient's).
 *  Answers learned at the bedside count as theirs but never as taught, so a couple of confirmed
 *  answers can't shut out everyone else's examples. */
export function examplesFor(all: Example[], who: string): Example[] {
  const mine = all.filter((x) => owner(x) === who);
  if (new Set(mine.filter((x) => !x.learned).map((x) => x.phraseId)).size >= 2) return mine;
  return all.filter((x) => owner(x) !== GUEST);
}

/** Confirmed answers kept per person and phrase: enough to adapt to how this patient mouths it
 *  today, few enough that one wrong pick soon drops out. */
export const LEARNED_PER_PHRASE = 4;

/** A lip reading the patient confirmed (a blink or a tap on the right card) becomes one more example
 *  of that phrase, for that person. The oldest learned examples of the same phrase and person go
 *  beyond the cap; taught examples and everyone else's are never touched. */
export function withLearned(all: Example[], ex: Example, cap = LEARNED_PER_PHRASE): Example[] {
  const same = all.filter((x) => x.learned && owner(x) === owner(ex) && x.phraseId === ex.phraseId);
  const drop = new Set(same.slice(0, Math.max(0, same.length + 1 - cap)));
  return [...all.filter((x) => !drop.has(x)), { ...ex, learned: true }];
}

/** How many answers were learned at the bedside (confirmed lip readings). */
export const learnedCount = (ex: Example[]) => ex.filter((x) => x.learned).length;

/** How many different phrases a set of examples covers. */
export const phrasesTaught = (ex: Example[]) => new Set(ex.map((x) => x.phraseId)).size;
