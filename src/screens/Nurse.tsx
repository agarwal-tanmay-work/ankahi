import { BedDouble, BellRing, HeartHandshake, Lock, Mic, MessageCircleQuestion, Send, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Weave, type Entry } from "../components/Weave";
import { KeyNotSetError, transcribe } from "../lib/api";
import { getRelayState, joinFromLink, listen, onRelayState, onWard, removeBed, renameBed, send, type RelayState, type Room } from "../lib/channel";
import { QuestionRecorder } from "../lib/recorder";
import { REPLIES } from "../lib/i18n";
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
  const [replyText, setReplyText] = useState("");
  const [relay, setRelay] = useState<RelayState>(getRelayState);
  const [recording, setRecording] = useState(false);
  const [note, setNote] = useState("");
  const [ward, setWard] = useState<Room[]>([]);
  const [target, setTarget] = useState<string | undefined>(); // the bed questions and replies go to
  const recorder = useRef(new QuestionRecorder()).current;

  useEffect(() => {
    // A pairing link can also arrive while this panel is open (scanning the next bed's QR code).
    const join = () => {
      const joined = joinFromLink();
      if (joined) setTarget(joined.id);
    };
    join();
    window.addEventListener("hashchange", join);
    const offWard = onWard(setWard);
    const offRelay = onRelayState(setRelay);
    return () => {
      window.removeEventListener("hashchange", join);
      offWard();
      offRelay();
    };
  }, []);
  // Keep a valid bed selected.
  useEffect(() => {
    if (ward.length && !ward.some((r) => r.id === target)) setTarget(ward[ward.length - 1].id);
  }, [ward, target]);
  const bedName = (room?: string) => ward.find((r) => r.id === room)?.bed;
  const many = ward.length > 1;

  useEffect(() => sessionStorage.setItem(STORE, JSON.stringify(log.slice(-300))), [log]);

  useEffect(
    () =>
      listen((msg) => {
        if (msg.room && msg.bed) renameBed(msg.room, msg.bed);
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
    send(msg, { to: target });
    setLog((l) => [...l, { ...msg, at: Date.now(), room: target }]);
  };

  /** Answers the patient: shown and spoken at the bedside in the patient's language. */
  const reply = (id: string | undefined, text: string, to = target) => {
    const msg = { type: "reply" as const, id, text };
    send(msg, { to });
    setLog((l) => [...l, { ...msg, at: Date.now(), room: to }]);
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
        send(msg, { to: target });
        setLog((l) => [...l, { ...msg, at: Date.now(), room: target }]);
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
              {(bedName(alert.room) ?? alert.bed) ? `${bedName(alert.room) ?? alert.bed} · ` : ""}
              {alert.type === "status" ? "Bed side" : alert.confirmed ? "Urgent request" : "Possible urgent request, not yet confirmed"}
            </small>
            <b>{alert.type === "status" ? alert.text : alert.nurseText}</b>
          </div>
          <button className="btn sm" onClick={() => { reply("coming", "Help is coming now", alert.room ?? target); setAlert(null); }}>I'm on it</button>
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
            {relay === "on" ? (many ? `Paired with ${ward.length} beds, end-to-end encrypted.` : "Paired with the bedside screen, end-to-end encrypted.") : relay === "connecting" ? "Connecting to the bedside screen…" : relay === "error" ? "Can't reach the relay; open this panel on the bedside device." : "Not paired: scan the QR code on the patient screen, or use this panel in another tab of the same browser."}
          </p>
        </div>
        {many && (
          <div className="beds" role="group" aria-label="Which bed">
            {ward.map((r) => (
              <span key={r.id} className={`bed ${r.id === target ? "on" : ""}`}>
                <button className="bed-pick" aria-pressed={r.id === target} onClick={() => setTarget(r.id)}>
                  <BedDouble aria-hidden="true" width={16} height={16} />
                  {r.bed}
                  {log.some((m) => m.room === r.id && m.type === "answer" && m.urgent && Date.now() - m.at < 10 * 60000) && <span className="pill bad">Urgent</span>}
                </button>
                <button className="bed-x" aria-label={`Unpair ${r.bed}`} onClick={() => removeBed(r.id)}><X width={14} height={14} /></button>
              </span>
            ))}
          </div>
        )}
        <button
          className={`btn hold ${recording ? "live-nurse" : ""}`}
          onPointerDown={() => holdToAsk(true)}
          onPointerUp={() => holdToAsk(false)}
          onPointerCancel={() => recording && holdToAsk(false)}
          onPointerLeave={() => recording && holdToAsk(false)}
        >
          <Mic aria-hidden="true" />
          {recording ? "Listening… release to send" : many ? `Hold to ask ${bedName(target) ?? "the patient"} out loud` : "Hold to ask out loud"}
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
        <div className="stack" style={{ gap: 10 }}>
          <h3><HeartHandshake aria-hidden="true" width={18} height={18} /> Reply to the patient</h3>
          <div className="chips">
            {REPLIES.map((r) => (
              <button key={r.id} className="chip reply" onClick={() => reply(r.id, r.label)}>{r.label}</button>
            ))}
          </div>
          <form
            className="ask-form"
            onSubmit={(ev) => {
              ev.preventDefault();
              if (replyText.trim()) reply(undefined, replyText.trim());
              setReplyText("");
            }}
          >
            <input type="text" value={replyText} onChange={(ev) => setReplyText(ev.target.value)} placeholder="Anything else to tell the patient" aria-label="Reply to the patient" />
            <button className="btn secondary" disabled={!replyText.trim()}>
              <Send aria-hidden="true" />
              Say
            </button>
          </form>
          <p className="muted small">The bedside screen says it out loud in the patient's language.</p>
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
        <Weave entries={log} empty="Nothing yet. Ask a question: the patient's answer will appear here." beds={many ? Object.fromEntries(ward.map((r) => [r.id, r.bed ?? ""])) : undefined} />
      </section>
    </div>
  );
}
