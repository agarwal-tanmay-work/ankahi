// Deliberate-blink detection for eyes-only mode. Normal blinks last about
// 100-300 ms; a select needs both eyes closed for at least 0.5 s.
export const BLINK = { closed: 0.5, longMs: 500, doubleWindowMs: 2000 };

export type BlinkEvent = "long" | "double";

export class BlinkDetector {
  private closedSince = 0;
  private fired = false;
  private longBlinks: number[] = [];

  push(blend: Record<string, number>, t: number): BlinkEvent | null {
    const closed = (blend.eyeBlinkLeft ?? 0) > BLINK.closed && (blend.eyeBlinkRight ?? 0) > BLINK.closed;
    if (!closed) {
      this.closedSince = 0;
      this.fired = false;
      return null;
    }
    if (!this.closedSince) this.closedSince = t;
    if (this.fired || t - this.closedSince < BLINK.longMs) return null;
    this.fired = true;
    this.longBlinks = this.longBlinks.filter((x) => t - x <= BLINK.doubleWindowMs);
    this.longBlinks.push(t);
    if (this.longBlinks.length >= 2) {
      this.longBlinks = [];
      return "double";
    }
    return "long";
  }
}
