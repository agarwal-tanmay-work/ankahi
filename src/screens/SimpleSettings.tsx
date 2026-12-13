// #/settings: everything the bedside needs, on one short page. The full setup is under "Advanced".
import { ChevronLeft } from "lucide-react";
import { useState } from "react";
import { loadSettings, saveSettings } from "../lib/settings";
import type { Lang, Settings } from "../lib/types";
import { Motif } from "../components/Motif";
import { PairAlerts } from "./Talk";

/** Ready now: Hindi, Hinglish (Hindi in Roman letters with English words mixed in) and English. */
const CHOICES = [
  { id: "hi", label: "हिन्दी Hindi", lang: "hi" as Lang, hinglish: false },
  { id: "hg", label: "Hinglish", lang: "hi" as Lang, hinglish: true },
  { id: "en", label: "English", lang: "en" as Lang, hinglish: false },
];
const SOON = ["Tamil", "Telugu", "Kannada", "Malayalam", "Bengali", "Marathi", "Gujarati", "Punjabi", "Odia"];

export function SimpleSettings() {
  const [s, setS] = useState<Settings>(loadSettings);
  const [pair, setPair] = useState(false);
  const update = (patch: Partial<Settings>) => {
    const next = { ...s, ...patch };
    setS(next);
    saveSettings(next);
  };
  const seg = <K extends keyof Settings>(key: K, options: { id: Settings[K]; label: string }[]) => (
    <div className="seg" role="radiogroup">
      {options.map((o) => (
        <button key={String(o.id)} role="radio" aria-checked={s[key] === o.id} className={s[key] === o.id ? "on" : ""} onClick={() => update({ [key]: o.id } as Partial<Settings>)}>
          {o.label}
        </button>
      ))}
    </div>
  );

  /** Hindi / Hinglish / English for one side (the patient, or the nurse). */
  const langSeg = (side: "patient" | "nurse") => {
    const lang = side === "patient" ? s.patientLang : s.nurseLang;
    const hg = side === "patient" ? s.patientHinglish : s.nurseHinglish;
    const current = lang === "hi" ? (hg ? "hg" : "hi") : lang;
    return (
      <div className="seg" role="radiogroup">
        {CHOICES.map((c) => (
          <button
            key={c.id}
            role="radio"
            aria-checked={current === c.id}
            className={current === c.id ? "on" : ""}
            onClick={() => update(side === "patient" ? { patientLang: c.lang, patientHinglish: c.hinglish } : { nurseLang: c.lang, nurseHinglish: c.hinglish })}
          >
            {c.label}
          </button>
        ))}
      </div>
    );
  };

  return (
    <div className="mono settings2">
      <header className="mono-top">
        <a className="round-btn" href="#/talk" aria-label="Back"><ChevronLeft aria-hidden="true" /></a>
        <span className="mono-brand">Settings</span>
        <span className="round-btn ghost" />
      </header>
      <div className="motif-row" aria-hidden="true">
        <Motif shape="flower" color="blue" layers={3} />
        <Motif shape="arch" color="green" layers={3} />
        <Motif shape="diamond" color="pink" layers={3} />
        <Motif shape="temple" color="orange" layers={3} />
      </div>

      <section className="set-card">
        <span className="set-label">The patient speaks</span>
        {langSeg("patient")}
        <span className="set-hint">Speaking or whispering works in Hindi, English or Hinglish, whichever is chosen. Hinglish: “Mujhe paani chahiye”.</span>
      </section>

      <section className="set-card">
        <span className="set-label">Ankahi speaks to the nurse in</span>
        {langSeg("nurse")}
      </section>

      <section className="set-card">
        <span className="set-label">Voice</span>
        {seg("gender", [{ id: "male", label: "Male" }, { id: "female", label: "Female" }])}
      </section>

      <section className="set-card">
        <label className="set-label" htmlFor="bed">Bed name (shown on the nurse's phone)</label>
        <input id="bed" className="set-input" value={s.bedName ?? ""} maxLength={40} placeholder="Bed 4 · Raju" onChange={(ev) => update({ bedName: ev.target.value })} />
      </section>

      <section className="set-card">
        <span className="set-label">Nurse's phone</span>
        {pair ? <PairAlerts inline /> : <button className="pill-btn dark" onClick={() => setPair(true)}>Show the QR code</button>}
      </section>

      <section className="set-card muted-card">
        <span className="set-label">Coming soon</span>
        <p className="set-hint">{SOON.join(" · ")}</p>
      </section>

      <p className="set-links">
        <a href="#/collect">Record the lip library (team)</a>
        <a href="#/setup">Advanced</a>
      </p>
    </div>
  );
}
