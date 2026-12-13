// The simple bedside screen: one big button. The patient chooses how to say it (silent lips, or
// voice / whisper); Ankahi says it out loud in the nurse's language and the nurse's phone is told.
// Everything underneath is the same engine as the full bedside screen (Patient.tsx).
import { ArrowLeft, Mic, RotateCcw, ScanFace, Smartphone, Square } from "lucide-react";
import qrcode from "qrcode-generator";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { transcribe, translate } from "../lib/api";
import { getRoom, listen, newRoom, roomLink, send, type ChannelMessage } from "../lib/channel";
import type { FaceFrame } from "../lib/face";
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
import { LANG_LABEL, type Example, type Lang, type Phrase } from "../lib/types";
import { useFace } from "../lib/useFace";
import { useWakeLock } from "../lib/wakelock";
import { CORE } from "./Collect";
import { drawLips } from "./Patient";

type Step = "home" | "choose" | "lips" | "voice" | "pick" | "said";

// The patient reads these: in their language (Hindi and Tamil written by us), with English underneath.
const T: Record<string, Partial<Record<Lang, string>> & { en: string }> = {
  want: { en: "I want to say something", hi: "मुझे कुछ कहना है", ta: "நான் ஒன்று சொல்ல வேண்டும்" },
  how: { en: "How do you want to say it?", hi: "कैसे कहना चाहेंगे?", ta: "எப்படிச் சொல்ல விரும்புகிறீர்கள்?" },
  lips: { en: "Mouth it, no sound", hi: "होंठ हिलाकर, बिना आवाज़", ta: "சத்தம் இல்லாமல், உதட்டால்" },
  voice: { en: "Say it or whisper", hi: "बोलकर या फुसफुसाकर", ta: "பேசி அல்லது கிசுகிசுத்து" },
  mouthNow: { en: "Mouth one of these, big and slow", hi: "इनमें से एक शब्द होंठों से बोलिए, बड़ा और धीरे", ta: "இவற்றில் ஒன்றை உதட்டால் சொல்லுங்கள்" },
  speakNow: { en: "Speak or whisper now, then tap Done", hi: "अब बोलिए या फुसफुसाइए, फिर ‘हो गया’ दबाइए", ta: "இப்போது பேசுங்கள், பிறகு ‘முடிந்தது’ அழுத்துங்கள்" },
  done: { en: "Done", hi: "हो गया", ta: "முடிந்தது" },
  which: { en: "Is it this? Tap the right one", hi: "क्या यही कहना है? सही वाला छुइए", ta: "இதுவா? சரியானதைத் தொடுங்கள்" },
  none: { en: "Try again", hi: "फिर से", ta: "மீண்டும்" },
  all: { en: "None of these: show all", hi: "इनमें से कोई नहीं: सब दिखाइए", ta: "இவை இல்லை: அனைத்தையும் காட்டு" },
  back: { en: "Back", hi: "वापस", ta: "பின்செல்" },
  again: { en: "Say something else", hi: "कुछ और कहना है", ta: "வேறு ஏதாவது சொல்ல" },
};

/** What the lips can read without training: the words the lip library was recorded with. */
const LIP_WORDS = ["Water", "Pain", "Yes", "No", "Can't breathe", "Nurse", "Bathroom", "Thank you"];
const LISTEN_LIPS_MS = 12000; // no lip movement in this time: offer to try again or use the voice
const BROW_UP = 0.55;
const BROW_HOLD_MS = 1000; // eyebrows held up for a second on the home screen = the big button

export function Talk() {
  const settings = useRef(loadSettings()).current;
  const P = settings.patientLang;
  const N = settings.nurseLang;
  const say2 = (k: keyof typeof T) => ({ main: T[k][P] ?? T[k].en, en: T[k].en });
  /** A small button label: the patient's language, then English. */
  const both = (k: keyof typeof T) => (say2(k).main === T[k].en ? T[k].en : `${say2(k).main} · ${T[k].en}`);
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
    urgentIds: new Set<string>(),
    segmenter: new Segmenter(),
    lipsSince: 0,
    lastSeg: null as number[][] | null,
    readEx: [] as Example[], // the examples as read: each way of saying an answer is its own pattern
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
      // No training needed: everyone's takes (the ready-made lip library, recorded once by several
      // people), plus anything this patient confirmed, which makes it personal over time.
      // No training needed: the ready-made lip library (the team's takes of 8 everyday English words,
      // which read far better than the short Hindi ones), plus every answer this patient confirms.
      const seen = new Set<string>();
      e.examples = ex.filter((x) => {
        const libraryTake = x.by?.startsWith("starter") && !(x.variant === "hi" && x.phraseId !== "bathroom");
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

  const post = useCallback(
    (msg: ChannelMessage) => send(msg, { bed: loadSettings().bedName?.trim() || undefined }),
    [],
  );

  // The nurse's phone answered ("I'm on it"): say it here in the patient's language.
  useEffect(
    () =>
      listen((msg) => {
        if (msg.type !== "reply") return;
        const preset = REPLIES.find((r) => r.id === msg.id);
        const text = preset ? preset.text[P] : msg.text;
        setNurseSays(text);
        void speak(text, P, settings.gender === "male" ? "female" : "male", preset ? `reply:${preset.id}` : undefined, { ownVoice: false });
      }),
    [P, settings],
  );

  /** Says a phrase-bank answer (or free text) out loud in the nurse's language and tells the phone. */
  const sayIt = useCallback(
    async (answer: { phrase?: Phrase; free?: { patient: string; nurse: string } }, via: "lips" | "whisper" | "tap") => {
      const p = answer.phrase;
      const nurseText = p ? p[N] : answer.free!.nurse;
      const patientText = p ? p[P] : answer.free!.patient;
      const urgent = p ? !!p.urgent : soundsUrgent(`${answer.free!.patient} ${answer.free!.nurse}`);
      setSaid({ nurse: nurseText, patient: patientText, urgent });
      setStep("said");
      setStatus("");
      if (urgent) chime("urgent");
      post({ type: "answer", text: patientText, nurseText, en: p?.en, phraseId: p?.id, urgent, call: p?.call, confirmed: true, via });
      await speak(nurseText, N, settings.gender, p ? `phrase2:${p.id}` : undefined);
    },
    [N, P, settings, post, setStep],
  );

  // ---- the big button -----------------------------------------------------
  const start = useCallback(() => {
    unlockAudio();
    setSaid(null);
    setNurseSays("");
    setStep("choose");
    post({ type: "status", text: "The patient wants to say something" });
  }, [post, setStep]);

  // ---- lips ----------------------------------------------------------------
  const startLips = () => {
    e.segmenter.reset();
    e.lipsSince = performance.now();
    setStatus("");
    setStep("lips");
  };

  const onFrame = useCallback(
    (f: FaceFrame) => {
      if (e.step === "home" && f.found) {
        // Eyebrows held up for a second: the same as pressing the big button.
        if ((f.blend.browInnerUp ?? 0) > BROW_UP) {
          if (!e.browSince) e.browSince = f.t;
          else if (f.t - e.browSince > BROW_HOLD_MS) {
            e.browSince = 0;
            start();
          }
        } else e.browSince = 0;
      }
      if (e.step !== "lips") return;
      drawLips(overlay.current, document.querySelector(".talk-cam video"), f.found ? f.lips : [], true);
      if (!f.found) return setStatus("Face not visible. Face the screen, with light on your face.");
      if (performance.now() - e.lipsSince > LISTEN_LIPS_MS) {
        setStatus("Didn't see the lips move. Try again, or say it out loud.");
        setStep("choose");
        return;
      }
      const seg = f.feat.length ? e.segmenter.push(f.feat, f.t) : null;
      if (!seg) return;
      if (!e.examples.length) {
        setStatus("The lip library is not recorded on this device yet: use the voice for now.");
        setStep("choose");
        return;
      }
      const raw = readLips(seg, e.readEx);
      // "Paani" and "Water" are read as separate patterns, then added up as one answer.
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
      // Read against other people's lips, it always asks: the patient taps the right one. It speaks by
      // itself only for answers this patient has already confirmed or taught.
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
        post({ type: "answer", text: p[P], nurseText: p[N], en: p.en, phraseId: p.id, urgent: true, confirmed: false, via: "lips" });
        chime("urgent");
      }
      setChoices(list);
      setStep("pick");
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [e, start, byId, post, P, N],
  );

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

  // ---- voice / whisper -----------------------------------------------------
  const startVoice = async () => {
    setStatus("");
    setStep("voice");
    try {
      await recorder.start();
    } catch {
      setStatus("Microphone blocked: allow it in the browser's address bar.");
      setStep("choose");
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
        setStatus("Didn't catch that. Try again, a little louder.");
        setStep("choose");
        return;
      }
      const m = matchPhrase(text, e.phrases);
      if (m && m.score >= MATCH_THRESHOLD) return void (await sayIt({ phrase: m.phrase }, "whisper"));
      let nurse = text;
      if (N !== P) {
        try {
          nurse = (await translate(text, N)).text;
        } catch {
          /* offline: say what was said */
        }
      }
      await sayIt({ free: { patient: text, nurse } }, "whisper");
    } catch {
      setStatus("Speech recognition is not available. Try the lips, or try again.");
      setStep("choose");
    } finally {
      setBusy(false);
    }
  };

  const { videoRef, state: camState } = useFace(onFrame);

  // After an answer has been said, the home screen comes back by itself.
  useEffect(() => {
    if (step !== "said") return;
    const id = setTimeout(() => setStep("home"), 15000);
    return () => clearTimeout(id);
  }, [step, setStep]);

  const big = (k: keyof typeof T) => {
    const t = say2(k);
    return (
      <>
        <span className="talk-main" lang={P}>{t.main}</span>
        {t.main !== t.en && <span className="talk-sub">{t.en}</span>}
      </>
    );
  };

  return (
    <div className={`talk step-${step}`}>
      {nurseSays && step !== "said" && (
        <div className="talk-nurse" aria-live="assertive"><b>Nurse:</b> <span lang={P}>{nurseSays}</span></div>
      )}

      {step === "home" && (
        <button className="talk-big" onClick={start}>
          {big("want")}
        </button>
      )}

      {step === "choose" && (
        <div className="talk-choose">
          <h1>{big("how")}</h1>
          <div className="talk-two">
            <button className="talk-option" onClick={startLips}>
              <ScanFace aria-hidden="true" />
              {big("lips")}
            </button>
            <button className="talk-option" onClick={() => void startVoice()}>
              <Mic aria-hidden="true" />
              {big("voice")}
            </button>
          </div>
        </div>
      )}

      <div className={`talk-cam ${step === "lips" ? "on" : ""}`} aria-hidden={step !== "lips"}>
        <video ref={videoRef} playsInline muted />
        <canvas ref={overlay} />
        {step === "lips" && (
          <div className="talk-cue">
            {big("mouthNow")}
            <div className="talk-words">{LIP_WORDS.map((w) => <span key={w}>{w}</span>)}</div>
          </div>
        )}
      </div>

      {step === "voice" && (
        <div className="talk-voice">
          <div className="talk-pulse" aria-hidden="true"><Mic /></div>
          <p className="talk-cue-text">{big("speakNow")}</p>
          <button className="talk-done" onClick={() => void stopVoice()} disabled={busy}>
            <Square aria-hidden="true" />
            {big("done")}
          </button>
        </div>
      )}

      {step === "pick" && (
        <div className="talk-pick">
          <h2>{big("which")}</h2>
          <div className="talk-cards">
            {choices.map((id, i) => {
              const p = byId(id);
              if (!p) return null;
              return (
                <button key={id} className={`talk-card ${i === 0 ? "first" : ""} ${p.urgent ? "urgent" : ""}`} onClick={() => void learnAndSay(id, true)}>
                  <span className="talk-main" lang={P}>{p[P]}</span>
                  {p[P] !== p.en && <span className="talk-sub">{p.en}</span>}
                </button>
              );
            })}
          </div>
          <div className="row talk-pick-more">
            {choices.length < CORE.length && (
              <button className="btn secondary lg" onClick={() => setChoices(CORE.filter((id) => byId(id)))}>
                {both("all")}
              </button>
            )}
            <button className="btn secondary lg" onClick={startLips}>
              <RotateCcw aria-hidden="true" />
              {both("none")}
            </button>
          </div>
        </div>
      )}

      {step === "said" && said && (
        <div className={`talk-said ${said.urgent ? "urgent" : ""}`} aria-live="assertive">
          <p className="talk-said-nurse" lang={N}>“{said.nurse}”</p>
          {said.patient !== said.nurse && <p className="talk-said-patient" lang={P}>{said.patient}</p>}
          <p className="muted">Said out loud in {LANG_LABEL[N]}. The nurse's phone has it.</p>
          {nurseSays && <div className="talk-nurse inline"><b>Nurse:</b> <span lang={P}>{nurseSays}</span></div>}
          <button className="talk-again" onClick={start}>{big("again")}</button>
        </div>
      )}

      {step !== "home" && step !== "said" && (
        <button className="btn quiet talk-back" onClick={() => { void recorder.stop().catch(() => {}); setStep("home"); setStatus(""); }}>
          <ArrowLeft aria-hidden="true" /> {both("back")}
        </button>
      )}

      {status && <p className="talk-status" role="status">{status}</p>}

      <footer className="talk-foot">
        <span>{LANG_LABEL[P]} → {LANG_LABEL[N]}{settings.bedName ? ` · ${settings.bedName}` : ""}</span>
        <span>
          {camState === "denied" ? "Camera blocked" : taught === null ? "" : taught ? `Lip reading ready: ${taught} answers` : "Lip library not recorded yet"}
        </span>
        <span className="talk-links">
          <button className="link" onClick={() => setShowPair((v) => !v)}><Smartphone aria-hidden="true" width={14} height={14} /> Nurse's phone</button>
          <a href="#/setup">Settings</a>
          <a href="#/patient">Advanced</a>
        </span>
      </footer>
      {showPair && <PairAlerts onClose={() => setShowPair(false)} />}
    </div>
  );
}

/** Each recorded way of saying an answer ("Paani", "Water") becomes its own pattern, "water~hi" / "water~en". */
const byVariant = (ex: Example[]) => ex.map((x) => (x.variant ? { ...x, phraseId: `${x.phraseId}~${x.variant}` } : x));

/** The QR code that turns the nurse's phone into the simple alerts screen for this bed. */
function PairAlerts({ onClose }: { onClose: () => void }) {
  const [room] = useState(() => getRoom() ?? newRoom());
  const link = roomLink(room, loadSettings().bedName?.trim() || undefined, "alerts");
  const svg = useMemo(() => {
    const q = qrcode(0, "M");
    q.addData(link);
    q.make();
    return q.createSvgTag({ cellSize: 5, margin: 2, scalable: true });
  }, [link]);
  return (
    <div className="talk-pair" role="dialog" aria-label="Connect the nurse's phone">
      <h3>Connect the nurse's phone</h3>
      <div className="qr" dangerouslySetInnerHTML={{ __html: svg }} />
      <p className="small">Scan with the phone's camera. The phone then buzzes whenever the patient says something. End-to-end encrypted.</p>
      <p className="small"><a href={link} target="_blank" rel="noreferrer">Open the alerts link</a></p>
      <button className="btn" onClick={onClose}>Close</button>
    </div>
  );
}
