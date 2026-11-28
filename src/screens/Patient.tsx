import { CameraOff, CircleAlert, Ear, Eye, Hand, Mic, MicVocal, ScanFace, Stethoscope, Volume2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { go } from "../App";
import { Weave, type Entry } from "../components/Weave";
import { KeyNotSetError, rank, transcribe, translate } from "../lib/api";
import { BlinkDetector } from "../lib/blink";
import { listen, send, type ChannelMessage } from "../lib/channel";
import type { FaceFrame } from "../lib/face";
import { classify, featureVector, Segmenter } from "../lib/lips";
import { matchPhrase } from "../lib/match";
import { loadPhrases } from "../lib/phrases";
import { defaultRanking, fromRanking, fuse, isConfident, keywordRanking, normalise, topN } from "../lib/ranking";
import { QuestionRecorder } from "../lib/recorder";
import { loadSettings } from "../lib/settings";
import { speak, speakSoft } from "../lib/speech";
import { getAllExamples } from "../lib/store";
import type { Category, Example, Lang, Phrase, Scores } from "../lib/types";
import { useFace } from "../lib/useFace";
import { WhisperListener } from "../lib/vad";

type Mode = "listening" | "confirm" | "eyes" | "categories";
const ELSE = "__else";
const CATEGORIES: Category[] = ["needs", "body", "people", "feelings", "answers", "urgent"];

const EYES_AFTER_STILL_MS = 8000; // lips still this long while a question waits -> eyes-only
const SCAN_MS = 2000; // each option stays highlighted this long (matches the shuttle animation)
const SCAN_ROUNDS = 3; // give up after this many full passes with no choice
const UNDO_WINDOW_MS = 4000; // two long blinks this soon after speaking = "that was wrong"
const NO_FACE_MS = 3000;
const WHISPER_PAUSE_MS = 1200;

// Short prompts spoken softly to the patient in their own language.
const SAY: Record<string, Record<Lang, string>> = {
  nurseAsks: { hi: "नर्स पूछ रही हैं", en: "The nurse is asking", ta: "நர்ஸ் கேட்கிறார்" },
  blinkPick: { hi: "सही वाले पर पलक झपकाइए", en: "Blink on the right one", ta: "சரியானதில் கண் சிமிட்டுங்கள்" },
  sorry: { hi: "माफ़ कीजिए, फिर से कोशिश करते हैं", en: "Sorry, let me try again", ta: "மன்னிக்கவும், மீண்டும் முயல்கிறேன்" },
  face: { hi: "कृपया कैमरे की ओर देखिए", en: "Please face the camera", ta: "தயவுசெய்து கேமராவைப் பாருங்கள்" },
  whisperAgain: { hi: "कृपया फिर से फुसफुसाइए", en: "Please whisper again", ta: "தயவுசெய்து மீண்டும் கிசுகிசுங்கள்" },
  elseOpt: { hi: "कुछ और", en: "Something else", ta: "வேறு ஏதாவது" },
};

const CATEGORY_LABEL: Record<Category, Record<Lang, string>> = {
  needs: { hi: "ज़रूरतें", en: "Needs", ta: "தேவைகள்" },
  body: { hi: "दर्द कहाँ", en: "Where it hurts", ta: "எங்கே வலி" },
  people: { hi: "लोग", en: "People", ta: "நபர்கள்" },
  feelings: { hi: "भावनाएँ", en: "Feelings", ta: "உணர்வுகள்" },
  answers: { hi: "जवाब", en: "Answers", ta: "பதில்கள்" },
  urgent: { hi: "आपातकाल", en: "Urgent", ta: "அவசரம்" },
};

export function Patient() {
  const settings = useRef(loadSettings()).current;
  const P = settings.patientLang;
  const N = settings.nurseLang;
  const [ready, setReady] = useState(false);
  const [mode, setMode] = useState<Mode>("listening");
  const [options, setOptions] = useState<string[]>([]);
  const [highlight, setHighlight] = useState(0);
  const [status, setStatus] = useState("Getting ready…");
  const [busy, setBusy] = useState(false);
  const [question, setQuestion] = useState("");
  const [spoken, setSpoken] = useState<{ nurse: string; patient: string; en?: string } | null>(null);
  const [recording, setRecording] = useState(false);
  const [whisperHeld, setWhisperHeld] = useState(false);
  const [whisper, setWhisper] = useState("");
  const [handsFree, setHandsFree] = useState(false);
  const [level, setLevel] = useState(0);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [, setTick] = useState(0); // re-render after the context ranking changes

  // Mutable engine state that changes every frame lives in refs, not React state.
  const e = useRef({
    phrases: [] as Phrase[],
    examples: [] as Example[],
    context: {} as Scores,
    lastFused: {} as Scores,
    history: [] as string[],
    mode: "listening" as Mode,
    options: [] as string[],
    highlight: 0,
    pendingQuestion: false,
    lastOutputAt: 0,
    lastOutputId: "",
    noFaceSince: 0,
    faceWarned: false,
    segmenter: new Segmenter(),
    blinks: new BlinkDetector(),
  }).current;
  const recorder = useRef(new QuestionRecorder()).current;
  const whisperRec = useRef(new QuestionRecorder()).current;
  const listener = useRef<WhisperListener | null>(null);
  const byId = useCallback((id: string) => e.phrases.find((p) => p.id === id), [e]);

  /** Sends to the nurse panel and keeps a local copy for this screen's history. */
  const post = useCallback((msg: ChannelMessage) => {
    send(msg);
    setEntries((l) => [...l, { ...msg, at: Date.now() } as Entry].slice(-50));
  }, []);

  /** Speaks with the whisper microphone paused, so Ankahi never hears itself. */
  const say = useCallback(async (run: () => Promise<void>) => {
    listener.current?.setPaused(true);
    setBusy(true);
    try {
      await run();
    } finally {
      setBusy(false);
      setTimeout(() => listener.current?.setPaused(false), 300);
    }
  }, []);

  const setModeOpts = useCallback(
    (m: Mode, opts: string[] = []) => {
      e.mode = m;
      e.options = opts;
      e.highlight = 0;
      setMode(m);
      setOptions(opts);
      setHighlight(0);
    },
    [e],
  );

  useEffect(() => {
    (async () => {
      const [ph, ex] = await Promise.all([loadPhrases(), getAllExamples()]);
      e.phrases = ph;
      e.examples = ex;
      e.context = defaultRanking(ph);
      setReady(true);
      setStatus(
        ex.length
          ? "Ready. Ask the patient a question."
          : "Ready. Whisper or blink to answer. Teach Ankahi to turn on lip reading.",
      );
    })();
  }, [e]);

  // ---- speaking an answer -------------------------------------------------
  const output = useCallback(
    async (phraseId: string, confirmed: boolean, via: "lips" | "eyes" | "whisper") => {
      const p = byId(phraseId);
      if (!p) return;
      const nurseText = p[N];
      e.lastOutputAt = performance.now();
      e.lastOutputId = phraseId;
      e.pendingQuestion = false;
      e.history.push(`Patient: ${p.en}`);
      setSpoken({ nurse: nurseText, patient: p[P], en: p.en });
      setModeOpts("listening");
      setStatus("Speaking…");
      post({ type: "answer", text: p[P], nurseText, phraseId, urgent: p.urgent, confirmed, via });
      await say(() => speak(nurseText, N, settings.gender, `phrase:${p.id}`));
      e.segmenter.reset();
      setStatus("Listening. Whisper or mouth your answer.");
    },
    [byId, e, P, N, settings, setModeOpts, say, post],
  );

  const offerChoices = useCallback(
    (ids: string[], viaEyes: boolean) => {
      if (!ids.length) return;
      setModeOpts(viaEyes ? "eyes" : "confirm", viaEyes ? [...ids, ELSE] : ids);
      setStatus(viaEyes ? "Choose with a long blink." : "Not quite sure. Blink on the right one.");
      speakSoft(SAY.blinkPick[P], P);
      // An urgent phrase near the top alerts the nurse even before confirmation.
      const urgent = ids.map(byId).find((p) => p?.urgent);
      if (urgent) {
        post({ type: "answer", text: urgent[P], nurseText: urgent[N], phraseId: urgent.id, urgent: true, confirmed: false, via: viaEyes ? "eyes" : "lips" });
      }
    },
    [byId, P, N, setModeOpts, post],
  );

  /** A whispered (or Wispr Flow-typed) answer: phrase-bank match first, else translate and speak. */
  const handleWhisper = useCallback(
    async (raw: string) => {
      const text = raw.trim();
      if (text.length < 2) return speakSoft(SAY.whisperAgain[P], P);
      const match = matchPhrase(text, e.phrases);
      if (match) return output(match.phrase.id, true, "whisper");
      let nurseText = text;
      if (N !== P) {
        try {
          nurseText = (await translate(text, N)).text;
        } catch {
          /* key not set or offline: speak what was whispered */
        }
      }
      e.pendingQuestion = false;
      e.history.push(`Patient: ${text}`);
      setSpoken({ nurse: nurseText, patient: text });
      setModeOpts("listening");
      post({ type: "answer", text, nurseText, urgent: false, confirmed: true, via: "whisper" });
      await say(() => speak(nurseText, N, settings.gender));
      setStatus("Listening. Whisper or mouth your answer.");
    },
    [e, P, N, settings, output, say, post, setModeOpts],
  );

  const transcribeWhisper = useCallback(
    async (wav: Blob) => {
      setStatus("Understanding the whisper…");
      try {
        const { transcript } = await transcribe(wav);
        if (transcript.trim()) await handleWhisper(transcript);
        else {
          setStatus("Didn't catch that. Please whisper again.");
          speakSoft(SAY.whisperAgain[P], P);
        }
      } catch (err) {
        setStatus(
          err instanceof KeyNotSetError
            ? "Speech recognition key not set. Use the whisper box with Wispr Flow, or mouth the answer."
            : "Didn't catch that. Please whisper again.",
        );
      }
    },
    [handleWhisper, P],
  );

  // Hands-free whisper listening: for patients who cannot press a button.
  useEffect(() => {
    if (!handsFree) return;
    const l = new WhisperListener(transcribeWhisper, (lv) => setLevel(Math.min(1, lv / 3)));
    listener.current = l;
    l.start().catch((err) => {
      setHandsFree(false);
      if ((err as DOMException)?.name === "NotAllowedError") go("permissions");
    });
    return () => {
      l.stop();
      listener.current = null;
      setLevel(0);
    };
  }, [handsFree, transcribeWhisper]);

  const holdToWhisper = async (down: boolean) => {
    try {
      if (down) {
        listener.current?.setPaused(true);
        setWhisperHeld(true);
        await whisperRec.start();
        return;
      }
      setWhisperHeld(false);
      const wav = await whisperRec.stop();
      listener.current?.setPaused(false);
      if (wav) await transcribeWhisper(wav);
    } catch (err) {
      setWhisperHeld(false);
      listener.current?.setPaused(false);
      if ((err as DOMException)?.name === "NotAllowedError") go("permissions");
    }
  };

  // ---- the nurse's question ------------------------------------------------
  const onQuestion = useCallback(
    async (text: string, fromCategory?: Category) => {
      setQuestion(text);
      e.history.push(`Nurse: ${text}`);
      e.pendingQuestion = true;
      e.segmenter.reset();
      setModeOpts("listening");
      if (fromCategory) {
        const boosted: Scores = {};
        for (const p of e.phrases) boosted[p.id] = (p.category === fromCategory ? 5 : 1) * (p.urgent ? 2 : 1);
        e.context = normalise(boosted);
        setTick((t) => t + 1);
        setStatus("Listening for the answer.");
        return;
      }
      setStatus("Understanding the question…");
      // Tell the patient, softly and in their language, what was asked.
      translate(text, P)
        .then((r) => speakSoft(`${SAY.nurseAsks[P]}: ${r.text}`, P))
        .catch(() => speakSoft(`${SAY.nurseAsks[P]}: ${text}`, P));
      try {
        const r = await rank(text, e.history, e.phrases);
        e.context = fromRanking(r.ranking, e.phrases);
      } catch {
        // No Claude key, offline, or too slow: understand common questions locally.
        e.context = keywordRanking(text, e.phrases);
      }
      setTick((t) => t + 1);
      setStatus("Listening. Whisper it, mouth it, or keep still to use blinks.");
    },
    [e, P, setModeOpts],
  );

  useEffect(
    () =>
      listen((msg) => {
        if (msg.type !== "question") return;
        setEntries((l) => [...l, msg].slice(-50));
        const cat = msg.from === "category" ? (msg.text as Category) : undefined;
        onQuestion(cat ? CATEGORY_LABEL[cat].en : msg.text, cat);
      }),
    [onQuestion],
  );

  const holdToAsk = async (down: boolean) => {
    try {
      if (down) {
        listener.current?.setPaused(true);
        setRecording(true);
        await recorder.start();
        return;
      }
      setRecording(false);
      const wav = await recorder.stop();
      listener.current?.setPaused(false);
      if (!wav) return;
      setStatus("Listening to the nurse…");
      const { transcript } = await transcribe(wav);
      if (transcript.trim()) {
        post({ type: "question", text: transcript, from: "voice" });
        onQuestion(transcript);
      } else setStatus("Didn't catch that. Please repeat the question.");
    } catch (err) {
      setRecording(false);
      listener.current?.setPaused(false);
      if (err instanceof KeyNotSetError) setStatus("Speech recognition key not set. Type the question on the nurse panel.");
      else if ((err as DOMException)?.name === "NotAllowedError") go("permissions");
      else setStatus("Didn't catch that. Please repeat the question.");
    }
  };

  // ---- choosing an option -------------------------------------------------
  const selectOption = useCallback(
    (choice: string | undefined) => {
      if (!choice) return;
      if (choice === ELSE) {
        setModeOpts("categories", CATEGORIES.map((c) => `cat:${c}`));
        setStatus("Pick a group.");
        return;
      }
      if (choice.startsWith("cat:")) {
        const cat = choice.slice(4) as Category;
        setModeOpts("eyes", [...e.phrases.filter((p) => p.category === cat).map((p) => p.id), ELSE]);
        return;
      }
      output(choice, true, e.mode === "confirm" ? "lips" : "eyes");
    },
    [e, output, setModeOpts],
  );

  // ---- every camera frame -------------------------------------------------
  const onFrame = useCallback(
    (f: FaceFrame) => {
      if (!e.phrases.length) return;
      if (!f.found) {
        if (!e.noFaceSince) e.noFaceSince = f.t;
        if (!e.faceWarned && f.t - e.noFaceSince > NO_FACE_MS) {
          e.faceWarned = true;
          setStatus("Face not visible. Move the screen or add light.");
          speakSoft(SAY.face[P], P);
        }
        return;
      }
      e.noFaceSince = 0;
      if (e.faceWarned) {
        e.faceWarned = false;
        setStatus("Listening. Whisper or mouth your answer.");
      }

      const blink = e.blinks.push(f.blend, f.t);
      if (blink === "double" && f.t - e.lastOutputAt < UNDO_WINDOW_MS && e.lastOutputId) {
        const wrong = e.lastOutputId;
        e.lastOutputId = "";
        post({ type: "undo", text: byId(wrong)?.[N] ?? "" });
        speakSoft(SAY.sorry[P], P);
        const pool = Object.keys(e.lastFused).length ? e.lastFused : e.context;
        offerChoices(topN(pool, 3, [wrong]), false);
        return;
      }
      if (blink === "long" && e.mode !== "listening") {
        selectOption(e.options[e.highlight]);
        return;
      }
      if (e.mode !== "listening") return;

      const seg = e.segmenter.push(featureVector(f.blend, f.geo), f.t);
      if (seg) {
        const lip = classify(seg, e.examples);
        if (!Object.keys(lip).length) {
          setStatus("No lip examples yet, so using blinks.");
          offerChoices(topN(e.context, 3), true);
          return;
        }
        const fused = fuse(lip, e.context);
        e.lastFused = fused;
        if (isConfident(fused)) output(topN(fused, 1)[0], true, "lips");
        else offerChoices(topN(fused, 3), false);
        return;
      }
      if (e.pendingQuestion && !e.segmenter.isActive && f.t - e.segmenter.lastMotionAt > EYES_AFTER_STILL_MS) {
        offerChoices(topN(e.context, 3), true);
      }
    },
    [e, P, N, byId, offerChoices, output, selectOption, post],
  );

  // Scanning: move the highlight every 2 s, say each option softly, stop after a few rounds.
  useEffect(() => {
    if (mode === "listening" || !options.length) return;
    const label = (o: string) =>
      o === ELSE ? SAY.elseOpt[P] : o.startsWith("cat:") ? CATEGORY_LABEL[o.slice(4) as Category][P] : byId(o)?.[P] ?? "";
    speakSoft(label(options[0]), P);
    let steps = 0;
    const id = setInterval(() => {
      steps++;
      if (steps >= options.length * SCAN_ROUNDS) {
        setModeOpts("listening");
        setStatus("No choice made. Whisper, mouth or blink when ready.");
        return;
      }
      e.highlight = (e.highlight + 1) % e.options.length;
      setHighlight(e.highlight);
      speakSoft(label(e.options[e.highlight]), P);
    }, SCAN_MS);
    return () => clearInterval(id);
  }, [mode, options, P, byId, e, setModeOpts]);

  // Whisper box (Wispr Flow types here): speak once typing pauses.
  useEffect(() => {
    const text = whisper.trim();
    if (!text) return;
    const id = setTimeout(() => {
      setWhisper("");
      handleWhisper(text);
    }, WHISPER_PAUSE_MS);
    return () => clearTimeout(id);
  }, [whisper, handleWhisper]);

  // Keyboard for caregivers and testing: Space/Enter picks the lit option, Esc cancels.
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (e.mode === "listening" || (ev.target as HTMLElement)?.closest("textarea, input")) return;
      if (ev.key === " " || ev.key === "Enter") {
        ev.preventDefault();
        selectOption(e.options[e.highlight]);
      } else if (ev.key === "Escape") setModeOpts("listening");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [e, selectOption, setModeOpts]);

  const { videoRef, state } = useFace(onFrame);

  const shown = mode === "listening" ? topN(e.context, 3) : options;
  const scanning = mode !== "listening";

  const card = (o: string, i: number) => {
    const lit = scanning && i === highlight;
    if (o === ELSE || o.startsWith("cat:")) {
      const en = o === ELSE ? "Something else" : CATEGORY_LABEL[o.slice(4) as Category].en;
      const native = o === ELSE ? SAY.elseOpt[P] : CATEGORY_LABEL[o.slice(4) as Category][P];
      return (
        <button key={o} className={`answer ${lit ? "lit" : ""}`} onClick={() => selectOption(o)} aria-current={lit || undefined}>
          <span className="en">{en}</span>
          {P !== "en" && <span className="native">{native}</span>}
          {lit && <span key={`s${highlight}`} className="shuttle" aria-hidden="true" />}
        </button>
      );
    }
    const p = byId(o);
    if (!p) return null;
    return (
      <button
        key={o}
        className={`answer ${lit ? "lit" : ""} ${p.urgent ? "urgent" : ""}`}
        onClick={() => (scanning ? selectOption(o) : output(o, true, "eyes"))}
        aria-current={lit || undefined}
      >
        {p.urgent && <span className="pill bad">Urgent</span>}
        <span className="en">{p.en}</span>
        {P !== "en" && <span className="native">{p[P]}</span>}
        <span className="mouth"><ScanFace aria-hidden="true" />Mouth: {p.mouth}</span>
        {lit && <span key={`s${highlight}`} className="shuttle" aria-hidden="true" />}
      </button>
    );
  };

  return (
    <div className="patient">
      <div className="patient-main">
        <section className={`heard ${question ? "" : "empty"}`} aria-live="polite">
          <span className="heard-label"><Stethoscope aria-hidden="true" />The nurse asked</span>
          <span className="heard-text">{question ? `“${question}”` : "Waiting for a question"}</span>
        </section>

        <div className="status" role="status">
          <span className={`status-dot ${busy || recording || whisperHeld ? "busy" : ""}`} aria-hidden="true" />
          {status}
        </div>

        {scanning && (
          <p className="choose-hint">
            <Eye aria-hidden="true" />
            Hold a blink for half a second when your answer lights up. A caregiver can tap a card or press Space.
          </p>
        )}

        <div className={`answers ${scanning ? "scanning" : ""} ${shown.length > 3 ? "many" : ""}`}>
          {ready && shown.map(card)}
        </div>

        {spoken && (
          <section className="spoken" aria-live="assertive">
            <Volume2 aria-hidden="true" />
            <div>
              <b>{spoken.nurse}</b>
              {spoken.patient !== spoken.nurse && <span>{spoken.patient}</span>}
              {spoken.en && spoken.en !== spoken.nurse && <small>English: {spoken.en}</small>}
            </div>
          </section>
        )}

        <section className="panel">
          <div className="panel-head">
            <h2>Conversation</h2>
            <span className="muted small">Indigo is the nurse, turmeric is the patient</span>
          </div>
          <Weave entries={entries} limit={6} empty="The conversation will appear here." />
        </section>
      </div>

      <aside className="patient-side">
        <section className="side-card">
          <h3><MicVocal aria-hidden="true" />Patient's whisper</h3>
          <label className="switch">
            <input type="checkbox" checked={handsFree} onChange={(ev) => setHandsFree(ev.target.checked)} />
            <span className="track" aria-hidden="true" />
            Listen hands-free
          </label>
          {handsFree && (
            <span className="meter" role="meter" aria-label="Microphone level" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(level * 100)}>
              <span style={{ width: `${Math.round(level * 100)}%` }} />
            </span>
          )}
          <button
            className={`btn hold ${whisperHeld ? "live" : "secondary"}`}
            onPointerDown={() => holdToWhisper(true)}
            onPointerUp={() => holdToWhisper(false)}
            onPointerCancel={() => whisperHeld && holdToWhisper(false)}
            onPointerLeave={() => whisperHeld && holdToWhisper(false)}
          >
            <Ear aria-hidden="true" />
            {whisperHeld ? "Listening… release to send" : "Hold to whisper"}
          </button>
          <label className="field">
            <span>Or whisper with Wispr Flow</span>
            <textarea
              value={whisper}
              onChange={(ev) => setWhisper(ev.target.value)}
              placeholder="Click here and whisper with Wispr Flow. Ankahi says it out loud."
            />
          </label>
        </section>

        <section className="side-card">
          <h3><Stethoscope aria-hidden="true" />Nurse</h3>
          <button
            className={`btn hold ${recording ? "live-nurse" : ""}`}
            onPointerDown={() => holdToAsk(true)}
            onPointerUp={() => holdToAsk(false)}
            onPointerCancel={() => recording && holdToAsk(false)}
            onPointerLeave={() => recording && holdToAsk(false)}
          >
            <Mic aria-hidden="true" />
            {recording ? "Listening… release to send" : "Hold to ask a question"}
          </button>
          <button className="btn quiet" onClick={() => offerChoices(topN(e.context, 3), true)} disabled={!ready}>
            <Hand aria-hidden="true" />
            Let the patient choose by blinking
          </button>
        </section>

        <section className="side-card">
          <h3><ScanFace aria-hidden="true" />Lips and blinks</h3>
          <div className="mini-cam">
            <video ref={videoRef} muted playsInline />
            {state !== "ready" && (
              <div className="camera-empty">
                {state === "loading" ? <ScanFace aria-hidden="true" /> : <CameraOff aria-hidden="true" />}
                <span>{state === "loading" ? "Starting camera…" : "Camera unavailable. Whispering still works."}</span>
                {state !== "loading" && <a href="#/permissions">How to allow the camera</a>}
              </div>
            )}
          </div>
          {!e.examples.length && ready && (
            <p className="hint">
              <CircleAlert aria-hidden="true" width={14} height={14} style={{ verticalAlign: "-2px" }} /> No lip examples yet.{" "}
              <a href="#/record">Teach Ankahi</a> to turn on lip reading.
            </p>
          )}
        </section>
      </aside>
    </div>
  );
}
