import { AudioLines, Brain, Camera, CameraOff, Check, CircleAlert, ExternalLink, GraduationCap, Hand, HeartHandshake, Languages, Play, ScanFace, Smartphone, UserRoundX } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { go } from "../App";
import { OwnVoice } from "../components/OwnVoice";
import { deleteVoice, getHealth, type Health } from "../lib/api";
import { leaveRoom } from "../lib/channel";
import { frameBrightness, type FaceFrame } from "../lib/face";
import { loadSettings, saveSettings } from "../lib/settings";
import { unlockAudio } from "../lib/speech";
import { loadEncoder } from "../lib/lipencoder";
import { getAllExamples } from "../lib/store";
import { LANG_LABEL, LANGS, type Lang, type Settings } from "../lib/types";
import { useFace } from "../lib/useFace";


type Check = { ok: boolean; text: string };

/** Fully ready now: Hindi, English and Hinglish (lips, voice, the nurse's language). The others are coming soon. */
const READY_LANGS: string[] = ["hi", "en"];

export function Setup() {
  const [s, setS] = useState<Settings>(loadSettings);
  const [health, setHealth] = useState<Health | null | undefined>(undefined);
  const [check, setCheck] = useState<Check>({ ok: false, text: "Starting camera..." });
  const [exampleCount, setExampleCount] = useState<number | null>(null);
  const [encoderReady, setEncoderReady] = useState<boolean | null>(null);
  const lastCheck = useRef(0);

  const { videoRef, state } = useFace((f: FaceFrame) => {
    if (f.t - lastCheck.current < 500) return;
    lastCheck.current = f.t;
    const video = videoRef.current;
    if (!f.found) setCheck({ ok: false, text: "No face found. Face the camera." });
    else if (video && frameBrightness(video) < 60) setCheck({ ok: false, text: "Too dark. Add some light." });
    else if (f.faceWidth < 0.22) setCheck({ ok: false, text: "Move a little closer." });
    else setCheck({ ok: true, text: "Face found. Ready." });
  });

  useEffect(() => {
    getHealth()
      .catch(() => getHealth()) // first load can be slow while the face model downloads
      .then(setHealth)
      .catch(() => setHealth(null));
    getAllExamples().then((e) => setExampleCount(e.length));
    loadEncoder().then((m) => setEncoderReady(!!m));
  }, []);
  useEffect(() => saveSettings(s), [s]);

  const start = () => {
    unlockAudio();
    go("patient");
  };

  /** Between patients: nothing of the last patient stays on this device. */
  const newPatient = async () => {
    if (!window.confirm("New patient: delete this device's taught lip examples, the patient's own voice, cached answers, the bed name and the nurse pairing?")) return;
    if (s.voiceId) await deleteVoice(s.voiceId).catch(() => {});
    leaveRoom();
    await new Promise((r) => {
      const req = indexedDB.deleteDatabase("ankahi");
      req.onsuccess = req.onerror = req.onblocked = () => r(null);
    });
    await caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k)))).catch(() => {});
    saveSettings({ patientLang: s.patientLang, nurseLang: s.nurseLang, gender: s.gender });
    location.reload();
  };

  const svc = (on: boolean | undefined, ready: string, off: string) =>
    on === undefined ? (
      <span className="pill">Checking…</span>
    ) : on ? (
      <span className="pill ok"><Check aria-hidden="true" />{ready}</span>
    ) : (
      <span className="pill warn">{off}</span>
    );

  return (
    <div className="setup">
      <section className="panel">
        <div className="setup-intro">
          <h1>A voice for patients who can't make a sound</h1>
          <p>
            The nurse asks out loud. The patient mouths the answer silently, whispers, or blinks. Ankahi says it in the
            nurse's language, and the nurse's phone gets it too.
          </p>
          <ol className="try-steps">
            <li><b>Start</b> the bedside screen on this laptop.</li>
            <li><b>Be the nurse:</b> open the nurse panel in another tab, or scan the QR code on the bedside screen with your phone.</li>
            <li>Ask <i>"Paani chahiye?"</i>, then tap or mouth the answer: it is said in Tamil.</li>
          </ol>
          <div className="row hero-actions">
            <button className="btn lg" onClick={start}>
              <Play aria-hidden="true" />
              Start the bedside screen
            </button>
            <button className="btn secondary lg" onClick={() => { unlockAudio(); window.location.hash = "/record?try=1"; }}>
              <ScanFace aria-hidden="true" />
              Try it with your own face (20 s)
            </button>
            <button className="btn secondary lg nurse-first" onClick={() => window.open("#/nurse", "ankahi-nurse")}>
              <Smartphone aria-hidden="true" />
              Be the nurse
            </button>
          </div>
          <div className="why-voice" aria-label="Why voice">
            <div>
              <Hand aria-hidden="true" />
              <b>The nurse's hands are busy.</b>
              <span>Gloves on, a line in one hand: she asks out loud, from anywhere in the room, from her own phone.</span>
            </div>
            <div>
              <Languages aria-hidden="true" />
              <b>An answer you hear crosses languages.</b>
              <span>Mouthed in Hindi, heard in Tamil, across the room. No chart to read, nothing to point at.</span>
            </div>
            <div>
              <HeartHandshake aria-hidden="true" />
              <b>It is still his own voice.</b>
              <span>Cloned from 15 seconds recorded before surgery: the patient is heard as himself, not as a machine.</span>
            </div>
          </div>
        </div>

        <div className="lang-grid">
          <label className="field">
            <span>Patient speaks</span>
            <select value={s.patientLang} onChange={(e) => setS({ ...s, patientLang: e.target.value as Lang })}>
              {LANGS.map((l) => <option key={l} value={l} disabled={!READY_LANGS.includes(l)}>{LANG_LABEL[l]}{READY_LANGS.includes(l) ? "" : " (coming soon)"}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Ankahi speaks to the nurse in</span>
            <select value={s.nurseLang} onChange={(e) => setS({ ...s, nurseLang: e.target.value as Lang })}>
              {LANGS.map((l) => <option key={l} value={l} disabled={!READY_LANGS.includes(l)}>{LANG_LABEL[l]}{READY_LANGS.includes(l) ? "" : " (coming soon)"}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Bed name (shown on the nurse's phone)</span>
            <input type="text" value={s.bedName ?? ""} maxLength={40} placeholder="Bed 4 · Raju" onChange={(e) => setS({ ...s, bedName: e.target.value })} />
          </label>
          <label className="field">
            <span>Voice</span>
            <select value={s.gender} onChange={(e) => setS({ ...s, gender: e.target.value as Settings["gender"] })}>
              <option value="male">Male</option>
              <option value="female">Female</option>
            </select>
          </label>
        </div>

        <details className="services-box">
          <summary>System check</summary>
        <div className="services">
          <div className="service">
            <AudioLines aria-hidden="true" />
            <div>
              <b>Indian voices and speech recognition</b>
              <small>Hears the nurse and the whisper (Sarvam AI)</small>
            </div>
            {svc(health === null ? false : health?.keys.sarvam, "Ready", "Offline: browser voice")}
          </div>
          <div className="service">
            <Brain aria-hidden="true" />
            <div>
              <b>Understanding the question</b>
              <small>Which answers fit what the nurse asked: on this device, or with Claude when configured</small>
            </div>
            {health?.keys.llm ? <span className="pill ok"><Check aria-hidden="true" />Claude</span> : <span className="pill ok"><Check aria-hidden="true" />On this device</span>}
          </div>
          <div className="service">
            <ScanFace aria-hidden="true" />
            <div>
              <b>Lip reading</b>
              <small>Runs on this device; learns this patient from three silent examples per answer (Teach)</small>
            </div>
            {encoderReady === null ? (
              <span className="pill">Checking…</span>
            ) : encoderReady ? (
              <span className="pill ok"><Check aria-hidden="true" />Ready, on this device</span>
            ) : (
              <span className="pill warn">Basic matching only</span>
            )}
          </div>
          <div className="service">
            <GraduationCap aria-hidden="true" />
            <div>
              <b>This patient's own examples</b>
              <small>Teach any phrase in a minute; makes lip reading personal</small>
            </div>
            {exampleCount === null ? (
              <span className="pill">Checking…</span>
            ) : exampleCount ? (
              <span className="pill ok"><Check aria-hidden="true" />{exampleCount} saved</span>
            ) : (
              <span className="pill">Optional</span>
            )}
          </div>
        </div>

        </details>

        <div className="row">
          <button className="btn quiet" onClick={() => go("record")}>
            <GraduationCap aria-hidden="true" />
            Teach this patient's lips
          </button>
          <button className="btn quiet" onClick={() => window.open("#/nurse", "ankahi-nurse")}>
            <ExternalLink aria-hidden="true" />
            Open nurse panel
          </button>
          <button className="btn quiet" onClick={newPatient}>
            <UserRoundX aria-hidden="true" />
            New patient
          </button>
        </div>
      </section>

      <section className="panel stack">
        <div className="panel-head" style={{ marginBottom: 0 }}>
          <h2>Camera check</h2>
          <Camera aria-hidden="true" width={20} height={20} className="muted" />
        </div>
        <div className="camera-frame">
          <video ref={videoRef} muted playsInline />
          {state === "ready" ? (
            <span className={`camera-chip pill ${check.ok ? "ok" : "dark"}`}>
              {check.ok ? <Check aria-hidden="true" /> : <CircleAlert aria-hidden="true" />}
              {check.text}
            </span>
          ) : (
            <div className="camera-empty">
              {state === "loading" ? <Camera aria-hidden="true" /> : <CameraOff aria-hidden="true" />}
              <span>
                {state === "loading" && "Starting camera…"}
                {state === "denied" && "Camera blocked. Whisper mode still works."}
                {state === "error" && "Camera could not start. Is another app using it?"}
              </span>
              {state !== "loading" && <a href="#/permissions">How to allow the camera</a>}
            </div>
          )}
        </div>
        <p className="muted small">Video stays on this device. Nothing is recorded or uploaded.</p>
      </section>
      {health?.keys.sarvam && <OwnVoice s={s} setS={setS} />}
    </div>
  );
}
