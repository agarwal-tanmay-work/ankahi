import { CameraOff, CircleAlert, Ear, Eye, Hand, HeartHandshake, Hourglass, Mic, MicVocal, ScanFace, Sparkles, Stethoscope, Volume2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { go } from "../App";
import { PairNurse } from "../components/PairNurse";
import { Weave, type Entry } from "../components/Weave";
import { getHealth, KeyNotSetError, rank, transcribe, translate } from "../lib/api";
import { BlinkDetector } from "../lib/blink";
import { listen, send, type ChannelMessage } from "../lib/channel";
import type { FaceFrame } from "../lib/face";
import { CATEGORY_LABEL, ELSE_LABEL, REPLIES } from "../lib/i18n";
import { isV2 } from "../lib/lipencoder";
import { loadLipReader, prepareExamples, readLips, UNSURE_BELOW } from "../lib/lipreader";
import { Segmenter } from "../lib/lips";
import { loadLipWord, wordScores, type LipWordModel } from "../lib/lipword";
import { matchPhrase, MATCH_THRESHOLD, similarity, soundsUrgent } from "../lib/match";
import { examplesFor, GUEST, GUEST_PHRASES, learnedCount, phrasesTaught, withLearned } from "../lib/people";
import { loadPhrases } from "../lib/phrases";
import { defaultRanking, fromRanking, fuse, keywordRanking, mayAutoSpeak, normalise, topN, understands, urgentFromLips } from "../lib/ranking";
import { QuestionRecorder } from "../lib/recorder";
import { loadSettings } from "../lib/settings";
import { chime, speak } from "../lib/speech";
import { writtenIn } from "../lib/script";
import { getAllExamples, getPersonalExamples, replacePersonalExamples } from "../lib/store";
import { holdHandlers } from "../lib/hold";
import { useWakeLock } from "../lib/wakelock";
import { LANG_LABEL, type Category, type Example, type Lang, type Phrase, type Scores } from "../lib/types";
import { useFace } from "../lib/useFace";
import { WhisperListener } from "../lib/vad";

type Mode = "listening" | "confirm" | "eyes" | "categories";
const ELSE = "__else";
const CATEGORIES: Category[] = ["needs", "body", "people", "feelings", "answers", "urgent"];

// Ankahi only reads the lips during an "answer window": it opens when the nurse
// asks something (or someone presses "Patient wants to say something") and closes
// after an answer or this long. Outside the window nothing is ever spoken, so the
// app never talks by itself while people chat near the bed.
const ANSWER_WINDOW_MS = 20000;
const SCAN_MS = 2000; // each option stays highlighted this long (matches the shuttle animation)
const SCAN_ROUNDS = 3; // give up after this many full passes with no choice
const UNDO_WINDOW_MS = 10000; // two long blinks within 10 s after the answer was said = "that was wrong"
const LEARN_WITHIN_MS = 60000; // a confirmation teaches the segment read in the last minute, never an older one
const ESCALATE_MS = 60000; // an urgent alert with no reply from the nurse for a minute sounds at the bedside
const MIC_BLOCKED = "Microphone blocked: allow it in the browser's address bar, or type on the nurse panel.";
/** End-to-end tests ask for the segments the bedside read (scripts/e2e-lips.mjs). */
const E2E = typeof localStorage !== "undefined" && localStorage.getItem("ankahi-e2e") === "1"; // two long blinks this soon after speaking = "that was wrong"
const NO_FACE_MS = 3000;
const WHISPER_PAUSE_MS = 1200;


/** The nurse's quick questions, as asked; the bedside translates them into the patient's language. */
const CATEGORY_QUESTION: Record<Category, string> = {
  needs: "Do you need something?",
  body: "Where does it hurt?",
  people: "Who should I call?",
  feelings: "How do you feel?",
  answers: "Please answer yes or no.",
  urgent: "Is it urgent?",
};

export function Patient({ stage = false }: { stage?: boolean }) {
  const settings = useRef(loadSettings()).current;
  const P = settings.patientLang;
  const N = settings.nurseLang;
  // "#/patient?try=1": a visitor who just taught three answers ("Try it with your own face").
  // The bedside reads one person's lips at a time: the guest's now, the patient's otherwise.
  const tryMode = /[?&]try=1/.test(window.location.hash);
  const whoseLips = tryMode ? GUEST : localStorage.getItem("ankahi-by") ?? "";
  const [taughtCount, setTaughtCount] = useState(0);
  const [learned, setLearned] = useState(0); // confirmed lip readings kept as examples
  const [ready, setReady] = useState(false);
  const [mode, setMode] = useState<Mode>("listening");
  const [options, setOptions] = useState<string[]>([]);
  const [highlight, setHighlight] = useState(0);
  const [status, setStatus] = useState("Getting ready…");
  const [busy, setBusy] = useState(false);
  const [question, setQuestion] = useState("");
  const [questionLocal, setQuestionLocal] = useState(""); // the question in the patient's language
  useWakeLock();
  const [nurseSays, setNurseSays] = useState<{ text: string; en: string } | null>(null);
  const [escalate, setEscalate] = useState(false); // an urgent alert went unanswered for a minute
  const [spoken, setSpoken] = useState<{ nurse: string; patient: string; en?: string } | null>(null);
  const [recording, setRecording] = useState(false);
  const [whisperHeld, setWhisperHeld] = useState(false);
  const [whisper, setWhisper] = useState("");
  const [handsFree, setHandsFree] = useState(false);
  const [level, setLevel] = useState(0);
  const [windowOpen, setWindowOpen] = useState(false);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [insight, setInsight] = useState<Insight | null>(null);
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
    answerUntil: 0, // lips are read only while the frame time is before this
    lastOutputAt: 0,
    lastOutputId: "",
    noFaceSince: 0,
    faceWarned: false,
    segmenter: new Segmenter(),
    model: null as LipWordModel | null,
    crops: [] as Uint8ClampedArray[], // recent mouth crops for the word model
    blinks: new BlinkDetector(),
    browSince: 0, // eyebrows held up since (patient-initiated call)
    lastCallAt: 0,
    lastUrgentId: "", // urgent alert already sent in this answer window
    lastQuestion: "", // the nurse's latest question (hands-free listening must not answer with it)
    urgentIds: new Set<string>(), // phrases a question may never push down
    urgentSentAt: 0, // when an urgent alert went to the nurse without a reply yet
    llm: false, // Claude configured on the server (otherwise questions are understood on the device)
    qCache: new Map<string, string>(), // questions already translated into the patient's language
    lastSeg: null as { frames: number[][]; at: number } | null, // the last mouthed segment read against examples
  }).current;
  const recorder = useRef(new QuestionRecorder()).current;
  const whisperRec = useRef(new QuestionRecorder()).current;
  const listener = useRef<WhisperListener | null>(null);
  const mouthView = useRef<HTMLCanvasElement | null>(null);
  const overlay = useRef<HTMLCanvasElement | null>(null);
  const byId = useCallback((id: string) => e.phrases.find((p) => p.id === id), [e]);

  /** Sends to the nurse panel and keeps a local copy for this screen's history. */
  const post = useCallback((msg: ChannelMessage) => {
    send(msg, { bed: loadSettings().bedName?.trim() || undefined });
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

  /** Opens the answer window: Ankahi reads the lips until an answer or the timeout. When the
   *  patient starts (eyebrows, or the button), the last question no longer shapes the answer. */
  const openWindow = useCallback(
    (by: "question" | "patient" = "patient") => {
      e.answerUntil = performance.now() + ANSWER_WINDOW_MS;
      e.lastUrgentId = "";
      e.segmenter.reset();
      if (by === "patient") {
        e.context = defaultRanking(e.phrases);
        e.lastFused = {};
        setQuestion("");
        setQuestionLocal("");
        setTick((t) => t + 1);
      }
      setWindowOpen(true);
    },
    [e],
  );

  const closeWindow = useCallback(() => {
    e.answerUntil = 0;
    e.pendingQuestion = false;
    setWindowOpen(false);
  }, [e]);

  useEffect(() => {
    (async () => {
      const [ph, ex, model] = await Promise.all([loadPhrases(), getAllExamples(), loadLipWord(), loadLipReader()]);
      e.model = model;
      e.phrases = ph;
      e.examples = examplesFor(ex.filter(isV2), whoseLips);
      setTaughtCount(phrasesTaught(e.examples));
      setLearned(learnedCount(e.examples));
      e.urgentIds = new Set(ph.filter((p) => p.urgent).map((p) => p.id));
      void getHealth().then((h) => (e.llm = h.keys.llm)).catch(() => (e.llm = false));
      void prepareExamples(e.examples);
      e.context = defaultRanking(ph);
      setReady(true);
      setStatus("Waiting for the nurse's question.");
    })();
  }, [e]);

  // ---- speaking an answer -------------------------------------------------
  const output = useCallback(
    async (phraseId: string, confirmed: boolean, via: "lips" | "eyes" | "whisper" | "tap", sure?: number) => {
      const p = byId(phraseId);
      if (!p) return;
      const nurseText = p[N];
      // An unconfirmed urgent alert that the patient did not choose is withdrawn on the nurse's phone.
      if (e.lastUrgentId && e.lastUrgentId !== phraseId) {
        post({ type: "resolve", phraseId: e.lastUrgentId, text: `${p[N]} (${p.en})` });
        e.lastUrgentId = "";
        e.urgentSentAt = 0;
      }
      if (p.urgent) e.urgentSentAt = Date.now();
      e.lastOutputAt = performance.now();
      e.lastOutputId = phraseId;
      e.pendingQuestion = false;
      e.history.push(`Patient: ${p.en}`);
      setSpoken({ nurse: nurseText, patient: p[P], en: p.en });
      setModeOpts("listening");
      closeWindow();
      setStatus("Speaking…");
      post({ type: "answer", text: p[P], nurseText, en: p.en, phraseId, urgent: p.urgent, call: p.call, confirmed, via, ...(sure !== undefined ? { p: Math.round(sure * 100) / 100 } : {}) });
      await say(() => speak(nurseText, N, settings.gender, `phrase2:${p.id}`));
      e.lastOutputAt = performance.now(); // the undo window starts once the answer has been heard
      e.segmenter.reset();
      setStatus("Said it. Waiting for the next question.");
    },
    [byId, e, P, N, settings, setModeOpts, say, post, closeWindow],
  );

  const offerChoices = useCallback(
    (ids: string[], viaEyes: boolean, alertId?: string) => {
      if (!ids.length) return;
      // Choosing by blinking from scratch is not an answer to the last mouthed segment.
      if (viaEyes) e.lastSeg = null;
      setModeOpts(viaEyes ? "eyes" : "confirm", viaEyes ? [...ids, ELSE] : ids);
      setStatus(viaEyes ? "Hold a long blink when the right answer lights up." : "Not quite sure. Blink when the right one lights up, or tap it.");
      // The urgent phrase the lips point to alerts the nurse before confirmation (never one that is
      // merely on screen); it is withdrawn if the patient chooses something else.
      const urgent = alertId ? byId(alertId) : undefined;
      if (urgent && urgent.id !== e.lastUrgentId) {
        e.lastUrgentId = urgent.id;
        e.urgentSentAt = Date.now();
        post({ type: "answer", text: urgent[P], nurseText: urgent[N], en: urgent.en, phraseId: urgent.id, urgent: true, confirmed: false, via: "lips" });
      }
    },
    [byId, e, P, N, setModeOpts, post],
  );

  /** A whispered (or Wispr Flow-typed) answer: phrase-bank match first, else translate and speak. */
  const handleWhisper = useCallback(
    async (raw: string) => {
      const text = raw.trim();
      if (text.length < 2) return setStatus("Didn't catch that. Please whisper again.");
      // A close match is the phrase itself; a keyword hit ("ghar jaana hai") is said as written.
      const match = matchPhrase(text, e.phrases);
      if (match && match.score >= MATCH_THRESHOLD) return output(match.phrase.id, true, "whisper");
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
      closeWindow();
      // Free text is screened for urgent words ("saans nahi aa rahi", "chest pain", "khoon"...).
      const urgent = soundsUrgent(`${text} ${nurseText}`);
      if (urgent) e.urgentSentAt = Date.now();
      post({ type: "answer", text, nurseText, urgent, confirmed: true, via: "whisper" });
      await say(() => speak(nurseText, N, settings.gender));
      setStatus("Said it. Waiting for the next question.");
    },
    [e, P, N, settings, output, say, post, setModeOpts, closeWindow],
  );

  const transcribeWhisper = useCallback(
    async (wav: Blob, handsFreeTurn = false) => {
      // Hands-free listening hears the whole ward: only an answer to a question counts, and nothing
      // is sent to speech recognition outside the answer window.
      if (handsFreeTurn && !e.answerUntil) return;
      setStatus("Understanding the whisper…");
      try {
        const { transcript } = await transcribe(wav);
        const t = transcript.trim();
        if (handsFreeTurn && t && (t.endsWith("?") || (e.lastQuestion && similarity(t, e.lastQuestion) >= 0.6))) {
          setStatus("That sounded like the question. Waiting for the patient's answer.");
          return;
        }
        if (t) await handleWhisper(transcript);
        else setStatus("Didn't catch that. Please whisper again.");
      } catch (err) {
        setStatus(
          err instanceof KeyNotSetError
            ? "Speech recognition key not set. Use the whisper box with Wispr Flow, or mouth the answer."
            : "Didn't catch that. Please whisper again.",
        );
      }
    },
    [e, handleWhisper],
  );

  // Hands-free whisper listening: for patients who cannot press a button.
  useEffect(() => {
    if (!handsFree) return;
    const l = new WhisperListener((wav) => transcribeWhisper(wav, true), (lv) => setLevel(Math.min(1, lv / 3)));
    listener.current = l;
    l.start().catch((err) => {
      setHandsFree(false);
      if ((err as DOMException)?.name === "NotAllowedError") setStatus(MIC_BLOCKED);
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
      if ((err as DOMException)?.name === "NotAllowedError") setStatus(MIC_BLOCKED);
    }
  };

  // ---- the nurse's question ------------------------------------------------
  /** The nurse answered: show it big and say it out loud in the patient's language (never in the patient's own voice). */
  const onReply = useCallback(
    async (msg: { id?: string; text: string }) => {
      setEntries((l) => [...l, { type: "reply", id: msg.id, text: msg.text, at: Date.now() } as Entry].slice(-50));
      e.urgentSentAt = 0; // the nurse answered: no need to call for help at the bedside
      setEscalate(false);
      const preset = REPLIES.find((r) => r.id === msg.id);
      let text = preset ? preset.text[P] : msg.text;
      if (!preset && !writtenIn(msg.text, P)) {
        try {
          text = (await translate(msg.text, P)).text;
        } catch {
          /* show it as typed */
        }
      }
      setNurseSays({ text, en: preset ? preset.text.en : msg.text });
      await say(() => speak(text, P, settings.gender === "male" ? "female" : "male", preset ? `reply:${preset.id}` : undefined, { ownVoice: false }));
    },
    [P, settings, say],
  );

  /** The question in the patient's language (translated unless already written in it), or "". */
  const toPatient = useCallback(
    async (text: string): Promise<string> => {
      if (writtenIn(text, P) && (P !== "en" || !/[\u0900-\u0DFF]/.test(text))) return "";
      const key = `${P}:${text}`;
      const cached = e.qCache.get(key);
      if (cached !== undefined) return cached;
      try {
        const t = (await translate(text, P)).text.trim();
        e.qCache.set(key, t);
        return t;
      } catch {
        return ""; // offline: the original stays on screen
      }
    },
    [e, P],
  );

  const onQuestion = useCallback(
    async (text: string, fromCategory?: Category) => {
      setQuestion(text);
      setQuestionLocal("");
      setNurseSays(null);
      setSpoken(null);
      e.lastQuestion = text;
      e.history.push(`Nurse: ${text}`);
      e.pendingQuestion = true;
      setModeOpts("listening");
      openWindow("question");
      // Don't let hands-free listening take the nurse's own words as the answer.
      listener.current?.setPaused(true);
      setTimeout(() => listener.current?.setPaused(false), 2500);
      // Shown big and said out loud in the patient's language, when the nurse asked in another one.
      void toPatient(text).then(async (local) => {
        if (!local || e.lastQuestion !== text) return;
        setQuestionLocal(local);
        await say(() => speak(local, P, settings.gender === "male" ? "female" : "male", undefined, { ownVoice: false }));
      });
      if (fromCategory) {
        const boosted: Scores = {};
        for (const p of e.phrases) boosted[p.id] = (p.category === fromCategory ? 5 : 1) * (p.urgent ? 2 : 1);
        e.context = normalise(boosted);
        setTick((t) => t + 1);
        setStatus("Watching the lips. Mouth the answer now.");
        return;
      }
      setStatus("Understanding the question…");
      try {
        if (!e.llm) throw new Error("no llm");
        const r = await rank(text, e.history, e.phrases);
        e.context = fromRanking(r.ranking, e.phrases);
      } catch {
        // No Claude key, offline, or too slow: understand common questions locally. The offline
        // keywords cover Hindi, Tamil and English; other languages are translated to English first.
        let english = text;
        if (!understands(text)) {
          try {
            english = (await translate(text, "en")).text;
          } catch {
            /* offline: lip reading still works without the question's help */
          }
        }
        e.context = keywordRanking(english, e.phrases);
      }
      setTick((t) => t + 1);
      setStatus("Watching the lips. Mouth the answer now, whisper it, or tap a card.");
    },
    [e, P, settings, say, setModeOpts, openWindow, toPatient],
  );

  useEffect(
    () =>
      listen((msg) => {
        if (msg.type === "reply") {
          onReply(msg);
          return;
        }
        if (msg.type !== "question") return;
        setEntries((l) => [...l, msg].slice(-50));
        const cat = msg.from === "category" ? (msg.text as Category) : undefined;
        onQuestion(cat ? CATEGORY_QUESTION[cat] ?? CATEGORY_LABEL[cat].en : msg.text, cat);
      }),
    [onQuestion, onReply],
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
      else if ((err as DOMException)?.name === "NotAllowedError") setStatus(MIC_BLOCKED);
      else setStatus("Didn't catch that. Please repeat the question.");
    }
  };

  // ---- learning from confirmed answers ------------------------------------
  /** The patient picked the right card after a lip reading: that mouthed segment becomes one more
   *  example of the phrase, for this person, saved on this device. The next reading uses it. */
  const learnFrom = useCallback(
    async (phraseId: string) => {
      const seg = e.lastSeg;
      e.lastSeg = null;
      if (!seg || Date.now() - seg.at > LEARN_WITHIN_MS || !byId(phraseId)) return;
      const ex: Example = { phraseId, frames: seg.frames, by: whoseLips || undefined, learned: true };
      if (!isV2(ex)) return;
      e.examples = withLearned(e.examples, ex);
      setLearned(learnedCount(e.examples));
      void prepareExamples([ex]);
      try {
        await replacePersonalExamples(withLearned(await getPersonalExamples(), ex));
      } catch {
        /* storage blocked or full: it still helps for the rest of this session */
      }
    },
    [e, byId, whoseLips],
  );

  // ---- choosing an option -------------------------------------------------
  const selectOption = useCallback(
    (choice: string | undefined) => {
      if (!choice) return;
      // A phrase chosen after a lip reading (from its cards, or via "Something else" and a group)
      // is the label for that reading.
      if ((e.mode === "confirm" || e.mode === "eyes") && choice !== ELSE && !choice.startsWith("cat:")) void learnFrom(choice);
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
    [e, output, setModeOpts, learnFrom],
  );

  /**
   * Lip scores for one mouthed segment from two readers:
   *  - the lip-signature encoder (pre-trained on GRID + CREMA-D) against this patient's own
   *    taught examples: few-shot, any phrase, the main reader
   *  - the cold-start word model (SLRD, 12 words), only until something has been taught
   */
  const lipScores = useCallback(
    (seg: number[][]): { scores: Scores; sure: boolean; word?: string } => {
      const reading = readLips(seg, e.examples);
      const own = reading.scores;
      // The encoder also says how close the segment is to any taught phrase; far from all = unsure.
      const hasOwn = Object.keys(own).length > 0 && reading.method === "fused" && reading.best >= UNSURE_BELOW;
      if (Object.keys(own).length) return { scores: own, sure: hasOwn };
      // Examples exist but this segment couldn't be read (too short): ask again rather than guess.
      if (e.examples.length) return { scores: {}, sure: false };
      const crops = e.crops.slice(-(seg.length + 6));
      let word: ReturnType<typeof wordScores> | null = null;
      try {
        if (e.model && crops.length >= 8) word = wordScores(e.model, crops);
      } catch (err) {
        console.warn("lip word model failed", err);
      }
      // The cold-start model only helps for its own 12 words; anything else is a guess, so don't show it.
      if (!word || !e.model?.toPhrase[word.top] || word.p < 0.2) return { scores: {}, sure: false };
      // Phrases the word model doesn't know keep a small floor, so the
      // question's context can still bring them up for a blink to confirm.
      const FLOOR = 0.02;
      const scores: Scores = {};
      for (const p of e.phrases) {
        const w = word.scores[p.id] ?? FLOOR;
        scores[p.id] = w;
      }
      // Show the patient's own cue word (e.g. "Thanda"), not the Sindhi training word.
      const topId = e.model?.toPhrase[word.top];
      const label = word.p >= 0.35 && topId ? e.phrases.find((p) => p.id === topId)?.mouth : undefined;
      // The cold-start word model is a hint, never sure enough to speak without confirmation.
      return { scores: normalise(scores), sure: false, word: label };
    },
    [e],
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
        }
        return;
      }
      e.noFaceSince = 0;
      if (e.faceWarned) {
        e.faceWarned = false;
        setStatus(e.answerUntil ? "Watching the lips. Mouth the answer now." : "Waiting for the nurse's question.");
      }

      drawLips(overlay.current, videoRef.current, f.lips, e.answerUntil > 0);

      // Patient-initiated: eyebrows held up for a second while Ankahi is idle = "I want to say something".
      if (!e.answerUntil && e.mode === "listening") {
        const up = (f.blend.browInnerUp ?? 0) > BROW_UP;
        if (!up) e.browSince = 0;
        else if (!e.browSince) e.browSince = f.t;
        else if (f.t - e.browSince > BROW_HOLD_MS && f.t - e.lastCallAt > 5000) {
          e.browSince = 0;
          e.lastCallAt = f.t;
          openWindow();
          post({ type: "status", text: "The patient wants to say something" });
          setStatus("You raised your eyebrows: watching the lips. Mouth what you want to say.");
          return;
        }
      }

      const blink = e.blinks.push(f.blend, f.t);
      if (blink === "double" && f.t - e.lastOutputAt < UNDO_WINDOW_MS && e.lastOutputId) {
        const wrong = e.lastOutputId;
        e.lastOutputId = "";
        post({ type: "undo", text: byId(wrong)?.[N] ?? "" });
        setStatus("Sorry. Pick the right answer.");
        const pool = Object.keys(e.lastFused).length ? e.lastFused : e.context;
        offerChoices(topN(pool, 3, [wrong]), false);
        return;
      }
      if (blink === "long" && e.mode !== "listening") {
        selectOption(e.options[e.highlight]);
        return;
      }
      // Lips are read while listening, and also while unsure choices are shown: mouthing again can settle it.
      if (e.mode !== "listening" && e.mode !== "confirm") return;

      // Outside the answer window, lip movement (talking, smiling) is ignored.
      if (!e.answerUntil) return;

      if (f.mouth) {
        e.crops.push(f.mouth);
        if (e.crops.length > 150) e.crops.shift();
        drawMouth(mouthView.current, f.mouth);
      }
      const seg = f.feat.length ? e.segmenter.push(f.feat, f.t) : null;
      if (seg) {
        // For the end-to-end tests: the last segments the bedside screen actually read, with their timing.
        if (E2E) {
          const w = window as unknown as { __ankahiSegs?: { frames: number[][]; ms: number }[] };
          w.__ankahiSegs = [...(w.__ankahiSegs ?? []), { frames: seg, ms: f.t }].slice(-20);
        }
        const lip = lipScores(seg);
        // Remembered so that a confirmation can teach it (only readings against taught examples:
        // the cold-start word model's guesses are not a patient's own examples yet).
        e.lastSeg = e.examples.length && Object.keys(lip.scores).length ? { frames: seg, at: Date.now() } : null;
        if (!Object.keys(lip.scores).length) {
          setStatus(
            e.examples.length
              ? "Didn't catch that. Please mouth it again, a little slower."
              : "Lip reading needs examples first (Teach). For now: whisper, tap a card, or choose by blinking.",
          );
          return;
        }
        const fused = fuse(lip.scores, e.context, e.urgentIds);
        e.lastFused = fused;
        setInsight({
          rows: topN(fused, 3).map((id) => ({ id, lip: lip.scores[id] ?? 0, ctx: e.context[id] ?? 0, final: fused[id] ?? 0 })),
          at: Date.now(),
        });
        const top = topN(fused, 1)[0];
        const urgentLip = urgentFromLips(lip.scores, e.urgentIds);
        if (lip.sure && mayAutoSpeak(lip.scores, fused) && (!urgentLip || urgentLip === top)) {
          output(top, false, "lips", fused[top]); // said, but marked "read from lips, not confirmed"
        } else {
          offerChoices(urgentLip ? [urgentLip, ...topN(fused, 3, [urgentLip])].slice(0, 3) : topN(fused, 3), false, urgentLip);
          if (lip.word) setStatus(`Lips look like “${lip.word}”. Blink when the right answer lights up, or tap it.`);
        }
      }
    },
    [e, N, byId, offerChoices, output, selectOption, post, closeWindow, openWindow],
  );

  // Close the answer window after ANSWER_WINDOW_MS (unless a phrase is mid-way).
  useEffect(() => {
    if (!windowOpen) return;
    const id = setInterval(() => {
      if (!e.answerUntil || (e.mode !== "listening" && e.mode !== "confirm") || e.segmenter.isActive) return;
      if (performance.now() > e.answerUntil) {
        const choosing = e.mode === "confirm"; // the cards stay up for a blink or tap
        closeWindow();
        if (!choosing) setStatus("No answer seen. Ask again, or press “Patient wants to say something”.");
      }
    }, 500);
    return () => clearInterval(id);
  }, [windowOpen, e, closeWindow]);

  // Scanning: move the highlight every 2 s (silently), stop after a few rounds.
  useEffect(() => {
    if (mode === "listening" || !options.length) return;
    let steps = 0;
    const id = setInterval(() => {
      steps++;
      if (steps >= options.length * SCAN_ROUNDS) {
        setModeOpts("listening");
        closeWindow();
        setStatus("No choice made. Waiting for the next question.");
        return;
      }
      e.highlight = (e.highlight + 1) % e.options.length;
      setHighlight(e.highlight);
    }, SCAN_MS);
    return () => clearInterval(id);
  }, [mode, options, e, setModeOpts, closeWindow]);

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
      } else if (ev.key === "Escape") {
        setModeOpts("listening");
        closeWindow();
        setStatus("Cancelled. Waiting for the nurse's question.");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [e, selectOption, setModeOpts, closeWindow]);

  const { videoRef, state } = useFace(onFrame);

  // A guest try starts the patient's turn as soon as the lip reader and the camera are both up.
  const tryStarted = useRef(false);
  useEffect(() => {
    if (!tryMode || tryStarted.current || !ready || state !== "ready") return;
    tryStarted.current = true;
    openWindow("patient");
    setStatus("Watching your lips. Mouth one of the three, silently.");
  }, [tryMode, ready, state, openWindow]);

  const shown = mode === "listening" ? topN(e.context, 3) : options;
  const scanning = mode !== "listening";

  const card = (o: string, i: number) => {
    const lit = scanning && i === highlight;
    if (o === ELSE || o.startsWith("cat:")) {
      const en = o === ELSE ? "Something else" : CATEGORY_LABEL[o.slice(4) as Category].en;
      const native = o === ELSE ? ELSE_LABEL[P] : CATEGORY_LABEL[o.slice(4) as Category][P];
      return (
        <button key={o} className={`answer ${lit ? "lit" : ""}`} onClick={() => selectOption(o)} aria-current={lit || undefined}>
          {P !== "en" && !stage ? (
            <>
              <span className="en" lang={P}>{native}</span>
              <span className="native">{en}</span>
            </>
          ) : (
            <>
              <span className="en">{en}</span>
              {P !== "en" && <span className="native" lang={P}>{native}</span>}
            </>
          )}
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
        onClick={() => (scanning ? selectOption(o) : output(o, true, "tap"))}
        aria-current={lit || undefined}
      >
        {p.urgent && <span className="pill bad">Urgent</span>}
        {P !== "en" && !stage ? (
          <>
            <span className="en" lang={P}>{p[P]}</span>
            <span className="native">{p.en}</span>
          </>
        ) : (
          <>
            <span className="en">{p.en}</span>
            {P !== "en" && <span className="native" lang={P}>{p[P]}</span>}
          </>
        )}
        {P === "hi" && <span className="mouth"><ScanFace aria-hidden="true" />Mouth: {p.mouth}</span>}
        {lit && <span key={`s${highlight}`} className="shuttle" aria-hidden="true" />}
      </button>
    );
  };

  const heardEl = (
    <section className={`heard ${question ? "" : "empty"}`} aria-live="polite">
      <span className="heard-label"><Stethoscope aria-hidden="true" />The nurse asked</span>
      <span className="heard-text" lang={questionLocal ? P : undefined}>{question ? `“${questionLocal || question}”` : "Waiting for a question"}</span>
      {questionLocal && <span className="heard-orig">Asked: “{question}”</span>}
    </section>
  );
  // An urgent alert with no reply for a minute sounds at the bedside, so anyone nearby can help.
  useEffect(() => {
    const id = setInterval(() => {
      if (!e.urgentSentAt || Date.now() - e.urgentSentAt < ESCALATE_MS) return;
      setEscalate(true);
      chime("urgent");
    }, 10000);
    return () => clearInterval(id);
  }, [e]);
  const escalateEl = escalate && (
    <section className="escalate" role="alert">
      <CircleAlert aria-hidden="true" />
      <div>
        <b>No reply from the nurse's phone yet.</b>
        <span>Please call a nurse to this bed{loadSettings().bedName?.trim() ? ` (${loadSettings().bedName?.trim()})` : ""}.</span>
      </div>
      <button className="btn sm" onClick={() => { e.urgentSentAt = 0; setEscalate(false); }}>Help is here</button>
    </section>
  );
  const replyEl = nurseSays && (
    <section className="nurse-reply" aria-live="assertive">
      <HeartHandshake aria-hidden="true" />
      <div>
        <span className="nurse-reply-label">The nurse replied</span>
        <b lang={P}>{nurseSays.text}</b>
        {nurseSays.en && nurseSays.en !== nurseSays.text && (
          <small>{writtenIn(nurseSays.en, "en") ? "English" : "In the nurse's words"}: {nurseSays.en}</small>
        )}
      </div>
    </section>
  );
  const statusEl = (
    <div className="status" role="status">
      <span className={`status-dot ${busy || recording || whisperHeld ? "busy" : ""}`} aria-hidden="true" />
      {status}
    </div>
  );
  const watchEl = !scanning && ready && (
    <div className={`watch ${windowOpen ? "on" : ""}`}>
      {windowOpen ? (
        <>
          <ScanFace aria-hidden="true" />
          {state === "ready" ? (
            <span><b>Watching the lips now.</b> Mouth one of the answers below, whisper it, or tap it.</span>
          ) : (
            <span><b>Camera off:</b> tap an answer, whisper it, or type it below.</span>
          )}
          <button className="btn quiet small" onClick={() => { closeWindow(); setStatus("Stopped. Waiting for the nurse's question."); }}>
            Stop
          </button>
        </>
      ) : (
        <>
          <Hourglass aria-hidden="true" />
          <span>Ankahi stays quiet until the nurse asks a question (or the patient raises their eyebrows).</span>
          <button className="btn secondary small" onClick={() => { openWindow(); setStatus("Watching the lips. Mouth what you want to say."); }}>
            Patient wants to say something
          </button>
        </>
      )}
    </div>
  );
  const hintEl = scanning && (
    <p className="choose-hint">
      <Eye aria-hidden="true" />
      Hold a blink for half a second when your answer lights up. A caregiver can tap a card or press Space.
    </p>
  );
  const answersEl = (
    <div className={`answers ${scanning ? "scanning" : ""} ${shown.length > 3 ? "many" : ""}`}>
      {ready && shown.map(card)}
    </div>
  );
  const insightEl = insight ? (
    <section className="insight" aria-label="How Ankahi decided">
      <div className="insight-head">
        <span className="label">How Ankahi decided</span>
        <span className="muted small">what the lips looked like × what answers the question</span>
      </div>
      {insight.rows.map((r) => (
        <div className="insight-row" key={r.id}>
          <span className="insight-name">{byId(r.id)?.en ?? r.id}</span>
          <Bar label="lips" value={r.lip} />
          <Bar label="question" value={r.ctx / Math.max(...insight.rows.map((x) => x.ctx), 1e-6)} soft />
          <Bar label="answer" value={r.final} strong />
        </div>
      ))}
    </section>
  ) : stage ? (
    <section className="insight empty">
      <div className="insight-head"><span className="label">How Ankahi decided</span></div>
      <p className="muted small">After the patient mouths an answer: what the lips looked like × what answers the question.</p>
    </section>
  ) : null;
  const spokenEl = spoken && (
    <section className="spoken" aria-live="assertive">
      <Volume2 aria-hidden="true" />
      <div>
        <b>{spoken.nurse}</b>
        {spoken.patient !== spoken.nurse && <span>{spoken.patient}</span>}
        {spoken.en && spoken.en !== spoken.nurse && <small className={stage ? "big-en" : undefined}>English: {spoken.en}</small>}
        <small className="sent">Sent to the nurse{loadSettings().bedName?.trim() ? ` · ${loadSettings().bedName?.trim()}` : ""}</small>
      </div>
    </section>
  );
  const conversationEl = (
    <section className="panel">
      <div className="panel-head">
        <h2>Conversation</h2>
        <span className="muted small">Indigo is the nurse, turmeric is the patient</span>
      </div>
      <Weave entries={entries} limit={stage ? 3 : 6} empty="The conversation will appear here." />
    </section>
  );
  const cameraEl = (
    <div className={`mini-cam ${stage ? "big" : ""}`}>
      <video ref={videoRef} muted playsInline />
      <canvas ref={overlay} className="lip-overlay" aria-hidden="true" />
      {windowOpen && state === "ready" && <span className="cam-badge"><ScanFace aria-hidden="true" /> Reading the lips</span>}
      {state !== "ready" && (
        <div className="camera-empty">
          {state === "loading" ? <ScanFace aria-hidden="true" /> : <CameraOff aria-hidden="true" />}
          <span>{state === "loading" ? "Starting camera…" : "Camera unavailable. Whispering still works."}</span>
          {state !== "loading" && <a href="#/permissions">How to allow the camera</a>}
        </div>
      )}
    </div>
  );
  const askButton = (
    <button
      className={`btn hold ${recording ? "live-nurse" : ""}`}
      {...holdHandlers(() => holdToAsk(true), () => holdToAsk(false), recording)}
    >
      <Mic aria-hidden="true" />
      {recording ? "Listening… release to send" : "Hold to ask a question"}
    </button>
  );
  const blinkButton = (
    <button className="btn quiet" onClick={() => offerChoices(topN(e.context, 3), true)} disabled={!ready}>
      <Hand aria-hidden="true" />
      Let the patient choose by blinking
    </button>
  );
  const whisperBox = (
    <label className="field">
      <span>Or whisper with Wispr Flow</span>
      <textarea value={whisper} onChange={(ev) => setWhisper(ev.target.value)} placeholder="Click here and whisper with Wispr Flow. Ankahi says it out loud." />
    </label>
  );

  const tryEl = tryMode && (
    <div className="try-banner" role="status">
      <Sparkles aria-hidden="true" />
      <span className="grow">
        <b>Your turn.</b> Mouth {GUEST_PHRASES.map((id) => e.phrases.find((p) => p.id === id)).filter((p): p is Phrase => !!p).map((p) => `“${P === "hi" ? p.mouth : p[P]}”`).join(", ")} silently, the way you
        taught it. Ankahi says it in {LANG_LABEL[N].split(" · ")[0]}.
      </span>
      <button className="btn sm" onClick={() => { openWindow("patient"); setStatus("Watching your lips. Mouth one of the three, silently."); }}>
        Try again
      </button>
      <a className="btn quiet sm" href="#/patient">End the try</a>
    </div>
  );

  if (stage) {
    return (
      <div className="patient stage">
        <div className="stage-left">
          {cameraEl}
          {insightEl}
        </div>
        <div className="stage-right">
          {tryEl}
          {heardEl}
          {escalateEl}
          {replyEl}
          {statusEl}
          {watchEl}
          {hintEl}
          {answersEl}
          {spokenEl}
          <div className="stage-controls">
            {askButton}
            {blinkButton}
            <a className="btn quiet small" href="#/patient">Exit stage view</a>
          </div>
          {whisperBox}
        </div>
      </div>
    );
  }

  return (
    <div className="patient">
      <div className="patient-main">
        {tryEl}
        {heardEl}
        {escalateEl}
        {replyEl}
        {statusEl}
        {watchEl}
        {hintEl}
        {answersEl}
        {insightEl}
        {spokenEl}
        {conversationEl}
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
            {...holdHandlers(() => holdToWhisper(true), () => holdToWhisper(false), whisperHeld)}
          >
            <Ear aria-hidden="true" />
            {whisperHeld ? "Listening… release to send" : "Hold to whisper"}
          </button>
          {whisperBox}
        </section>

        <section className="side-card">
          <h3><Stethoscope aria-hidden="true" />Nurse</h3>
          {askButton}
          {blinkButton}
        </section>

        <PairNurse />

        <section className="side-card">
          <h3>
            <ScanFace aria-hidden="true" />Lips and blinks
            <a className="link small stage-link" href="#/stage">Stage view</a>
          </h3>
          {cameraEl}
          <div className="mouth-view">
            <canvas ref={mouthView} width={64} height={32} aria-label="What the lip model sees" />
            <span>What the lip model sees</span>
          </div>
          {ready && taughtCount > 0 && (
            <p className="muted whose">
              Reading {tryMode ? "your" : whoseLips ? `${whoseLips}'s` : "the patient's"} lips · {taughtCount} answers taught
              {learned > 0 && <> · learned from {learned} confirmed {learned === 1 ? "answer" : "answers"}</>}
            </p>
          )}
          {!e.examples.length && ready && (
            <p className="hint">
              <CircleAlert aria-hidden="true" width={14} height={14} style={{ verticalAlign: "-2px" }} /> No lips taught yet.{" "}
              <a href="#/record?try=1">Try it with your own face (20 s)</a>, or teach the patient on the Teach screen.
            </p>
          )}
        </section>
      </aside>
    </div>
  );
}

/** Paints the grey mouth crop the word model reads (64 x 32). */
function drawMouth(canvas: HTMLCanvasElement | null, crop: Uint8ClampedArray) {
  const ctx = canvas?.getContext("2d");
  if (!ctx) return;
  const img = ctx.createImageData(64, 32);
  for (let i = 0; i < crop.length; i++) {
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = crop[i];
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
}

const BROW_UP = 0.55; // browInnerUp blendshape
const BROW_HOLD_MS = 1000;

type Insight = { rows: { id: string; lip: number; ctx: number; final: number }[]; at: number };

function Bar({ label, value, soft, strong }: { label: string; value: number; soft?: boolean; strong?: boolean }) {
  const pct = Math.round(Math.max(0, Math.min(1, value)) * 100);
  return (
    <span className={`conf ${soft ? "soft" : ""} ${strong ? "strong" : ""}`} title={`${label}: ${pct}%`}>
      <span className="conf-fill" style={{ width: `${pct}%` }} />
      <span className="conf-label">{label}</span>
    </span>
  );
}

/** Draws the 43 tracked lip/chin points over the (mirrored, object-fit: cover) camera preview. */
function drawLips(canvas: HTMLCanvasElement | null, video: HTMLVideoElement | null, pts: { x: number; y: number }[], active: boolean) {
  if (!canvas || !video || !video.videoWidth) return;
  const cw = canvas.clientWidth;
  const ch = canvas.clientHeight;
  if (canvas.width !== cw || canvas.height !== ch) {
    canvas.width = cw;
    canvas.height = ch;
  }
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.clearRect(0, 0, cw, ch);
  if (!pts.length) return;
  const scale = Math.max(cw / video.videoWidth, ch / video.videoHeight);
  const ox = (cw - video.videoWidth * scale) / 2;
  const oy = (ch - video.videoHeight * scale) / 2;
  const X = (p: { x: number }) => ox + p.x * video.videoWidth * scale;
  const Y = (p: { y: number }) => oy + p.y * video.videoHeight * scale;
  const ring = (from: number, to: number) => {
    ctx.beginPath();
    // outer/inner contours: lower lip points then upper lip points back to the start
    const lower = pts.slice(from, from + 11);
    const upper = pts.slice(from + 11, to);
    [...lower, ...upper.reverse()].forEach((p, i) => (i ? ctx.lineTo(X(p), Y(p)) : ctx.moveTo(X(p), Y(p))));
    ctx.closePath();
    ctx.stroke();
  };
  ctx.lineWidth = 2;
  ctx.strokeStyle = active ? "rgba(233,178,74,0.95)" : "rgba(168,179,236,0.75)";
  ring(0, 20);
  ring(20, 40);
  ctx.fillStyle = active ? "rgba(233,178,74,0.95)" : "rgba(168,179,236,0.8)";
  for (const p of pts) {
    ctx.beginPath();
    ctx.arc(X(p), Y(p), 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
}
