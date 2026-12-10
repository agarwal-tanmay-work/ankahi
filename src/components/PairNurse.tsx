import { Lock, Smartphone, Unlink } from "lucide-react";
import qrcode from "qrcode-generator";
import { useEffect, useMemo, useState } from "react";
import { getRelayState, getRoom, leaveRoom, newRoom, onRelayState, roomLink, type RelayState } from "../lib/channel";
import { loadSettings } from "../lib/settings";

const LABEL: Record<RelayState, string> = { off: "Not paired", connecting: "Connecting…", on: "Connected", error: "Relay unreachable: this device only" };

/** Pairs the nurse's own phone with this bedside screen through an end-to-end encrypted link. */
export function PairNurse() {
  const [room, setRoom] = useState(getRoom);
  const [state, setState] = useState<RelayState>(getRelayState);
  useEffect(() => onRelayState(setState), []);
  const link = room ? roomLink(room, loadSettings().bedName?.trim() || undefined) : "";
  const svg = useMemo(() => {
    if (!link) return "";
    const q = qrcode(0, "M");
    q.addData(link);
    q.make();
    return q.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
  }, [link]);

  return (
    <section className="side-card pair">
      <h3><Smartphone aria-hidden="true" />Nurse's phone</h3>
      {room ? (
        <>
          <div className="qr" dangerouslySetInnerHTML={{ __html: svg }} aria-label="Pairing QR code" />
          <p className="small muted">Scan with the nurse's phone camera. Answers and urgent alerts then arrive on the phone.</p>
          <p className="small"><Lock aria-hidden="true" width={13} height={13} style={{ verticalAlign: "-2px" }} /> End-to-end encrypted. The key is only in this code.</p>
          <p className="small">
            <a className="pair-link" href={link} target="_blank" rel="noreferrer">Nurse panel link</a>
            {" · "}
            <button className="link small" onClick={() => navigator.clipboard?.writeText(link)}>Copy link</button>
          </p>
          <div className="row">
            <span className={`pill ${state === "on" ? "ok" : state === "error" ? "warn" : ""}`}>{LABEL[state]}</span>
            <button className="btn quiet small" onClick={() => { leaveRoom(); setRoom(null); }}>
              <Unlink aria-hidden="true" /> Unpair
            </button>
          </div>
        </>
      ) : (
        <button className="btn secondary" onClick={() => setRoom(newRoom())}>
          <Smartphone aria-hidden="true" /> Pair the nurse's phone
        </button>
      )}
    </section>
  );
}
