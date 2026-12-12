import type { KeyboardEvent, PointerEvent } from "react";

/**
 * Press-and-hold buttons ("Hold to ask out loud", "Hold to whisper"). The button captures the
 * pointer while it is held, so a layout change under the finger or cursor (a banner closing, a
 * message appearing) can never end the recording early; only letting go ends it. Space or Enter
 * work the same way, for keyboard users.
 */
export function holdHandlers(start: () => void, stop: () => void, held: boolean) {
  return {
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      if (e.button > 0) return; // only the main button or a finger
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        /* older browsers: the press still works */
      }
      start();
    },
    onPointerUp: () => stop(),
    onPointerCancel: () => held && stop(),
    onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
      if ((e.key === " " || e.key === "Enter") && !e.repeat) {
        e.preventDefault();
        start();
      }
    },
    onKeyUp: (e: KeyboardEvent<HTMLElement>) => {
      if (e.key === " " || e.key === "Enter") {
        e.preventDefault();
        stop();
      }
    },
  };
}
