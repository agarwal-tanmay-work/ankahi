import type { Lang, Phrase } from "./types";

let cache: Phrase[] | null = null;

export async function loadPhrases(): Promise<Phrase[]> {
  if (!cache) cache = (await (await fetch("/phrases.json")).json()) as Phrase[];
  return cache;
}

export const textIn = (p: Phrase, lang: Lang) => p[lang];
