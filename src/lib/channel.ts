// Patient screen <-> nurse panel messaging, over two transports:
//  1. BroadcastChannel: tabs of the same browser (no network at all).
//  2. An end-to-end encrypted relay for the nurse's own phone. Messages are AES-GCM encrypted in
//     the browser with a room key that exists only in the pairing QR code / link (the part after
//     "#", which browsers never send to any server). The relay (ntfy, open source) only ever sees
//     ciphertext under a random topic name. A hospital can run its own ntfy server instead.
export type ChannelMessage =
  | { type: "question"; text: string; from: "voice" | "typed" | "category" }
  | { type: "answer"; text: string; nurseText: string; phraseId?: string; urgent: boolean; confirmed: boolean; via: "lips" | "eyes" | "whisper" }
  | { type: "undo"; text: string }
  | { type: "status"; text: string };
export type Wire = ChannelMessage & { at: number; uid: string };

const RELAY = (import.meta.env.VITE_ANKAHI_RELAY as string | undefined) || "https://ntfy.sh";
const ROOM_KEY = "ankahi-room";

const bc = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("ankahi") : null;
const seen = new Set<string>();
const listeners = new Set<(m: Wire) => void>();
const states = new Set<(s: RelayState) => void>();
export type RelayState = "off" | "connecting" | "on" | "error";
let relayState: RelayState = "off";

function deliver(w: Wire) {
  if (!w?.uid || seen.has(w.uid)) return;
  seen.add(w.uid);
  listeners.forEach((fn) => fn(w));
}
bc?.addEventListener("message", (e) => deliver(e.data as Wire));

// ---------------------------------------------------------------- rooms (pairing)
export interface Room { id: string; key: string } // base64url
const b64u = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
const randomBytes = (n: number) => crypto.getRandomValues(new Uint8Array(n));

export function getRoom(): Room | null {
  try {
    const r = JSON.parse(localStorage.getItem(ROOM_KEY) || "null") as Room | null;
    return r?.id && r?.key ? r : null;
  } catch {
    return null;
  }
}
export function newRoom(): Room {
  const room = { id: b64u(randomBytes(16)), key: b64u(randomBytes(32)) };
  localStorage.setItem(ROOM_KEY, JSON.stringify(room));
  connect();
  return room;
}
export function leaveRoom() {
  localStorage.removeItem(ROOM_KEY);
  disconnect();
}
export const roomLink = (r: Room) => `${location.origin}/#/nurse?room=${r.id}.${r.key}`;

/** If the page was opened from a pairing link (#/...?room=ID.KEY), join that room. */
export function joinFromLink(): boolean {
  const m = location.hash.match(/[?&]room=([\w-]{16,})\.([\w-]{40,})/);
  if (!m) return false;
  localStorage.setItem(ROOM_KEY, JSON.stringify({ id: m[1], key: m[2] }));
  history.replaceState(null, "", location.pathname + location.hash.replace(/[?&]room=[^&]+/, ""));
  connect();
  return true;
}

// ---------------------------------------------------------------- encryption
let key: CryptoKey | null = null;
async function cryptoKey(room: Room): Promise<CryptoKey> {
  key ??= await crypto.subtle.importKey("raw", unb64u(room.key), "AES-GCM", false, ["encrypt", "decrypt"]);
  return key;
}
async function seal(room: Room, w: Wire): Promise<string> {
  const iv = randomBytes(12);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await cryptoKey(room), new TextEncoder().encode(JSON.stringify(w))));
  const out = new Uint8Array(iv.length + ct.length);
  out.set(iv);
  out.set(ct, iv.length);
  return b64u(out);
}
async function open(room: Room, text: string): Promise<Wire | null> {
  try {
    const bytes = unb64u(text);
    const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.slice(0, 12) }, await cryptoKey(room), bytes.slice(12));
    return JSON.parse(new TextDecoder().decode(pt)) as Wire;
  } catch {
    return null; // not ours, or tampered with
  }
}

// ---------------------------------------------------------------- relay connection
let es: EventSource | null = null;
function setState(s: RelayState) {
  relayState = s;
  states.forEach((fn) => fn(s));
}
export function connect() {
  const room = getRoom();
  if (!room || typeof EventSource === "undefined") return;
  disconnect();
  key = null;
  setState("connecting");
  es = new EventSource(`${RELAY}/ankahi-${room.id}/sse`);
  es.onopen = () => setState("on");
  es.onerror = () => setState(es?.readyState === EventSource.CLOSED ? "error" : "connecting");
  es.onmessage = async (ev) => {
    try {
      const data = JSON.parse(ev.data) as { event?: string; message?: string };
      if (data.event && data.event !== "message") return;
      if (!data.message) return;
      const w = await open(room, data.message);
      if (w) deliver(w);
    } catch {
      /* keepalives and noise */
    }
  };
}
function disconnect() {
  es?.close();
  es = null;
  setState("off");
}
export const getRelayState = () => relayState;
export function onRelayState(fn: (s: RelayState) => void): () => void {
  states.add(fn);
  fn(relayState);
  return () => {
    states.delete(fn);
  };
}

async function relaySend(w: Wire) {
  const room = getRoom();
  if (!room) return;
  try {
    const r = await fetch(`${RELAY}/ankahi-${room.id}`, { method: "POST", body: await seal(room, w) });
    if (!r.ok) setState("error");
  } catch {
    setState("error");
  }
}

// ---------------------------------------------------------------- public API
export function send(msg: ChannelMessage) {
  const w = { ...msg, at: Date.now(), uid: b64u(randomBytes(9)) } as Wire;
  seen.add(w.uid);
  bc?.postMessage(w);
  void relaySend(w);
}

export function listen(fn: (msg: Wire) => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

if (getRoom()) connect();
