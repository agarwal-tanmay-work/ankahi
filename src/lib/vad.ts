// Hands-free listening for whispers. A patient who can only whisper often
// cannot press a button, so this listens continuously, notices when someone
// starts speaking (even very quietly), and hands over each utterance as a WAV.
//
// Energy-based voice activity detection with an adaptive noise floor:
// whispers are quiet, so the threshold follows the room's background level
// instead of using a fixed loudness.
import { encodeWav, resample } from "./recorder";

export const VAD = {
  floorMultiplier: 2.5, // speech must be this much louder than the background
  minThreshold: 0.004, // never trigger below this RMS, even in a silent room
  startMs: 150, // loud-enough this long = speech started
  endMs: 800, // quiet this long = speech ended
  minMs: 400, // ignore clicks and coughs shorter than this
  maxMs: 10000,
  preRollMs: 300, // keep this much audio from just before speech started
};

export class WhisperListener {
  private ctx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private node: ScriptProcessorNode | null = null;
  private paused = false;
  private floor = 0.01;
  private chunks: Float32Array[] = [];
  private preRoll: Float32Array[] = [];
  private speaking = false;
  private aboveMs = 0;
  private belowMs = 0;
  private speechMs = 0;

  constructor(
    private onUtterance: (wav: Blob) => void,
    private onLevel?: (level: number, speaking: boolean) => void,
  ) {}

  async start() {
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: true },
    });
    this.ctx = new AudioContext();
    const src = this.ctx.createMediaStreamSource(this.stream);
    // ScriptProcessor is old but works in every browser without extra files.
    this.node = this.ctx.createScriptProcessor(2048, 1, 1);
    const frameMs = (2048 / this.ctx.sampleRate) * 1000;
    const preRollFrames = Math.ceil(VAD.preRollMs / frameMs);
    this.node.onaudioprocess = (ev) => {
      const pcm = new Float32Array(ev.inputBuffer.getChannelData(0));
      if (this.paused) return;
      let sum = 0;
      for (let i = 0; i < pcm.length; i++) sum += pcm[i] * pcm[i];
      const rms = Math.sqrt(sum / pcm.length);
      const threshold = Math.max(VAD.minThreshold, this.floor * VAD.floorMultiplier);
      const loud = rms > threshold;
      // Background level drifts slowly towards quiet frames only.
      if (!loud) this.floor = this.floor * 0.98 + rms * 0.02;
      this.onLevel?.(rms / threshold, this.speaking);

      if (!this.speaking) {
        this.preRoll.push(pcm);
        if (this.preRoll.length > preRollFrames) this.preRoll.shift();
        this.aboveMs = loud ? this.aboveMs + frameMs : 0;
        if (this.aboveMs >= VAD.startMs) {
          this.speaking = true;
          this.chunks = [...this.preRoll];
          this.speechMs = this.aboveMs;
          this.belowMs = 0;
        }
        return;
      }
      this.chunks.push(pcm);
      this.speechMs += frameMs;
      this.belowMs = loud ? 0 : this.belowMs + frameMs;
      if (this.belowMs >= VAD.endMs || this.speechMs >= VAD.maxMs) this.finish();
    };
    src.connect(this.node);
    this.node.connect(this.ctx.destination);
  }

  private finish() {
    const ms = this.speechMs - this.belowMs;
    const chunks = this.chunks;
    this.speaking = false;
    this.chunks = [];
    this.preRoll = [];
    this.aboveMs = 0;
    if (ms < VAD.minMs || !this.ctx) return;
    const total = chunks.reduce((n, c) => n + c.length, 0);
    const pcm = new Float32Array(total);
    let o = 0;
    for (const c of chunks) {
      pcm.set(c, o);
      o += c.length;
    }
    const rate = this.ctx.sampleRate;
    resample(pcm, rate).then((p16) => this.onUtterance(encodeWav(p16, 16000)));
  }

  /** Pause while Ankahi itself is speaking or the nurse is using the mic. */
  setPaused(p: boolean) {
    this.paused = p;
    if (p) {
      this.speaking = false;
      this.chunks = [];
      this.aboveMs = 0;
    }
  }

  stop() {
    this.node?.disconnect();
    this.stream?.getTracks().forEach((t) => t.stop());
    this.ctx?.close();
    this.node = null;
    this.ctx = null;
  }
}
