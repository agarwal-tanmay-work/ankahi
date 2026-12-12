// Personal lip examples and cached voice audio live in IndexedDB, on the
// device only. Nothing about the patient's face is ever uploaded.
import { createStore, del, get, keys, set } from "idb-keyval";
import type { Example } from "./types";

const db = createStore("ankahi", "kv");
const EXAMPLES = "examples";

export async function getPersonalExamples(): Promise<Example[]> {
  return ((await get(EXAMPLES, db)) as Example[] | undefined) ?? [];
}

export async function addPersonalExample(e: Example) {
  const all = await getPersonalExamples();
  all.push(e);
  await set(EXAMPLES, all, db);
}

export async function replacePersonalExamples(all: Example[]) {
  await set(EXAMPLES, all, db);
}

let starter: Example[] | null = null;
export async function getStarterExamples(): Promise<Example[]> {
  if (!starter) {
    try {
      // Other people's examples: marked so the patient's own examples count double.
      starter = ((await (await fetch("/starter-examples.json")).json()) as Example[]).map((e) => ({ ...e, by: "starter" }));
    } catch {
      starter = [];
    }
  }
  return starter;
}

/** Personal examples first: they match this patient's face best. */
export async function getAllExamples(): Promise<Example[]> {
  return [...(await getPersonalExamples()), ...(await getStarterExamples())];
}

export async function getAudio(key: string): Promise<Blob | undefined> {
  return get(`audio:${key}`, db);
}
export async function putAudio(key: string, blob: Blob) {
  await set(`audio:${key}`, blob, db);
}

/** Removes every cached answer whose key mentions this text (e.g. a deleted voice's id). */
export async function purgeAudio(fragment: string): Promise<void> {
  const all = await keys(db);
  await Promise.all(all.filter((k) => String(k).includes(fragment)).map((k) => del(k, db)));
}
