// #/collect: records Ankahi's ready-made lip library, so a patient never has to train anything.
// Several people each mouth every answer (54) twice, as a short English word. The takes are saved on this device (used at
// once by the simple bedside) and downloaded as a file that ships with the app for every device.
import { Download, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { FaceFrame } from "../lib/face";
import { Segmenter } from "../lib/lips";
import { loadPhrases } from "../lib/phrases";
import { getPersonalExamples, replacePersonalExamples } from "../lib/store";
import type { Example, Phrase } from "../lib/types";
import { useFace } from "../lib/useFace";

/** What the patient mouths for each answer: one short English word or two. English words read about
 *  twice as well on the lips as the short Hindi ones (scripts/tune-library.ts), and Hindi speakers use
 *  them every day (Hinglish). Every answer in the phrase bank, most needed first. */
export const LIP_WORD: Record<string, string> = {
  water: "Water", pain: "Pain", cant_breathe: "Can't breathe", call_nurse: "Nurse", call_doctor: "Doctor", bathroom: "Bathroom",
  yes: "Yes", no: "No", thanks: "Thank you", medicine: "Medicine", suction: "Suction", urine: "Urine", hungry: "Hungry",
  sleep: "Sleep", cold: "Cold", hot: "Hot", blanket: "Blanket", turn: "Turn me", bed_up: "Bed up", fan: "Fan", light: "Light",
  clean: "Clean me", wet: "Wet", nausea: "Vomit", dizzy: "Dizzy", itchy: "Itching", dry_mouth: "Dry mouth", saliva: "Saliva",
  severe_pain: "Very bad pain", chest_pain: "Chest pain", bleeding: "Bleeding", tube: "Tube", pain_mild: "Little pain",
  pain_moderate: "Lot of pain", head: "Head", throat: "Throat", chest: "Chest", stomach: "Stomach", back: "Back", hand: "Hand",
  leg: "Leg", neck: "Neck", call_family: "Family", scared: "Scared", okay: "I'm okay", cant_sleep: "Can't sleep", go_home: "Go home",
  phone: "Phone", glasses: "Glasses", time: "What time", dont_know: "Don't know", repeat: "Again", stop: "Stop", voice_back: "My voice",
};
/** Every answer, in this order: recorded for the library, and listed under "show all". */
export const CORE = Object.keys(LIP_WORD);
/** The answers the lips read without training: the 16 the team's recordings tell apart best
 *  (scripts/pick-lip-set.ts: 64% first guess, 73% on the 3 cards, against 24% / 33% for all 54).
 *  Every other answer is one tap away ("show all") or said out loud. */
export const LIP_SET = ["cant_breathe", "water", "pain", "call_nurse", "yes", "no", "thanks", "dry_mouth", "clean", "scared",
  "suction", "urine", "sleep", "hot", "call_family", "okay"];
const TAKES = 2;
/** "#/collect?more=1": only the 16 lip answers, topped up to 5 takes each (the demo patient's lips). */
const MORE = /[?&]more=1/.test(window.location.hash);
const TARGET = MORE ? 5 : TAKES;
const COUNTDOWN_MS = 1500;
const LISTEN_MS = 5000; // time to mouth the word once; the take ends when the lips stop, as at the bedside
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function Collect() {
  const [phrases, setPhrases] = useState<Phrase[]>([]);
  const [name, setName] = useState("");
  const [cue, setCue] = useState<{ word: string; hi: string; phase: "ready" | "now" } | null>(null);
  const [progress, setProgress] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string[]>([]);
  const stopRef = useRef(false);
  // Each take is cut exactly as the bedside cuts what a patient mouths: the same segmenter.
  const seg = useRef<{ s: Segmenter; got: (frames: number[][]) => void } | null>(null);
  const faceSeen = useRef(false);
  const [level, setLevel] = useState(0);
  useEffect(() => void loadPhrases().then(setPhrases), []);

  const { videoRef, state } = useFace((f: FaceFrame) => {
    faceSeen.current = f.found;
    if (!f.found || !f.feat.length) return;
    const c = seg.current;
    if (c) {
      setLevel(Math.min(1, c.s.lastMotionAt === f.t ? 1 : 0.15));
      const out = c.s.push(f.feat, f.t);
      if (out) c.got(out);
    }
  });

  const run = async () => {
    const who = name.trim();
    if (!who || busy) return;
    setBusy(true);
    const takes: Example[] = [];
    const list = ((MORE ? LIP_SET : CORE).map((id) => phrases.find((p) => p.id === id)).filter(Boolean) as Phrase[]).map((p) => ({
      p, word: LIP_WORD[p.id], hint: p.hi, variant: "en",
    }));
    stopRef.current = false;
    let n = 0;
    // Every take is saved at once, so stopping keeps it. Starting again under the same name carries on
    // where it stopped: words that already have their takes (in this 54-word set) are skipped.
    let kept = await getPersonalExamples();
    const have = (id: string) => kept.filter((x) => x.by === `starter:${who}` && x.phraseId === id && x.variant === "en").length;
    try {
      for (const { p, word, hint, variant } of list) {
        if (stopRef.current) break;
        let got = have(p.id);
        n += got;
        for (let attempt = 0; got < TARGET && attempt < TARGET + 2; attempt++) {
          setProgress(`${n + 1} of ${list.length * TARGET}`);
          setCue({ word, hi: hint, phase: "ready" });
          await wait(COUNTDOWN_MS);
          setCue({ word, hi: hint, phase: "now" });
          const frames = await new Promise<number[][]>((resolve) => {
            const timer = setTimeout(() => resolve([]), LISTEN_MS);
            seg.current = { s: new Segmenter(), got: (fr) => { clearTimeout(timer); resolve(fr); } };
          });
          seg.current = null;
          if (frames.length >= 8 && faceSeen.current) {
            const take = { phraseId: p.id, frames, by: `starter:${who}`, variant };
            takes.push(take);
            kept = [...kept, take];
            await replacePersonalExamples(kept);
            got++;
            n++;
          } else {
            setProgress("Didn't see one clear word. Keep still, then mouth it bigger and slower, then stop.");
            await wait(1800);
          }
        }
      }
      // Saved on this device as it went; now also as a file to ship with the app.
      const mine = kept.filter((x) => x.by === `starter:${who}`); // this session and any earlier one
      const blob = new Blob([JSON.stringify(mine)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `ankahi-starter-${who.replace(/\W+/g, "-")}-${Date.now()}.json`;
      a.click();
      setDone((d) => [...d, `${who}: ${mine.length} takes`]);
      setName("");
    } finally {
      setCue(null);
      setProgress("");
      setBusy(false);
    }
  };

  return (
    <div className="collect">
      <h1>{MORE ? "Extra takes of the 16 lip words" : "Record the ready-made lip library"}</h1>
      <p className="muted">
        For the team, once, before the demo, so the patient never has to train anything. Each person mouths every answer (54) as a short English word,
        twice each, silently (about 10 minutes). You can stop any time: start again with the same name and it carries on where you stopped. Sit close to the camera with light on your face. For each word: keep still, mouth it once,
        big and slow, like talking through a window, then stop.
      </p>
      <div className="collect-stage">
        <div className="collect-cam">
          <video ref={videoRef} playsInline muted />
          {state === "denied" && <p>Camera blocked: allow it in the address bar.</p>}
        </div>
        <div className={`collect-cue ${cue?.phase ?? ""}`}>
          {cue ? (
            <>
              <span className="collect-step">{cue.phase === "ready" ? "Keep still… get ready" : "Now: mouth it once, big and slow, then stop"}</span>
              <span className="collect-word">{cue.word}</span>
              <span className="collect-hi" lang="hi">{cue.hi}</span>
              {cue.phase === "now" && <span className="collect-meter"><i style={{ width: `${Math.round(level * 100)}%` }} /></span>}
              <span className="muted">{progress}</span>
              <button className="btn secondary" onClick={() => (stopRef.current = true)}>Stop and save what's recorded</button>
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
