import { BellRing, Lock, Mic, MessageCircleQuestion, Send, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Weave, type Entry } from "../components/Weave";
import { KeyNotSetError, transcribe } from "../lib/api";
import { getRelayState, joinFromLink, listen, onRelayState, send, type RelayState } from "../lib/channel";
import { QuestionRecorder } from "../lib/recorder";
import { chime } from "../lib/speech";
import type { Category } from "../lib/types";

const CATEGORY_BUTTONS: { cat: Category; label: string }[] = [
  { cat: "needs", label: "Do you need something?" },
  { cat: "body", label: "Where does it hurt?" },
  { cat: "people", label: "Who should I call?" },
  { cat: "feelings", label: "How do you feel?" },
  { cat: "answers", label: "Yes or no question" },
];

const STORE = "ankahi-nurse-log";
const loadLog = (): Entry[] => {
  try {
    return JSON.parse(sessionStorage.getItem(STORE) || "[]");
  } catch {
    return [];
  }
};

export function Nurse() {
  const [log, setLog] = useState<Entry[]>(loadLog);
  const [alert, setAlert] = useState<Entry | null>(null);
  const [typed, setTyped] = useState("");
  const [relay, setRelay] = useState<RelayState>(getRelayState);
  const [recording, setRecording] = useState(false);
  const [note, setNote] = useState("");
  const recorder = useRef(new QuestionRecorder()).current;

  useEffect(() => {
    joinFromLink();
    return onRelayState(setRelay);
  }, []);

  useEffect(() => sessionStorage.setItem(STORE, JSON.stringify(log.slice(-300))), [log]);

  useEffect(
    () =>
      listen((msg) => {
        setLog((l) => [...l, msg]);
        const urgent = msg.type === "answer" && msg.urgent;
        if (urgent || msg.type === "status") {
          setAlert(msg);
          chime();
          navigator.vibrate?.(urgent ? [300, 120, 300, 120, 300] : [200]);
        }
      }),
    [],
  );

  const ask = (text: string, from: "typed" | "category") => {
    const msg = { type: "question" as const, text, from };
    send(msg);
    setLog((l) => [...l, { ...msg, at: Date.now() }]);
  };

  // The nurse can ask out loud from their own phone, too.
  const holdToAsk = async (down: boolean) => {
    try {
      if (down) {
        setRecording(true);
        setNote("");
        await recorder.start();
        return;
      }
      setRecording(false);
      const wav = await recorder.stop();
      if (!wav) return;
      setNote("Listening…");
      const { transcript } = await transcribe(wav);
      if (transcript.trim()) {
        const msg = { type: "question" as const, text: transcript.trim(), from: "voice" as const };
        send(msg);
        setLog((l) => [...l, { ...msg, at: Date.now() }]);
        setNote("");
      } else setNote("Didn't catch that. Please ask again.");
    } catch (err) {
      setRecording(false);
      setNote(err instanceof KeyNotSetError ? "Speech recognition key not set: type the question." : "Didn't catch that. Please ask again.");
    }
  };

  const questions = log.filter((m) => m.type === "question");
  const answers = log.filter((m) => m.type === "answer");
  const urgent = answers.filter((m) => m.type === "answer" && m.urgent).length;
  const lastQuestion = questions[questions.length - 1];

  return (
    <div className="nurse">
      {alert && (alert.type === "answer" || alert.type === "status") && (
        <div className={`alert ${alert.type === "status" ? "calm" : ""}`} role="alert">
          <BellRing aria-hidden="true" />
          <div className="alert-text">
            <small>
              {alert.type === "status" ? "Bed side" : alert.confirmed ? "Urgent request" : "Possible urgent request, not yet confirmed"}
            </small>
            <b>{alert.type === "status" ? alert.text : alert.nurseText}</b>
          </div>
          <button className="btn sm" onClick={() => setAlert(null)}>I'm on it</button>
        </div>
      )}

      <section className="panel stack">
        <div>
          <h1>Ask the patient</h1>
          <p className="muted" style={{ marginTop: 6 }}>
            Hold the button and ask out loud, or type here (click the box and dictate with Wispr Flow).
          </p>
          <p className="small relay-line">
            <Lock aria-hidden="true" width={13} height={13} />
            {relay === "on" ? "Paired with the bedside screen, end-to-end encrypted." : relay === "connecting" ? "Connecting to the bedside screen…" : relay === "error" ? "Can't reach the relay; open this panel on the bedside device." : "Not paired: scan the QR code on the patient screen, or use this panel in another tab of the same browser."}
          </p>
        </div>
        <button
          className={`btn hold ${recording ? "live-nurse" : ""}`}
          onPointerDown={() => holdToAsk(true)}
          onPointerUp={() => holdToAsk(false)}
          onPointerCancel={() => recording && holdToAsk(false)}
          onPointerLeave={() => recording && holdToAsk(false)}
        >
          <Mic aria-hidden="true" />
          {recording ? "Listening… release to send" : "Hold to ask out loud"}
        </button>
        {note && <p className="hint" role="status">{note}</p>}
        <form
          className="ask-form"
          onSubmit={(ev) => {
            ev.preventDefault();
            if (typed.trim()) ask(typed.trim(), "typed");
            setTyped("");
          }}
        >
          <input type="text" value={typed} onChange={(ev) => setTyped(ev.target.value)} placeholder="Dard kahan ho raha hai?" aria-label="Question for the patient" />
          <button className="btn" disabled={!typed.trim()}>
            <Send aria-hidden="true" />
            Ask
          </button>
        </form>
        {lastQuestion && lastQuestion.type === "question" && (
          <div className="last-q">
            <MessageCircleQuestion aria-hidden="true" width={18} height={18} />
            <span>
              Last: “{lastQuestion.from === "category"
                ? CATEGORY_BUTTONS.find((c) => c.cat === lastQuestion.text)?.label ?? lastQuestion.text
                : lastQuestion.text}”
            </span>
            {lastQuestion.from !== "category" && (
              <button className="link" onClick={() => setTyped(lastQuestion.text)}>Misheard? Fix it</button>
            )}
          </div>
        )}
        <div className="stack" style={{ gap: 10 }}>
          <h3>Quick questions</h3>
          <div className="chips">
            <button className="chip" onClick={() => ask("Dard kitna hai? (How bad is the pain?)", "typed")}>How bad is the pain?</button>
            {CATEGORY_BUTTONS.map((c) => (
              <button key={c.cat} className="chip" onClick={() => ask(c.cat, "category")}>{c.label}</button>
            ))}
          </div>
          <p className="muted small">Quick questions work offline: they narrow the patient's choices without speech recognition.</p>
        </div>
        <div className="stats">
          <div className="stat"><b>{questions.length}</b><span>Questions</span></div>
          <div className="stat"><b>{answers.length}</b><span>Answers</span></div>
          <div className={`stat ${urgent ? "urgent" : ""}`}><b>{urgent}</b><span>Urgent</span></div>
        </div>
      </section>

      <section className="panel">
        <div className="panel-head">
          <h2>Conversation</h2>
          {log.length > 0 && (
            <button className="btn quiet sm" onClick={() => { setLog([]); setAlert(null); }}>
              <Trash2 aria-hidden="true" />
              Clear
            </button>
          )}
        </div>
        <Weave entries={log} empty="Nothing yet. Ask a question: the patient's answer will appear here." />
      </section>
    </div>
  );
}
