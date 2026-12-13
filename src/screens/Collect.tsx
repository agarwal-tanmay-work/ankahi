// #/collect: records Ankahi's ready-made lip library, so a patient never has to train anything.
// Several people each mouth the 8 core answers 3 times. The takes are saved on this device (used at
// once by the simple bedside) and downloaded as a file that ships with the app for every device.
import { Download, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { FaceFrame } from "../lib/face";
import { motion, TUNING } from "../lib/lips";
import { loadPhrases } from "../lib/phrases";
import { addPersonalExample } from "../lib/store";
import type { Example, Phrase } from "../lib/types";
import { useFace } from "../lib/useFace";

/** The answers the simple bedside reads without any training: different lip shapes, the most needed. */
export const CORE = ["water", "pain", "yes", "no", "cant_breathe", "call_nurse", "bathroom", "thanks"];
/** Each answer is recorded in Hindi and in English, so a patient can mouth either (Hinglish). */
const EN_CUE: Record<string, string> = {
  water: "Water", pain: "Pain", yes: "Yes", no: "No", cant_breathe: "Can't breathe", call_nurse: "Nurse", bathroom: "Bathroom", thanks: "Thank you",
};
const TAKES = 3;
const COUNTDOWN_MS = 1500;
const CAPTURE_MS = 2500;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Keeps the mouthing plus 2 still frames each side (as Teach and training do). */
function trim(frames: number[][]): number[][] {
  const moving = (i: number) => i > 0 && motion(frames[i], frames[i - 1]) > TUNING.motionStart;
  let a = 1;
  while (a < frames.length && !moving(a)) a++;
  let b = frames.length - 1;
  while (b > a && !moving(b)) b--;
  return frames.slice(Math.max(0, a - 2), Math.min(frames.length, b + 3));
}

export function Collect() {
  const [phrases, setPhrases] = useState<Phrase[]>([]);
  const [name, setName] = useState("");
  const [cue, setCue] = useState<{ word: string; hi: string; phase: "ready" | "now" } | null>(null);
  const [progress, setProgress] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string[]>([]);
  const capture = useRef<number[][] | null>(null);
  const faceSeen = useRef(false);
  useEffect(() => void loadPhrases().then(setPhrases), []);

  const { videoRef, state } = useFace((f: FaceFrame) => {
    faceSeen.current = f.found;
    if (f.found && capture.current && f.feat.length) capture.current.push(f.feat);
  });

  const run = async () => {
    const who = name.trim();
    if (!who || busy) return;
    setBusy(true);
    const takes: Example[] = [];
    const list = (CORE.map((id) => phrases.find((p) => p.id === id)).filter(Boolean) as Phrase[]).flatMap((p) => {
      const en = EN_CUE[p.id] ?? p.en;
      const ways = [{ p, word: p.mouth, hint: p.hi, variant: "hi" }];
      if (en.toLowerCase() !== p.mouth.toLowerCase()) ways.push({ p, word: en, hint: "English", variant: "en" });
      return ways;
    });
    let n = 0;
    try {
      for (const { p, word, hint, variant } of list) {
        let got = 0;
        for (let attempt = 0; got < TAKES && attempt < TAKES + 2; attempt++) {
          setProgress(`${n + 1} of ${list.length * TAKES}`);
          setCue({ word, hi: hint, phase: "ready" });
          await wait(COUNTDOWN_MS);
          setCue({ word, hi: hint, phase: "now" });
          capture.current = [];
          await wait(CAPTURE_MS);
          const frames = trim(capture.current ?? []);
          capture.current = null;
          if (frames.length >= 8 && faceSeen.current) {
            takes.push({ phraseId: p.id, frames, by: `starter:${who}`, variant });
            got++;
            n++;
          } else {
            setProgress("Didn't see the lips move: once more, a little bigger");
            await wait(900);
          }
        }
      }
      // On this device straight away, and as a file to ship with the app.
      for (const t of takes) await addPersonalExample(t);
      const blob = new Blob([JSON.stringify(takes)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `ankahi-starter-${who.replace(/\W+/g, "-")}-${Date.now()}.json`;
      a.click();
      setDone((d) => [...d, `${who}: ${takes.length} takes`]);
      setName("");
    } finally {
      setCue(null);
      setProgress("");
      setBusy(false);
    }
  };

  return (
    <div className="collect">
      <h1>Record the ready-made lip library</h1>
      <p className="muted">
        For the team, once, before the demo, so the patient never has to train anything. Each person mouths 8 answers in Hindi and in
        English, 3 times each, silently (about 4 minutes). Face the camera with light on your face.
      </p>
      <div className="collect-stage">
        <div className="collect-cam">
          <video ref={videoRef} playsInline muted />
          {state === "denied" && <p>Camera blocked: allow it in the address bar.</p>}
        </div>
        <div className={`collect-cue ${cue?.phase ?? ""}`}>
          {cue ? (
            <>
              <span className="collect-step">{cue.phase === "ready" ? "Get ready…" : "Mouth it now, no sound"}</span>
              <span className="collect-word">{cue.word}</span>
              <span className="collect-hi" lang="hi">{cue.hi}</span>
              <span className="muted">{progress}</span>
            </>
          ) : (
            <form className="collect-form" onSubmit={(ev) => { ev.preventDefault(); void run(); }}>
              <label className="field">
                <span>Your name</span>
                <input value={name} onChange={(ev) => setName(ev.target.value)} placeholder="e.g. Tanmay" maxLength={30} />
              </label>
              <button className="btn lg" disabled={!name.trim() || busy || !phrases.length}>
                <Play aria-hidden="true" /> Start
              </button>
            </form>
          )}
        </div>
      </div>
      {done.length > 0 && (
        <div className="collect-done">
          <p><Download aria-hidden="true" width={16} height={16} /> Saved on this device and downloaded: {done.join(" · ")}</p>
          <p className="muted small">Next person: type your name and press Start. The more different faces, the better it reads a new patient.</p>
        </div>
      )}
    </div>
  );
}
