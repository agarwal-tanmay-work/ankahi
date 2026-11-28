// The patient screen and the nurse panel are two tabs of the same browser.
// BroadcastChannel keeps them in sync with no server involved.
export type ChannelMessage =
  | { type: "question"; text: string; from: "voice" | "typed" | "category" }
  | { type: "answer"; text: string; nurseText: string; phraseId?: string; urgent: boolean; confirmed: boolean; via: "lips" | "eyes" | "whisper" }
  | { type: "undo"; text: string }
  | { type: "status"; text: string };

const channel = new BroadcastChannel("ankahi");

export function send(msg: ChannelMessage) {
  channel.postMessage({ ...msg, at: Date.now() });
}

export function listen(fn: (msg: ChannelMessage & { at: number }) => void) {
  const handler = (e: MessageEvent) => fn(e.data);
  channel.addEventListener("message", handler);
  return () => channel.removeEventListener("message", handler);
}
