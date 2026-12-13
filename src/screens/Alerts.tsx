// The nurse's phone, simple: it buzzes whenever the patient wants to say something or says it, shows
// what was said in the nurse's language, and urgent answers repeat until "I'm on it". The nurse
// simply talks to the patient: no buttons are needed to ask.
import { BellRing, Check, Settings2, Volume2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { getRelayState, joinFromLink, listen, onRelayState, onWard, send, type RelayState, type Room, type Wire } from "../lib/channel";
import { alertSoundOn, chime, unlockAudio } from "../lib/speech";
import { useWakeLock } from "../lib/wakelock";
import { Motif } from "../components/Motif";

type Item = Wire & { done?: boolean };
const REPEAT_MS = 15000; // urgent answers sound again until someone taps "I'm on it"

export function Alerts() {
  useWakeLock();
  const [items, setItems] = useState<Item[]>([]);
  const [ward, setWard] = useState<Room[]>([]);
  const [relay, setRelay] = useState<RelayState>(getRelayState);
  const [sound, setSound] = useState(alertSoundOn());
  const itemsRef = useRef(items);
  itemsRef.current = items;

  useEffect(() => {
    const join = () => void joinFromLink();
    join();
    window.addEventListener("hashchange", join);
    const offWard = onWard(setWard);
    const offRelay = onRelayState(setRelay);
    const id = setInterval(() => setSound(alertSoundOn()), 1000);
    return () => {
      window.removeEventListener("hashchange", join);
      offWard();
      offRelay();
      clearInterval(id);
    };
  }, []);

  useEffect(
    () =>
      listen((msg) => {
        if (msg.type !== "answer" && msg.type !== "status" && msg.type !== "undo") return;
        setItems((l) => [msg as Item, ...l].slice(0, 30));
        const urgent = msg.type === "answer" && msg.urgent;
        chime(urgent ? "urgent" : msg.type === "status" ? "call" : "soft");
        navigator.vibrate?.(urgent ? [300, 120, 300, 120, 300] : [250, 100, 250]);
      }),
    [],
  );

  // Urgent answers keep sounding until acknowledged.
  useEffect(() => {
    const id = setInterval(() => {
      if (itemsRef.current.some((x) => x.type === "answer" && x.urgent && !x.done)) {
        chime("urgent");
        navigator.vibrate?.([300, 120, 300]);
      }
    }, REPEAT_MS);
    return () => clearInterval(id);
  }, []);

  const onIt = (it: Item) => {
    send({ type: "reply", id: "coming", text: "Help is coming now" }, it.room ? { to: it.room } : {});
    setItems((l) => l.map((x) => (x === it ? { ...x, done: true } : x)));
  };

  const latest = items[0];
  return (
    <div className="alerts mono">
      <header className="mono-top">
        <span className="round-btn ghost" />
        <span className="mono-brand">Ankahi · Nurse</span>
        <a className="round-btn" href="#/settings" aria-label="Settings"><Settings2 aria-hidden="true" /></a>
      </header>
      {!sound && (
        <button className="alerts-sound" onClick={() => { unlockAudio(); chime("soft"); setSound(true); }}>
          <Volume2 aria-hidden="true" /> Tap once to turn on alert sounds
        </button>
      )}
      <p className={`alerts-state ${relay === "on" ? "ok" : ""}`}>
        {ward.length
          ? `${relay === "on" ? "Connected" : relay === "error" ? "Reconnecting…" : "Connecting…"} · ${ward.map((r) => r.bed).join(", ")}`
          : "Not connected: scan the QR code on the patient's screen (Nurse's phone)."}
      </p>

      {!latest && (
        <div className="alerts-empty">
          <Motif shape="flower" color="blue" layers={4} className="alerts-motif" />
          <p>Waiting. This phone will buzz when the patient wants to say something.</p>
          <p className="muted small">Just talk to the patient as usual: they answer on their screen, out loud, in your language.</p>
        </div>
      )}

      <ul className="alerts-list">
        {items.map((it, i) => (
          <li key={it.uid} className={`alert-item ${it.type} ${it.type === "answer" && it.urgent ? "urgent" : ""} ${i === 0 ? "latest" : ""} ${it.done ? "done" : ""}`}>
            <div className="alert-meta">
              {it.bed && <b>{it.bed}</b>}
              <span>{new Date(it.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
              {it.type === "answer" && !it.confirmed && <span className="pill warn">read from lips, not confirmed</span>}
            </div>
            {it.type === "status" && <p className="alert-text">🙋 The patient wants to say something</p>}
            {it.type === "undo" && <p className="alert-text">↩︎ The patient says the last answer was wrong</p>}
            {it.type === "answer" && (
              <>
                <p className="alert-text">“{it.nurseText}”</p>
                {it.text !== it.nurseText && <p className="alert-orig">{it.text}</p>}
                {it.urgent && !it.done && (
                  <button className="btn alert-ack" onClick={() => onIt(it)}>
                    <Check aria-hidden="true" /> I'm on it
                  </button>
                )}
                {it.done && <p className="muted small">You said you're on it: the patient heard “help is coming”.</p>}
              </>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
