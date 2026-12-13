// The simple bedside screen. Two ways in, at the bottom: Lips (silent) and the big mic (voice or
// whisper). Pressing either tells the nurse's phone at once; Ankahi says the answer out loud in the
// nurse's language and the phone shows it. Same engine as the full bedside screen (Patient.tsx).
import { ArrowLeftRight, BellRing, Copy, Menu, Mic, RotateCcw, ScanFace, Smartphone, Square, Volume2, X } from "lucide-react";
import qrcode from "qrcode-generator";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { transcribe, translate } from "../lib/api";
import { getRoom, listen, newRoom, roomLink, send, type ChannelMessage } from "../lib/channel";
import type { FaceFrame } from "../lib/face";
import { HINGLISH, HINGLISH_REPLIES } from "../lib/hinglish";
import { REPLIES } from "../lib/i18n";
import { isV2 } from "../lib/lipencoder";
import { loadLipReader, prepareExamples, readLips, UNSURE_BELOW } from "../lib/lipreader";
import { Segmenter } from "../lib/lips";
import { matchPhrase, MATCH_THRESHOLD, soundsUrgent } from "../lib/match";
import { GUEST, withLearned } from "../lib/people";
import { loadPhrases } from "../lib/phrases";
import { isConfident, topN, urgentFromLips } from "../lib/ranking";
import { QuestionRecorder } from "../lib/recorder";
import { loadSettings } from "../lib/settings";
import { chime, speak, unlockAudio } from "../lib/speech";
import { getAllExamples, getPersonalExamples, replacePersonalExamples } from "../lib/store";
import type { Example, Lang, Phrase } from "../lib/types";
import { useFace } from "../lib/useFace";
import { useWakeLock } from "../lib/wakelock";
import { Motif, MotifClip, type MotifColor, type MotifShape } from "../components/Motif";
import { CORE, LIP_SET, LIP_WORD } from "./Collect";
import { drawLips } from "./Patient";

type Step = "home" | "lips" | "voice" | "pick" | "said";

// The patient reads these: in their language (Hindi written by us), with English underneath.
const T: Record<string, Partial<Record<Lang, string>> & { en: string }> = {
  want: { en: "Want to say something?", hi: "कुछ कहना है?" },
  howTo: { en: "Tap Lips to mouth it silently, or the mic to say or whisper it", hi: "होंठों से बोलने के लिए ‘Lips’, आवाज़ या फुसफुसाहट के लिए माइक दबाइए" },
  mouthNow: { en: "Mouth one of these, big and slow", hi: "इनमें से एक शब्द होंठों से बोलिए, बड़ा और धीरे" },
  speakNow: { en: "Listening… say it or whisper it, then tap stop", hi: "सुन रहे हैं… बोलिए या फुसफुसाइए, फिर रोकिए" },
  which: { en: "Is it one of these?", hi: "क्या इनमें से कोई है?" },
  all: { en: "None of these: show all", hi: "कोई नहीं: सब दिखाइए" },
  none: { en: "Try again", hi: "फिर से" },
  lips: { en: "Lips", hi: "होंठ" },
  voice: { en: "Say it or whisper", hi: "बोलिए" },
  phone: { en: "Nurse's phone", hi: "नर्स" },
};
const LANG_NAME: Record<string, string> = { hi: "Hindi", en: "English" };

/** The words the lips can read, shown while they are read. */
const LIP_WORDS = LIP_SET.map((id) => LIP_WORD[id]);
const LISTEN_LIPS_MS = 12000;
const FACE_LOST = "Face not visible. Face the screen, with light on your face.";
const BROW_UP = 0.55;
const BROW_HOLD_MS = 1000; // eyebrows held up for a second on the home screen = Lips

export function Talk() {
  const settings = useRef(loadSettings()).current;
  const P = settings.patientLang;
  const N = settings.nurseLang;
  const tx = (k: keyof typeof T) => T[k][P] ?? T[k].en;
  // Hinglish is Hindi written in Roman letters with English words mixed in, spoken by the Hindi voice.
  const PH = !!settings.patientHinglish && P === "hi";
  const NH = !!settings.nurseHinglish && N === "hi";
  const forPatient = (p: Phrase) => (PH ? HINGLISH[p.id] ?? p[P] : p[P]);
  const forNurse = (p: Phrase) => (NH ? HINGLISH[p.id] ?? p[N] : p[N]);
  const pName = PH ? "Hinglish" : LANG_NAME[P] ?? P;
  const nName = NH ? "Hinglish" : LANG_NAME[N] ?? N;
  useWakeLock();

  const [step, setStepState] = useState<Step>("home");
  const [status, setStatus] = useState("");
  const [choices, setChoices] = useState<string[]>([]);
  const [said, setSaid] = useState<{ nurse: string; patient: string; urgent: boolean } | null>(null);
  const [nurseSays, setNurseSays] = useState("");
  const [taught, setTaught] = useState<number | null>(null);
  const [showPair, setShowPair] = useState(false);
  const [busy, setBusy] = useState(false);
  const overlay = useRef<HTMLCanvasElement | null>(null);
  const recorder = useRef(new QuestionRecorder()).current;
  const e = useRef({
    step: "home" as Step,
    phrases: [] as Phrase[],
    examples: [] as Example[],
    readEx: [] as Example[], // the examples as read: each way of saying an answer is its own pattern
    urgentIds: new Set<string>(),
    segmenter: new Segmenter(),
    lipsSince: 0,
    lastSeg: null as number[][] | null,
    browSince: 0,
  }).current;
  const setStep = useCallback((s: Step) => {
    e.step = s;
    setStepState(s);
  }, [e]);
  const whose = localStorage.getItem("ankahi-by") ?? "";
  const byId = useCallback((id: string) => e.phrases.find((p) => p.id === id), [e]);

  useEffect(() => {
    (async () => {
      const [ph, ex] = await Promise.all([loadPhrases(), getAllExamples(), loadLipReader()]);
      e.phrases = ph;
      e.urgentIds = new Set(ph.filter((p) => p.urgent).map((p) => p.id));
      // No training needed: the ready-made lip library (the team's takes of 8 everyday English words,
      // which read far better than the short Hindi ones), plus every answer this patient confirms.
      const seen = new Set<string>();
      e.examples = ex.filter((x) => {
        const libraryTake = x.by?.startsWith("starter") && x.variant === "demo" && LIP_SET.includes(x.phraseId);
        if (!isV2(x) || x.by === GUEST || !(x.learned || libraryTake)) return false;
        const k = `${x.phraseId}|${x.frames.length}|${x.frames[0][0].toFixed(3)}|${x.frames[x.frames.length >> 1][5].toFixed(3)}`;
        if (seen.has(k)) return false; // the same take, shipped with the app and saved on this device
        seen.add(k);
        return true;
      });
      e.readEx = byVariant(e.examples);
      setTaught(new Set(e.examples.map((x) => x.phraseId)).size);
      void prepareExamples(e.examples);
    })();
  }, [e, whose]);

  const post = useCallback((msg: ChannelMessage) => send(msg, { bed: loadSettings().bedName?.trim() || undefined }), []);

  // The nurse's phone answered ("I'm on it"): say it here in the patient's language.
  useEffect(
    () =>
      listen((msg) => {
        if (msg.type !== "reply") return;
        const preset = REPLIES.find((r) => r.id === msg.id);
        const text = preset ? (PH ? HINGLISH_REPLIES[preset.id] : preset.text[P]) : msg.text;
        setNurseSays(text);
        void speak(text, P, settings.gender === "male" ? "female" : "male", preset ? `reply:${preset.id}` : undefined, { ownVoice: false });
      }),
    [P, PH, settings],
  );

  /** Says a phrase-bank answer (or free text) out loud in the nurse's language and tells the phone. */
  const sayIt = useCallback(
    async (answer: { phrase?: Phrase; free?: { patient: string; nurse: string } }, via: "lips" | "whisper" | "tap") => {
      const p = answer.phrase;
      const nurseText = p ? forNurse(p) : answer.free!.nurse;
      const patientText = p ? forPatient(p) : answer.free!.patient;
      const urgent = p ? !!p.urgent : soundsUrgent(`${answer.free!.patient} ${answer.free!.nurse}`);
      setSaid({ nurse: nurseText, patient: patientText, urgent });
      setStep("said");
      setStatus("");
      if (urgent) chime("urgent");
      post({ type: "answer", text: patientText, nurseText, en: p?.en, phraseId: p?.id, urgent, call: p?.call, confirmed: true, via });
      await speak(nurseText, N, settings.gender, p ? (NH ? `phrase2:hg:${p.id}` : `phrase2:${p.id}`) : undefined);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [N, P, NH, PH, settings, post, setStep],
  );

  /** Lips or the mic was pressed: the nurse's phone is told at once. */
  const begin = useCallback(() => {
    unlockAudio();
    setSaid(null);
    setNurseSays("");
    setStatus("");
    post({ type: "status", text: "The patient wants to say something" });
  }, [post]);

  // ---- lips ----------------------------------------------------------------
  const startLips = useCallback(() => {
    begin();
    e.segmenter.reset();
    e.lipsSince = performance.now();
    setStep("lips");
  }, [begin, e, setStep]);

  /** A confirmed lip reading becomes one more example of that answer, for this person, then is said. */
  const learnAndSay = async (id: string, confirmed: boolean) => {
    const p = byId(id);
    if (!p) return;
    if (confirmed && e.lastSeg) {
      const ex: Example = { phraseId: id, frames: e.lastSeg, by: whose || undefined, learned: true };
      e.examples = withLearned(e.examples, ex);
      e.readEx = byVariant(e.examples);
      void prepareExamples([ex]);
      void getPersonalExamples().then((all) => replacePersonalExamples(withLearned(all, ex))).catch(() => {});
    }
    e.lastSeg = null;
    await sayIt({ phrase: p }, confirmed ? "tap" : "lips");
  };

  const onFrame = useCallback(
    (f: FaceFrame) => {
      if (e.step === "home" && f.found) {
        // Eyebrows held up for a second: the same as pressing Lips.
        if ((f.blend.browInnerUp ?? 0) > BROW_UP) {
          if (!e.browSince) e.browSince = f.t;
          else if (f.t - e.browSince > BROW_HOLD_MS) {
            e.browSince = 0;
            startLips();
          }
        } else e.browSince = 0;
      }
      if (e.step !== "lips") return;
      drawLips(overlay.current, document.querySelector(".orb-cam video"), f.found ? f.lips : [], true);
      if (!f.found) return setStatus(FACE_LOST);
      setStatus((s) => (s === FACE_LOST ? "" : s)); // the face is back: clear the warning
      if (performance.now() - e.lipsSince > LISTEN_LIPS_MS) {
        setStatus("Didn't see the lips move. Try again, or tap the mic and say it.");
        setStep("home");
        return;
      }
      const seg = f.feat.length ? e.segmenter.push(f.feat, f.t) : null;
      if (!seg) return;
      if (!e.examples.length) {
        setStatus("The lip library isn't loaded on this device yet: tap the mic for now.");
        setStep("home");
        return;
      }
      const raw = readLips(seg, e.readEx);
      // Each recorded way of saying an answer is its own pattern; they add up to one answer.
      const scores: Record<string, number> = {};
      for (const [k, p] of Object.entries(raw.scores)) scores[k.split("~")[0]] = (scores[k.split("~")[0]] ?? 0) + p;
      const reading = { ...raw, scores };
      const ids = topN(reading.scores, 3);
      if (!ids.length) {
        e.lipsSince = performance.now();
        return setStatus("Didn't catch that. Mouth it again, a little slower.");
      }
      e.lastSeg = seg;
      const urgent = urgentFromLips(reading.scores, e.urgentIds);
      const top = ids[0];
      // Read against other people's lips, it always asks; it speaks by itself only for answers this
      // patient has already confirmed or taught.
      const own = e.examples.some((x) => x.phraseId === top && (x.learned || (whose && x.by === whose)));
      const sure = own && reading.method === "fused" && reading.best >= UNSURE_BELOW && isConfident(reading.scores) && top !== "yes" && top !== "no";
      if (sure && (!urgent || urgent === top)) {
        void learnAndSay(top, false);
        return;
      }
      // Not sure: the patient picks. An urgent answer the lips point to is offered first, and the
      // nurse is alerted before the patient confirms.
      const list = urgent ? [urgent, ...ids.filter((id) => id !== urgent)].slice(0, 3) : ids;
      if (urgent) {
        const p = byId(urgent)!;
        post({ type: "answer", text: forPatient(p), nurseText: forNurse(p), en: p.en, phraseId: p.id, urgent: true, confirmed: false, via: "lips" });
        chime("urgent");
      }
      setChoices(list);
      setStep("pick");
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [e, startLips, byId, post, P, N],
  );

  // ---- voice / whisper -----------------------------------------------------
  const startVoice = async () => {
    begin();
    setStep("voice");
    try {
      await recorder.start();
    } catch {
      setStatus("Microphone blocked: allow it in the browser's address bar.");
      setStep("home");
    }
  };

  const stopVoice = async () => {
    setBusy(true);
    setStatus("Understanding…");
    try {
      const wav = await recorder.stop();
      if (!wav) throw new Error("no audio");
      const { transcript } = await transcribe(wav);
      const text = transcript.trim();
      if (text.length < 2) {
        setStatus("Didn't catch that. Tap the mic and try again, a little louder.");
        setStep("home");
        return;
      }
      const m = matchPhrase(text, e.phrases);
      if (m && m.score >= MATCH_THRESHOLD) return void (await sayIt({ phrase: m.phrase }, "whisper"));
      let nurse = text;
      if (NH || N !== P) {
        try {
          nurse = (await translate(text, N, NH ? "hinglish" : undefined)).text;
        } catch {
          /* offline: say what was said */
        }
      }
      await sayIt({ free: { patient: text, nurse } }, "whisper");
    } catch {
      setStatus("Speech recognition isn't available right now. Try Lips, or try again.");
      setStep("home");
    } finally {
      setBusy(false);
    }
  };

  const cancel = () => {
    void recorder.stop().catch(() => {});
    setStep("home");
    setStatus("");
  };

  const { videoRef, state: camState } = useFace(onFrame);

  const replay = (text: string, lang: Lang) => void speak(text, lang, settings.gender);

  // Each moment has its colour: waiting blue, lips green, voice pink, said blue, urgent orange.
  const look: { shape: MotifShape; color: MotifColor } =
    said?.urgent && step === "said" ? { shape: "temple", color: "orange" }
      : step === "lips" || step === "pick" ? { shape: "arch", color: "green" }
        : step === "voice" ? { shape: "diamond", color: "pink" }
          : { shape: "flower", color: "blue" };

  return (
    <div className={`mono talk2 step-${step}`}>
      <MotifClip id="cam-arch" shape="arch" />
      <div className="corner-motifs" aria-hidden="true">
        <Motif shape="diamond" color="pink" layers={4} className="cm cm-right" />
        <Motif shape="temple" color="orange" layers={5} className="cm cm-bottom" />
        <Motif shape="arch" color="green" layers={3} className="cm cm-left" />
      </div>
      <header className="mono-top">
        <a className="round-btn" href="#/settings" aria-label="Settings"><Menu aria-hidden="true" /></a>
        <span className="mono-brand">Ankahi <span lang="hi">अनकही</span></span>
        <button className="round-btn" onClick={() => setShowPair((v) => !v)} aria-label="Nurse's phone"><BellRing aria-hidden="true" /></button>
      </header>
      <a className="lang-row" href="#/settings" aria-label="Languages">
        <span className="lang-pill">{pName}</span>
        <span className="lang-swap"><ArrowLeftRight aria-hidden="true" /></span>
        <span className="lang-pill">{nName}</span>
      </a>
      <p className="mono-foot top">
        {camState === "denied" ? "Camera blocked: allow it in the address bar" : taught === null ? " " : taught ? `Lip reading ready: ${taught} answers` : "Lip library not loaded yet"}
      </p>

      {nurseSays && (
        <div className="mono-nurse" aria-live="assertive"><b>Nurse:</b> <span lang={P}>{nurseSays}</span></div>
      )}

      <main className="mono-stage">
        {/* The camera is always on (lips are only read after Lips is pressed); it fills the sphere when reading. */}
        <div className={`orb ${step === "voice" ? "listening" : ""} ${step === "lips" ? "camera" : ""}`}>
          <Motif shape={look.shape} color={look.color} layers={step === "voice" ? 7 : step === "home" ? 4 : 5} className="orb-motif" />
          <div className="orb-cam" aria-hidden={step !== "lips"}>
            <video ref={videoRef} playsInline muted />
            <canvas ref={overlay} />
          </div>
        </div>

        {step === "home" && (
          <div className="mono-copy">
            <h1 lang={P}>{tx("want")}</h1>
            <p>{tx("howTo")}</p>
          </div>
        )}
        {step === "lips" && (
          <div className="mono-copy">
            <h1 lang={P}>{tx("mouthNow")}</h1>
            <div className="word-chips">
              {LIP_WORDS.map((w) => <span key={w}>{w}</span>)}
            </div>
          </div>
        )}
        {step === "voice" && (
          <div className="mono-copy">
            <h1 lang={P}>{tx("speakNow")}</h1>
            <p>Hindi, English or Hinglish: any sentence.</p>
          </div>
        )}

        {step === "pick" && (
          <div className="mono-sheet">
            <h2 lang={P}>{tx("which")}</h2>
            <div className="pick-list">
              {choices.map((id, i) => {
                const p = byId(id);
                if (!p) return null;
                return (
                  <button key={id} className={`pick-row talk-card ${i === 0 ? "first" : ""} ${p.urgent ? "urgent" : ""}`} onClick={() => void learnAndSay(id, true)}>
                    <Motif shape={p.urgent ? "temple" : (["flower", "arch", "diamond"] as MotifShape[])[i % 3]} color={p.urgent ? "orange" : (["blue", "green", "pink"] as MotifColor[])[i % 3]} layers={2} className="pick-motif" />
                    <span className="pick-main" lang={P}>{forPatient(p)}</span>
                    {forPatient(p) !== p.en && <span className="pick-sub talk-sub">{p.en}</span>}
                  </button>
                );
              })}
            </div>
            <div className="pick-more">
              {choices.length < CORE.length && (
                <button className="pill-btn" onClick={() => setChoices(CORE.filter((id) => byId(id)))}>{tx("all")} · show all</button>
              )}
              <button className="pill-btn" onClick={startLips}><RotateCcw aria-hidden="true" /> {tx("none")}</button>
            </div>
          </div>
        )}

        {step === "said" && said && (
          <div className={`mono-sheet said ${said.urgent ? "urgent" : ""}`} aria-live="assertive">
            <div className="said-block">
              <span className="said-label">Patient · {pName}</span>
              <p className="said-text" lang={P}>{said.patient}</p>
              <div className="said-actions">
                <button className="round-btn sm" aria-label="Say it again" onClick={() => replay(said.patient, P)}><Volume2 aria-hidden="true" /></button>
              </div>
            </div>
            <div className="said-block">
              <span className="said-label">Said to the nurse · {nName}</span>
              <p className="said-text big talk-said-nurse" lang={N}>{said.nurse}</p>
              <div className="said-actions">
                <button className="round-btn sm" aria-label="Say it again" onClick={() => replay(said.nurse, N)}><Volume2 aria-hidden="true" /></button>
                <button className="round-btn sm" aria-label="Copy" onClick={() => navigator.clipboard?.writeText(said.nurse)}><Copy aria-hidden="true" /></button>
              </div>
            </div>
          </div>
        )}

        {status && <p className="mono-status" role="status">{status}</p>}
      </main>


      <nav className="dock" aria-label="Say something">
        {step === "lips" || step === "pick" ? (
          <button className="dock-side" onClick={cancel} aria-label="Cancel"><span className="dock-icon"><X aria-hidden="true" /></span><span>Cancel</span></button>
        ) : (
          <button className="dock-side" onClick={startLips} aria-label="Mouth it, no sound" disabled={step === "voice"}>
            <span className="dock-icon tint-green"><ScanFace aria-hidden="true" /></span><span>{P === "en" ? "Lips" : `${tx("lips")} · Lips`}</span>
          </button>
        )}
        {step === "voice" ? (
          <button className="dock-mic recording" onClick={() => void stopVoice()} disabled={busy} aria-label="Done"><Square aria-hidden="true" /></button>
        ) : (
          <button className="dock-mic" onClick={() => void startVoice()} aria-label="Say it or whisper" disabled={step === "lips"}><Mic aria-hidden="true" /></button>
        )}
        <button className="dock-side" onClick={() => setShowPair((v) => !v)} aria-label="Nurse's phone">
          <span className="dock-icon tint-orange"><Smartphone aria-hidden="true" /></span><span>{P === "en" ? "Nurse's phone" : `${tx("phone")} · Phone`}</span>
        </button>
      </nav>

      {showPair && (
        <div className="modal-back" onClick={() => setShowPair(false)}>
          <div onClick={(ev) => ev.stopPropagation()}><PairAlerts onClose={() => setShowPair(false)} /></div>
        </div>
      )}
    </div>
  );
}

/** Each recorded way of saying an answer ("Paani", "Water") becomes its own pattern, "water~hi" / "water~en". */
const byVariant = (ex: Example[]) => ex.map((x) => (x.variant ? { ...x, phraseId: `${x.phraseId}~${x.variant}` } : x));

/** The QR code that turns the nurse's phone into the simple alerts screen for this bed. */
export function PairAlerts({ onClose, inline = false }: { onClose?: () => void; inline?: boolean }) {
  const [room] = useState(() => getRoom() ?? newRoom());
  const link = roomLink(room, loadSettings().bedName?.trim() || undefined, "alerts");
  const svg = useMemo(() => {
    const q = qrcode(0, "M");
    q.addData(link);
    q.make();
    return q.createSvgTag({ cellSize: 5, margin: 2, scalable: true });
  }, [link]);
  return (
    <div className={inline ? "pair-inline" : "talk-pair"} role="dialog" aria-label="Connect the nurse's phone">
      <h3>Connect the nurse's phone</h3>
      <div className="qr" dangerouslySetInnerHTML={{ __html: svg }} />
      <p className="small">Scan with the phone's camera. It then buzzes whenever the patient says something. End-to-end encrypted.</p>
      <p className="small"><a href={link} target="_blank" rel="noreferrer">Open the alerts link</a></p>
      {onClose && <button className="pill-btn dark" onClick={onClose}>Close</button>}
    </div>
  );
}
