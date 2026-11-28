import { ShieldCheck } from "lucide-react";

export function PermissionHelp() {
  return (
    <section className="panel help">
      <h1>Allow the camera and microphone</h1>
      <p className="muted">
        Ankahi uses the camera to read lips and blinks, and the microphone to hear the nurse and the patient's whisper.
      </p>
      <ol>
        <li>Click the camera or lock icon at the left of the address bar.</li>
        <li>Set Camera and Microphone to <b>Allow</b>, then reload the page.</li>
        <li>The camera only works on a <code>localhost</code> or <code>https://</code> address.</li>
      </ol>
      <div className="notice">
        <ShieldCheck aria-hidden="true" />
        <span>Video is processed on this device and is never recorded or uploaded.</span>
      </div>
      <div>
        <a className="btn" href="#/setup">Back to setup</a>
      </div>
    </section>
  );
}
