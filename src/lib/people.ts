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
 *  everyone's except a guest's (a guest's examples never stand in for the patient's). */
export function examplesFor(all: Example[], who: string): Example[] {
  const mine = all.filter((x) => owner(x) === who);
  if (new Set(mine.map((x) => x.phraseId)).size >= 2) return mine;
  return all.filter((x) => owner(x) !== GUEST);
}

/** How many different phrases a set of examples covers. */
export const phrasesTaught = (ex: Example[]) => new Set(ex.map((x) => x.phraseId)).size;
