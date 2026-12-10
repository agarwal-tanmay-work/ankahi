import { Mic, Square, Trash2, Upload, UserRound, Wand2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createVoice, deleteVoice, KeyNotSetError } from "../lib/api";
import { loadPhrases } from "../lib/phrases";
import { QuestionRecorder } from "../lib/recorder";
import { prepareAudio } from "../lib/speech";
import type { Lang, Settings } from "../lib/types";

const RECORD_MS = 15000;

// About 15 seconds of natural speech for the reference clip.
const READ_ALOUD: Record<Lang, string> = {
  hi: "नमस्ते, मेरा नाम ___ है। मैं अपने परिवार के साथ रहता हूँ। सुबह मुझे चाय पीना और अख़बार पढ़ना अच्छा लगता है। शाम को हम सब साथ बैठकर बातें करते हैं।",
  en: "Hello, my name is ___. I live with my family. In the morning I like a cup of tea and the newspaper. In the evening we all sit together and talk about our day.",
  ta: "வணக்கம், என் பெயர் ___. நான் என் குடும்பத்துடன் வசிக்கிறேன். காலையில் டீ குடித்து செய்தித்தாள் படிப்பது எனக்குப் பிடிக்கும். மாலையில் நாங்கள் எல்லோரும் சேர்ந்து பேசுவோம்.",
};

/**
 * The patient's own voice: 10-15 seconds recorded before surgery, by a relative choosing a voice,
 * or an old voice note. Sarvam's Instant Voice Cloning turns it into a voice that can speak any
 * language, so the patient answers the Tamil nurse in their own voice.
 */
export function OwnVoice({ s, setS }: { s: Settings; setS: (s: Settings) => void }) {
  const rec = useRef(new QuestionRecorder());
  const [clip, setClip] = useState<Blob | null>(null);
  const [recording, setRecording] = useState(false);
  const [left, setLeft] = useState(0);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [progress, setProgress] = useState<[number, number] | null>(null);
  const stopAt = useRef(0);

  useEffect(() => {
    if (!recording) return;
    const id = setInterval(() => {
      const ms = stopAt.current - Date.now();
      setLeft(Math.max(0, Math.ceil(ms / 1000)));
      if (ms <= 0) stop();
    }, 250);
    return () => clearInterval(id);
  });

  const start = async () => {
    setMsg("");
    try {
      await rec.current.start();
      stopAt.current = Date.now() + RECORD_MS;
      setRecording(true);
    } catch {
      setMsg("Microphone not available. You can upload a voice note instead.");
    }
  };
  const stop = async () => {
    if (!recording) return;
    setRecording(false);
    const b = await rec.current.stop();
    if (b) setClip(b);
  };

  const create = async () => {
    if (!clip || !consent) return;
    setBusy(true);
    setMsg("Creating the voice… (about 20 seconds)");
    try {
      const r = await createVoice(clip, s.patientLang, "ankahi-patient");
      setS({ ...s, voiceId: r.voiceId, voiceName: "Patient's own voice" });
      setMsg("Ready. Next, prepare the answers so they play instantly.");
      setClip(null);
    } catch (err) {
      setMsg(err instanceof KeyNotSetError ? "Needs the Sarvam key on the server." : "Couldn't create the voice. Try a clearer 10-15 second clip.");
    } finally {
      setBusy(false);
    }
  };

  const prepare = async () => {
    setBusy(true);
    try {
      const phrases = await loadPhrases();
      const failed = await prepareAudio(
        phrases.map((p) => ({ key: `phrase2:${p.id}`, text: p[s.nurseLang] })),
        s.nurseLang,
        s.gender,
        (d, t) => setProgress([d, t]),
      );
      setMsg(failed ? `${failed} answers couldn't be prepared; they will be made when first used.` : "All answers are ready in the patient's own voice, on this device.");
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  const remove = async () => {
    if (!s.voiceId) return;
    setBusy(true);
    try {
      await deleteVoice(s.voiceId).catch(() => undefined);
      setS({ ...s, voiceId: undefined, voiceName: undefined });
      setMsg("The voice was deleted.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="panel stack own-voice">
      <div className="panel-head">
        <h2><UserRound aria-hidden="true" /> The patient's own voice</h2>
        {s.voiceId ? <span className="pill ok">In use</span> : <span className="pill">Optional</span>}
      </div>
      {s.voiceId ? (
        <>
          <p className="muted">Ankahi speaks the patient's answers in their own voice, in the nurse's language.</p>
          <div className="row">
            <button className="btn" onClick={prepare} disabled={busy}>
              <Wand2 aria-hidden="true" />
              {progress ? `Preparing ${progress[0]} / ${progress[1]}…` : "Prepare all answers in this voice"}
            </button>
            <button className="btn quiet" onClick={remove} disabled={busy}>
              <Trash2 aria-hidden="true" /> Delete this voice
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="muted">
            Record 15 seconds of the patient speaking (ideally before surgery), let the family pick a voice, or upload an
            old voice note. Ankahi will then answer in this voice, in any language.
          </p>
          <blockquote className="read-aloud" lang={s.patientLang}>{READ_ALOUD[s.patientLang]}</blockquote>
          <div className="row">
            {recording ? (
              <button className="btn live" onClick={stop}><Square aria-hidden="true" /> Stop ({left}s)</button>
            ) : (
              <button className="btn secondary" onClick={start} disabled={busy}><Mic aria-hidden="true" /> Record 15 seconds</button>
            )}
            <label className="btn quiet">
              <Upload aria-hidden="true" /> Upload a voice note
              <input type="file" accept="audio/*" hidden onChange={(ev) => ev.target.files?.[0] && setClip(ev.target.files[0])} />
            </label>
          </div>
          {clip && <audio controls src={URL.createObjectURL(clip)} />}
          <label className="check">
            <input type="checkbox" checked={consent} onChange={(ev) => setConsent(ev.target.checked)} />
            The patient (or their family) agrees to create a copy of this voice for Ankahi. It can be deleted at any time.
          </label>
          <button className="btn" onClick={create} disabled={!clip || !consent || busy}>
            <Wand2 aria-hidden="true" /> Create the voice
          </button>
        </>
      )}
      {msg && <p className="hint" role="status">{msg}</p>}
    </section>
  );
}
