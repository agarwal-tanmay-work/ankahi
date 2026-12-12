import { ArrowRight, CheckCircle2, CircleDashed, Cpu, Loader2, PlayCircle, XCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { getHealth, transcribe, translate, ttsAudio } from "../lib/api";
import { relayRoundTrip } from "../lib/channel";
import { loadEncoder } from "../lib/lipencoder";
import { similarity } from "../lib/match";
import { encodeWav, resample } from "../lib/recorder";
import { loadSettings } from "../lib/settings";
import { getAllExamples } from "../lib/store";
import { LANG_LABEL } from "../lib/types";

// "Inside Ankahi": what we built beyond the APIs, every fallback, and checks anyone can run live.

type Status = "idle" | "running" | "ok" | "warn" | "fail";
interface Check {
  id: string;
  name: string;
  status: Status;
  detail: string;
}

const CHECKS: Omit<Check, "status" | "detail">[] = [
  { id: "server", name: "Server, keys and fallbacks" },
  { id: "devices", name: "Camera and microphone on this device" },
  { id: "lips", name: "Lip reader, on this device" },
  { id: "relay", name: "Encrypted relay to the nurse's phone" },
  { id: "translate", name: "Translation into the nurse's language" },
  { id: "speech", name: "Speech round trip: our voice out, speech recognition back in" },
];

const timed = async <T,>(fn: () => Promise<T>): Promise<[T, number]> => {
  const t0 = performance.now();
  const v = await fn();
  return [v, Math.round(performance.now() - t0)];
};

const withTimeout = <T,>(p: Promise<T>, ms: number) =>
  Promise.race([p, new Promise<T>((_, reject) => setTimeout(() => reject(new Error(`no answer in ${ms / 1000} s`)), ms))]);

const BUILT: { layer: string; ours: string; uses: string; fallback: string }[] = [
  {
    layer: "Silent lip reading",
    ours:
      "Our lip-signature encoder (a temporal CNN) trained on 41,551 segments of full-face video from 90 speakers; template matching (DTW) on the same features; the two fused; a calibrated 'unsure' threshold; a segmenter that ignores twitches and chatter; every answer the patient confirms becomes one more example. All of it runs in the browser in plain TypeScript, checked equal to PyTorch.",
    uses: "Google MediaPipe for face landmarks",
    fallback: "Unsure → the top three as cards, for a long blink or a tap; whisper; blinks",
  },
  {
    layer: "Understanding the nurse's question",
    ours:
      "An on-device ranker for Hindi, Tamil and English, code-mixed (\"Dard kahan hai?\"): category, pain-scale and yes/no questions; then lips × question fusion, where the question can raise an answer but never lower an urgent one.",
    uses: "Claude (optional); Sarvam translation for the other 8 languages",
    fallback: "No key or offline → on-device ranker → default order, urgent answers first",
  },
  {
    layer: "Safety rules",
    ours:
      "Urgent answers are never suppressed and alert before confirmation; no unasked yes or no; alerts repeat until \"I'm on it\"; the bedside calls for help after a minute; free text about breathing, chest pain or bleeding is urgent. Each rule has a self-test.",
    uses: "Nothing external",
    fallback: "Relay unreachable → the bedside itself sounds and asks anyone nearby to call a nurse",
  },
  {
    layer: "The patient's own voice",
    ours:
      "A verification loop: every take in the cloned voice is transcribed back and must have at most 15% wrong characters and keep every \"not\"; up to three takes; the server speaks only Ankahi's own phrases in a cloned voice.",
    uses: "Sarvam voice cloning, voices and speech recognition",
    fallback: "Cached audio → own voice (verified) → stock Indian voice → the browser's voice",
  },
  {
    layer: "The nurse's phone, for a ward",
    ours:
      "AES-GCM end-to-end encryption with the key only in the QR code; one room per bed; catch-up after reconnects; retries; de-duplication across reloads; the acknowledge flow back to the bedside.",
    uses: "ntfy, as a dumb pipe that only sees ciphertext",
    fallback: "Same browser → BroadcastChannel, no network at all",
  },
  {
    layer: "11 Indian languages",
    ours:
      "44 answers in every patient–nurse pair. Hindi, Tamil and English written by us; 464 machine translations back-translated and 115 corrected by hand; a test that every text is in its own script.",
    uses: "Sarvam translation, at build time",
    fallback: "Phrases need no network: all 11 languages ship with the app",
  },
  {
    layer: "Eyes and eyebrows",
    ours: "A half-second blink selects (ordinary blinks are ignored); two long blinks undo; raised eyebrows start the patient's own turn.",
    uses: "MediaPipe blendshapes",
    fallback: "A tap on the card",
  },
];

const EVIDENCE: [string, string][] = [
  ["91%", "right phrase out of 10, first guess, people never seen in training (lab video, 3 examples each)"],
  ["34 / 36", "held-out sentences recognised first try (3 unseen actors × 12), live in a real browser through a fake camera"],
  ["87 / 88", "answers came out word for word in a cloned voice (the miss was said in a stock voice)"],
  ["12 / 12", "steps of the three-device ward relay test, locally and on the live site"],
  ["554", "self-test checks on every push, including every safety rule"],
  ["≈ 10⁻⁶", "difference between the browser's lip encoder and PyTorch"],
];

/** The data behind the lip model. Every test row is people the model never trained on. */
const DATA: { name: string; lang: string; people: string; use: string; licence: string }[] = [
  { name: "GRID (Cooke et al. 2006)", lang: "English", people: "20 + 4 held out", use: "Training: words and word pairs", licence: "CC BY 4.0" },
  { name: "CREMA-D (Cao et al. 2014)", lang: "English", people: "70 + 21 held out", use: "Training: 12 sentences, several emotions", licence: "ODbL" },
  { name: "MIRACL-VC1 (Rekik et al. 2014)", lang: "English", people: "15", use: "Testing only: the 91%", licence: "Research use" },
  { name: "Your patient", lang: "Any", people: "1", use: "3 silent takes per answer, plus every confirmed answer", licence: "Stays on this device" },
];

export function Inside() {
  const settings = loadSettings();
  const [checks, setChecks] = useState<Check[]>(CHECKS.map((c) => ({ ...c, status: "idle", detail: "" })));
  const [running, setRunning] = useState(false);
  const [model, setModel] = useState<{ classes: number; segments: number; speakers: number } | null>(null);

  useEffect(() => {
    fetch("/model/lipenc.json")
      .then((r) => r.json())
      .then((m: { classes: number; segments: number; trained_on?: { grid_speakers?: string[]; crema_actors?: number } }) =>
        setModel({ classes: m.classes, segments: m.segments, speakers: (m.trained_on?.grid_speakers?.length ?? 0) + (m.trained_on?.crema_actors ?? 0) }),
      )
      .catch(() => setModel(null));
  }, []);

  const set = (id: string, status: Status, detail: string) => setChecks((l) => l.map((c) => (c.id === id ? { ...c, status, detail } : c)));

  const run = async () => {
    setRunning(true);
    setChecks(CHECKS.map((c) => ({ ...c, status: "running", detail: "" })));
    let sarvam = false;

    try {
      const [h, ms] = await timed(() => getHealth());
      sarvam = h.keys.sarvam;
      set(
        "server",
        h.keys.sarvam ? "ok" : "warn",
        `${ms} ms · Sarvam voices and speech: ${h.keys.sarvam ? "on" : "off (browser voice, typed questions)"} · Claude: ${h.keys.llm ? "on" : "off, so the on-device ranker understands questions"}`,
      );
    } catch {
      set("server", "fail", "The server can't be reached: lip reading, blinks, phrases and cached voices still work on this device.");
    }

    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const cams = devices.filter((d) => d.kind === "videoinput").length;
      const mics = devices.filter((d) => d.kind === "audioinput").length;
      set("devices", cams && mics ? "ok" : "warn", `${cams} camera${cams === 1 ? "" : "s"}, ${mics} microphone${mics === 1 ? "" : "s"}${cams ? "" : " · without a camera: whisper, tap and the nurse's phone still work"}`);
    } catch {
      set("devices", "warn", "This browser doesn't list devices.");
    }

    try {
      const [[enc, examples], ms] = await timed(() => Promise.all([loadEncoder(), getAllExamples()]));
      const people = new Map<string, number>();
      for (const x of examples) people.set(x.by || "unnamed", (people.get(x.by || "unnamed") ?? 0) + 1);
      const who = [...people].map(([k, n]) => `${k}: ${n}`).join(", ");
      set("lips", enc ? "ok" : "warn", `${enc ? "Encoder loaded" : "Encoder missing: template matching only"} (${ms} ms) · taught examples: ${who || "none yet (Try it with your own face, 20 s)"}`);
    } catch {
      set("lips", "fail", "The lip model didn't load.");
    }

    try {
      const ms = await relayRoundTrip(10000);
      set("relay", ms < 3000 ? "ok" : "warn", `A random token went out and came back in ${ms} ms${ms < 3000 ? "" : ": slow network, alerts may lag"}`);
    } catch {
      set("relay", "fail", "No reply from the relay: use the nurse panel in another tab of this browser (no network needed), or switch to a phone hotspot.");
    }

    if (!sarvam) {
      set("translate", "warn", "Sarvam not configured: the 44 answers are already in all 11 languages; free text stays as typed.");
      set("speech", "warn", "Sarvam not configured: the browser's own voice speaks.");
    } else {
      try {
        const [r, ms] = await timed(() => translate("Paani chahiye?", settings.nurseLang));
        set("translate", "ok", `“Paani chahiye?” → ${LANG_LABEL[settings.nurseLang].split(" · ")[0]}: “${r.text}” (${ms} ms)`);
      } catch {
        set("translate", "fail", "Translation didn't answer: preset answers and replies still work in every language.");
      }
      try {
        const said = "मुझे पानी चाहिए";
        const [heard, ms] = await timed(async () => {
          const audio = await withTimeout(ttsAudio(said, "hi", "female"), 15000);
          const ctx = new AudioContext();
          const decoded = await ctx.decodeAudioData(await audio.arrayBuffer());
          await ctx.close();
          const wav = encodeWav(await resample(decoded.getChannelData(0), decoded.sampleRate), 16000);
          return (await withTimeout(transcribe(wav), 20000)).transcript;
        });
        const score = similarity(heard, said);
        set("speech", score >= 0.6 ? "ok" : "warn", `Said “${said}”, heard back “${heard}” (${Math.round(score * 100)}% match, ${ms} ms)`);
      } catch (err) {
        set("speech", "fail", `Speech round trip failed (${err instanceof Error ? err.message : "error"}): typed questions and cached voices still work.`);
      }
    }
    setRunning(false);
  };

  const icon = (s: Status) =>
    s === "ok" ? <CheckCircle2 className="ok" aria-label="passed" /> : s === "warn" ? <CircleDashed className="warn" aria-label="degraded, with a fallback" /> : s === "fail" ? <XCircle className="bad" aria-label="failed" /> : s === "running" ? <Loader2 className="spin" aria-label="running" /> : <CircleDashed className="idle" aria-label="not run yet" />;

  return (
    <div className="inside">
      <section className="panel stack">
        <div className="panel-head">
          <h1><Cpu aria-hidden="true" /> Inside Ankahi</h1>
        </div>
        <p className="lead-text">
          What we built beyond the APIs, the fallback behind every one of them, and live checks you can run right now.
          {model && (
            <> The lip encoder in this browser was trained by us on {model.segments.toLocaleString("en-IN")} segments from {model.speakers} speakers, {model.classes} classes.</>
          )}
        </p>
        <div className="row">
          <button className="btn lg" onClick={() => void run()} disabled={running}>
            <PlayCircle aria-hidden="true" /> {running ? "Running the live checks…" : "Run the live checks"}
          </button>
          <span className="muted small">About 10 seconds. Nothing about any patient is sent.</span>
        </div>
        <ul className="checks">
          {checks.map((c) => (
            <li key={c.id} className={c.status}>
              {icon(c.status)}
              <div>
                <b>{c.name}</b>
                {c.detail && <span>{c.detail}</span>}
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="panel stack">
        <h2>What we built, and what we call</h2>
        <div className="table-scroll">
          <table className="inside-table">
            <thead>
              <tr>
                <th>Layer</th>
                <th>Built by us</th>
                <th>API or library used</th>
                <th>If that fails</th>
              </tr>
            </thead>
            <tbody>
              {BUILT.map((b) => (
                <tr key={b.layer}>
                  <td><b>{b.layer}</b></td>
                  <td>{b.ours}</td>
                  <td>{b.uses}</td>
                  <td>{b.fallback}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel stack">
        <h2>How one silent answer is decided</h2>
        <ol className="pipeline">
          <li><b>Face</b><span>MediaPipe: 43 lip and chin landmarks aligned to the eyes, plus 24 mouth blendshapes, 30 times a second</span></li>
          <li><b>Segment</b><span>Armed after 0.3 s of stillness; twitches under 0.2 s ignored; trimmed to the movement</span></li>
          <li><b>Read</b><span>Encoder (cosine to each answer's prototype) + DTW (to each taught take), probabilities averaged</span></li>
          <li><b>Fuse</b><span>× how well each answer fits the nurse's question; urgent answers never lowered</span></li>
          <li><b>Decide</b><span>Speak only if lips and question agree and it is clear (never a bare yes or no); otherwise three cards for a blink</span></li>
          <li><b>Speak</b><span>In the nurse's language, in the patient's own verified voice; the nurse's phone gets it, encrypted</span></li>
          <li><b>Learn</b><span>When the patient picks the right card, that silent take becomes one more example of the answer, on this device</span></li>
        </ol>
        <p className="muted small">
          <ArrowRight aria-hidden="true" width={14} height={14} style={{ verticalAlign: "-2px" }} /> The Stage view shows this live for every answer: lips × question = answer.
        </p>
      </section>

      <section className="panel stack">
        <h2>Measured, not claimed</h2>
        <div className="evidence">
          {EVIDENCE.map(([n, t]) => (
            <div key={t}>
              <b>{n}</b>
              <span>{t}</span>
            </div>
          ))}
        </div>
        <p className="muted small">
          Lab numbers are from healthy speakers on video, speaking aloud. Real patients are what our pilot will measure. Code and
          every test: github.com/agarwal-tanmay-work/ankahi
        </p>
      </section>

      <section className="panel stack">
        <h2>The data, and why not Hindi (yet)</h2>
        <div className="table-scroll">
          <table className="inside-table">
            <thead>
              <tr>
                <th>Data</th>
                <th>Language</th>
                <th>People</th>
                <th>Used for</th>
                <th>Licence</th>
              </tr>
            </thead>
            <tbody>
              {DATA.map((d) => (
                <tr key={d.name}>
                  <td><b>{d.name}</b></td>
                  <td>{d.lang}</td>
                  <td>{d.people}</td>
                  <td>{d.use}</td>
                  <td>{d.licence}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="muted small">
          We found no Hindi lip-reading data we could download and use (we searched Zenodo, Figshare, Hugging Face, Mendeley Data
          and the papers). What the encoder learns is how lips move, not English words: each patient teaches their own answers, in
          their own language, and it keeps learning from the ones they confirm. Our pilot builds the first consented silent-lip
          data in Hindi and Tamil, as landmark numbers, never video. Speech, voices and translation come from Sarvam, trained on far
          more Indian speech than we could collect; we built the part no API does.
        </p>
      </section>
    </div>
  );
}
