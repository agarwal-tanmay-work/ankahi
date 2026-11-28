import { BellRing, MessageCircleQuestion, Send, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Weave, type Entry } from "../components/Weave";
import { listen, send } from "../lib/channel";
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

  useEffect(() => sessionStorage.setItem(STORE, JSON.stringify(log.slice(-300))), [log]);

  useEffect(
    () =>
      listen((msg) => {
        setLog((l) => [...l, msg]);
        if (msg.type === "answer" && msg.urgent) {
          setAlert(msg);
          chime();
        }
      }),
    [],
  );

  const ask = (text: string, from: "typed" | "category") => {
    const msg = { type: "question" as const, text, from };
    send(msg);
    setLog((l) => [...l, { ...msg, at: Date.now() }]);
  };

  const questions = log.filter((m) => m.type === "question");
  const answers = log.filter((m) => m.type === "answer");
  const urgent = answers.filter((m) => m.type === "answer" && m.urgent).length;
  const lastQuestion = questions[questions.length - 1];

  return (
    <div className="nurse">
      {alert && alert.type === "answer" && (
        <div className="alert" role="alert">
          <BellRing aria-hidden="true" />
          <div className="alert-text">
            <small>{alert.confirmed ? "Urgent request" : "Possible urgent request, not yet confirmed"}</small>
            <b>{alert.nurseText}</b>
          </div>
          <button className="btn sm" onClick={() => setAlert(null)}>I'm on it</button>
        </div>
      )}

      <section className="panel stack">
        <div>
          <h1>Ask the patient</h1>
          <p className="muted" style={{ marginTop: 6 }}>
            Speak with "Nurse: hold to ask" on the patient screen, or type here. Click the box and dictate with Wispr Flow.
          </p>
        </div>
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
        <Weave entries={log} empty="Nothing yet. Open the Patient screen in another tab of this browser, then ask a question." />
      </section>
    </div>
  );
}
