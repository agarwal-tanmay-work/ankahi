import { CameraOff, CheckCircle2, CircleDashed, Download, Gauge, ScanFace, Sparkles, Trash2, Upload, Video, XCircle } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { FaceFrame } from "../lib/face";
import { isV2 } from "../lib/lipencoder";
import { loadLipReader, readLips } from "../lib/lipreader";
import { motion, TUNING } from "../lib/lips";
import { GUEST, GUEST_PHRASES } from "../lib/people";
import { loadPhrases } from "../lib/phrases";
import { loadSettings } from "../lib/settings";
import { topN } from "../lib/ranking";
import { addPersonalExample, getAllExamples, getPersonalExamples, getStarterExamples, replacePersonalExamples } from "../lib/store";
import type { Example, Phrase } from "../lib/types";
import { useFace } from "../lib/useFace";

// "Teach in 60 seconds": the answers a bedside conversation needs first, three takes each.
// The pre-trained lip encoder needs only a few examples per phrase.
const QUICK = ["yes", "no", "water", "pain", "call_nurse", "cant_breathe"];
const CAPTURE_MS = 2500;
const COUNTDOWN_MS = 1200;
const TARGET = 5; // examples per phrase that make a phrase "well taught"

/** Drops still frames at the start and end so only the mouthing remains. */
function trim(frames: number[][]): number[][] {
  const moving = (i: number) => i > 0 && motion(frames[i], frames[i - 1]) > TUNING.motionStart;
  let a = 1;
  while (a < frames.length && !moving(a)) a++;
  let b = frames.length - 1;
  while (b > a && !moving(b)) b--;
  return frames.slice(Math.max(0, a - 2), Math.min(frames.length, b + 3));
}

type Result = { truth: string; top3: string[] };

export function Record() {
  // Each patient mouths the phrases in their own language (the lip reader learns whatever they mouth).
  const patientLang = loadSettings().patientLang;
  /** What to mouth: the romanised cue for Hindi, otherwise the phrase in the patient's own language. */
  const cue = (p: Phrase) => (patientLang === "hi" ? p.mouth : patientLang === "en" ? p.en : p[patientLang]);
  const [phrases, setPhrases] = useState<Phrase[]>([]);
  const [examples, setExamples] = useState<Example[]>([]);
  const [starterCount, setStarterCount] = useState(0);
  const [by, setBy] = useState(() => localStorage.getItem("ankahi-by") || "");
  const [prompt, setPrompt] = useState("");
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<Result[]>([]);
  const capture = useRef<number[][] | null>(null);
  const faceSeen = useRef(false);

  const { videoRef, state } = useFace((f: FaceFrame) => {
    faceSeen.current = f.found;
    if (f.found && capture.current && f.feat.length) capture.current.push(f.feat);
  });

  const [oldCount, setOldCount] = useState(0);
  const refresh = async () => {
    const all = await getPersonalExamples();
    setExamples(all.filter(isV2));
    setOldCount(all.filter((x) => !isV2(x)).length);
  };
  useEffect(() => {
    loadLipReader();
    loadPhrases().then(setPhrases);
    refresh();
    getStarterExamples().then((s) => setStarterCount(s.length));
  }, []);
  useEffect(() => localStorage.setItem("ankahi-by", by), [by]);

  const countFor = (id: string) => examples.filter((x) => x.phraseId === id).length;
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const name = (id: string) => phrases.find((p) => p.id === id)?.en ?? id;

  /** One capture: countdown, then CAPTURE_MS of mouth features, trimmed to the movement. */
  const captureOnce = async (label: string): Promise<number[][]> => {
    setPrompt(`Get ready: “${label}”`);
    await wait(COUNTDOWN_MS);
    setPrompt(`Now mouth it silently: “${label}”`);
    capture.current = [];
    await wait(CAPTURE_MS);
    const frames = trim(capture.current ?? []);
    capture.current = null;
    return frames;
  };

  /** The face model can take a few seconds to load: wait for a face instead of failing at once. */
  const waitForFace = async (ms = 8000) => {
    const until = Date.now() + ms;
    if (!faceSeen.current) setPrompt("Looking for your face…");
    while (!faceSeen.current && Date.now() < until) await wait(200);
    return faceSeen.current;
  };

  /** Captures `reps` usable takes of each phrase for `who`. With `retries`, a take that shows no
   *  lip movement is asked for again (up to that many extra times per phrase). Returns the
   *  number of takes saved. */
  const run = async (list: Phrase[], reps: number, who = by, retries = 0): Promise<number> => {
    if (busy) return 0;
    if (!(await waitForFace())) {
      setPrompt("No face found. Face the camera, with light on your face.");
      return 0;
    }
    setBusy(true);
    let saved = 0;
    try {
      for (const p of list) {
        let got = 0;
        for (let attempt = 0; got < reps && attempt < reps + retries; attempt++) {
          const frames = await captureOnce(cue(p));
          if (frames.length >= 8) {
            await addPersonalExample({ phraseId: p.id, frames, by: who || undefined });
            got++;
            saved++;
          } else {
            setPrompt(retries ? `Didn't see your lips move. Once more, a little bigger: “${cue(p)}”` : "Didn't see the mouth move. Moving on.");
            if (retries) await wait(900);
          }
        }
      }
      setPrompt("Saved. Ankahi will use these on the patient screen.");
    } finally {
      setBusy(false);
      refresh();
    }
    return saved;
  };

  /** "Try it with your own face": a visitor teaches three answers, two silent takes each (about
   *  20 s), then the bedside reads only their lips. The previous guest's examples are replaced;
   *  the patient's are never touched. */
  const tryIt = async () => {
    if (busy) return;
    const mine = await getPersonalExamples();
    await replacePersonalExamples(mine.filter((x) => x.by !== GUEST));
    const saved = await run(phrases.filter((p) => GUEST_PHRASES.includes(p.id)), 2, GUEST, 2);
    if (saved >= 4) window.location.hash = "/patient?try=1";
    else if (saved) setPrompt("Some takes didn't show the mouth moving. Try again with more light on your face, mouthing a little bigger.");
  };

  // Opened from "Try it with your own face" on the start screen: begin once the camera is ready.
  const autoTried = useRef(false);
  useEffect(() => {
    if (autoTried.current || state !== "ready" || !phrases.length || !/[?&]try=1/.test(window.location.hash)) return;
    autoTried.current = true;
    void tryIt();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, phrases]);

  const testAccuracy = async (rounds = 10) => {
    if (busy) return;
    if (!(await waitForFace())) return setPrompt("No face found. Face the camera, with light on your face.");
    const all = await getAllExamples();
    const known = phrases.filter((p) => all.some((x) => x.phraseId === p.id && isV2(x)));
    if (known.length < 3) return setPrompt("Teach at least 3 phrases first.");
    setBusy(true);
    setResults([]);
    const out: Result[] = [];
    try {
      for (let i = 0; i < rounds; i++) {
        const p = known[Math.floor(Math.random() * known.length)];
        const frames = await captureOnce(cue(p));
        out.push({ truth: p.id, top3: frames.length >= 8 ? topN(readLips(frames, all).scores, 3) : [] });
        setResults([...out]);
      }
      setPrompt("Test finished.");
    } finally {
      setBusy(false);
    }
  };

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(examples)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `ankahi-examples-${(by || "anon").replace(/\W+/g, "-")}-${Date.now()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  const importJson = async (file: File) => {
    try {
      const incoming = JSON.parse(await file.text()) as Example[];
      const valid = incoming.filter((x) => x?.phraseId && Array.isArray(x.frames) && x.frames.length >= 8 && isV2(x));
      await replacePersonalExamples([...examples, ...valid]);
      setPrompt(`Imported ${valid.length} examples.`);
      refresh();
    } catch {
      setPrompt("That file isn't an Ankahi examples file.");
    }
  };

  const top1 = results.filter((r) => r.top3[0] === r.truth).length;
  const top3 = results.filter((r) => r.top3.includes(r.truth)).length;
  const taught = phrases.filter((p) => countFor(p.id) >= TARGET).length;

  return (
    <div className="teach">
      <section className="panel stack">
        <div className="stack" style={{ gap: 8 }}>
          <h1>Teach Ankahi</h1>
          <p className="muted">
            Silently mouth each phrase, with no sound, the way a patient would. Your examples stay on this device until you
            export them.
          </p>
          {oldCount > 0 && (
            <p className="hint">
              {oldCount} examples from the previous version can't be used by the new lip reader. Please teach those phrases again.
            </p>
          )}
        </div>

        <label className="field">
          <span>Whose lips (name or initials)</span>
          <input type="text" value={by} onChange={(e) => setBy(e.target.value)} placeholder="e.g. RK" />
        </label>

        <div className="camera-frame">
          <video ref={videoRef} muted playsInline />
          {state !== "ready" && (
            <div className="camera-empty">
              {state === "loading" ? <Video aria-hidden="true" /> : <CameraOff aria-hidden="true" />}
              <span>{state === "loading" ? "Starting camera…" : "Camera unavailable."}</span>
              {state !== "loading" && <a href="#/permissions">How to allow the camera</a>}
            </div>
          )}
        </div>

        <p className={`prompt ${prompt ? "" : "idle"}`} aria-live="assertive">
          {prompt || "Choose how much to teach. Each phrase takes about 4 seconds."}
        </p>

        <ul className="tips">
          <li>Face the camera, with light on your face. Keep your lips still for a moment before and after.</li>
          <li>Mouth each phrase slowly and clearly, with no sound, the same way each time.</li>
          <li>Three takes per phrase is enough. Each phrase is then recognised from the patient's own lips.</li>
        </ul>

        <div className="try-box">
          <div>
            <b>New face? Try it with your own lips in 20 seconds.</b>
            <span className="muted small">
              Mouth {GUEST_PHRASES.map((id) => phrases.find((p) => p.id === id)).filter((p): p is Phrase => !!p).map((p) => `“${cue(p)}”`).join(", ")} twice each, silently.
              Then Ankahi reads only your lips; the patient's examples are kept apart.
            </span>
          </div>
          <button className="btn lg" disabled={busy || !phrases.length} onClick={() => void tryIt()}>
            <ScanFace aria-hidden="true" />
            Try it with your own face
          </button>
        </div>

        <div className="row">
          <button className="btn secondary lg" disabled={busy} onClick={() => run(phrases.filter((p) => QUICK.includes(p.id)), 3)}>
            <Sparkles aria-hidden="true" />
            Teach in 60 seconds
          </button>
          <button className="btn quiet lg" disabled={busy} onClick={() => run(phrases, TARGET)}>
            Record all phrases × {TARGET}
          </button>
          <button className="btn quiet lg" disabled={busy} onClick={() => testAccuracy()}>
            <Gauge aria-hidden="true" />
            Test accuracy
          </button>
        </div>

        {results.length > 0 && (
          <div className="stack" style={{ gap: 10 }}>
            <div className="score">
              <div className="stat"><b>{top1}/{results.length}</b><span>First guess right</span></div>
              <div className="stat"><b>{top3}/{results.length}</b><span>In the top three</span></div>
            </div>
            <ul className="results">
              {results.map((r, i) => {
                const ok = r.top3[0] === r.truth;
                const near = !ok && r.top3.includes(r.truth);
                return (
                  <li key={i} className={ok ? "ok" : near ? "warn" : "bad"}>
                    {ok ? <CheckCircle2 aria-hidden="true" /> : near ? <CircleDashed aria-hidden="true" /> : <XCircle aria-hidden="true" />}
                    <span>
                      <b>{name(r.truth)}</b> → {r.top3.length ? r.top3.map(name).join(" · ") : "no movement seen"}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        <div className="row">
          <button className="btn quiet sm" onClick={exportJson} disabled={!examples.length}>
            <Download aria-hidden="true" />
            Export my examples
          </button>
          <label className="btn quiet sm file-btn">
            <Upload aria-hidden="true" />
            Import
            <input type="file" accept="application/json" onChange={(e) => e.target.files?.[0] && importJson(e.target.files[0])} />
          </label>
          <button
            className="btn quiet sm"
            disabled={!examples.length || busy}
            onClick={async () => {
              if (!window.confirm("Delete all of your recorded examples on this device?")) return;
              await replacePersonalExamples([]);
              refresh();
            }}
          >
            <Trash2 aria-hidden="true" />
            Delete mine
          </button>
        </div>
      </section>

      <section className="panel">
        <div className="panel-head">
          <h2>Phrases</h2>
          <span className="muted small">
            {taught}/{phrases.length} well taught · {examples.length} yours · {starterCount} bundled
          </span>
        </div>
        <div className="phrase-scroll">
          <table className="phrase-table">
            <thead>
              <tr>
                <th>Phrase</th>
                <th>Mouth this</th>
                <th>Examples</th>
                <th><span className="sr-only">Record</span></th>
              </tr>
            </thead>
            <tbody>
              {phrases.map((p) => {
                const n = countFor(p.id);
                return (
                  <tr key={p.id}>
                    <td>
                      <b>{p.en}</b>
                      {patientLang !== "en" && <small lang={patientLang}>{p[patientLang]}</small>}
                    </td>
                    <td>{patientLang === "hi" ? p.mouth : p[patientLang]}</td>
                    <td>
                      <span className="count" aria-label={`${n} of ${TARGET} examples`}>
                        {Array.from({ length: TARGET }, (_, i) => <i key={i} className={i < n ? "on" : ""} />)}
                      </span>
                    </td>
                    <td>
                      <button className="btn secondary sm" disabled={busy} onClick={() => run([p], TARGET)}>Record</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
