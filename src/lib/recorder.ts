// Microphone capture. Every clip becomes a 16 kHz mono WAV, a format every
// speech-to-text service accepts.

/** Hold-to-talk recorder (used for the nurse's question and hold-to-whisper). */
export class QuestionRecorder {
  private rec: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private stream: MediaStream | null = null;
  private starting: Promise<void> | null = null;

  start(): Promise<void> {
    this.starting = (async () => {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      this.chunks = [];
      this.rec = new MediaRecorder(this.stream);
      this.rec.ondataavailable = (e) => e.data.size && this.chunks.push(e.data);
      this.rec.start();
    })();
    return this.starting;
  }

  async stop(): Promise<Blob | null> {
    // The button can be released before the microphone has finished starting:
    // wait for it, so the mic is always turned off again.
    if (this.starting) {
      try {
        await this.starting;
      } catch {
        return null;
      } finally {
        this.starting = null;
      }
    }
    const rec = this.rec;
    if (!rec) return null;
    await new Promise<void>((resolve) => {
      rec.onstop = () => resolve();
      rec.stop();
    });
    this.stream?.getTracks().forEach((t) => t.stop());
    this.rec = null;
    const raw = new Blob(this.chunks, { type: rec.mimeType });
    if (raw.size < 1000) return null;
    return blobToWav16k(raw);
  }
}

async function blobToWav16k(blob: Blob): Promise<Blob> {
  const ctx = new AudioContext();
  const decoded = await ctx.decodeAudioData(await blob.arrayBuffer());
  await ctx.close();
  return encodeWav(await resample(decoded.getChannelData(0), decoded.sampleRate), 16000);
}

/** Resamples mono PCM to 16 kHz. */
export async function resample(pcm: Float32Array, fromRate: number, toRate = 16000): Promise<Float32Array> {
  if (fromRate === toRate) return pcm;
  const len = Math.max(1, Math.ceil((pcm.length * toRate) / fromRate));
  const offline = new OfflineAudioContext(1, len, toRate);
  const buf = offline.createBuffer(1, pcm.length, fromRate);
  buf.getChannelData(0).set(pcm);
  const src = offline.createBufferSource();
  src.buffer = buf;
  src.connect(offline.destination);
  src.start();
  return (await offline.startRendering()).getChannelData(0);
}

export function encodeWav(pcm: Float32Array, rate: number): Blob {
  const buf = new ArrayBuffer(44 + pcm.length * 2);
  const v = new DataView(buf);
  const str = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, "RIFF");
  v.setUint32(4, 36 + pcm.length * 2, true);
  str(8, "WAVE");
  str(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  str(36, "data");
  v.setUint32(40, pcm.length * 2, true);
  for (let i = 0; i < pcm.length; i++) {
    const s = Math.max(-1, Math.min(1, pcm[i]));
    v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Blob([buf], { type: "audio/wav" });
}
